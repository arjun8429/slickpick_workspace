import { useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { AppIcon } from '../../components/AppShell'
import { Button } from '../../components/Button'
import { useCurrentPosition, type PositionFailure, type PositionResult } from '../../hooks/useCurrentPosition'
import { attendanceLocationsQuery, attendanceQuery } from '../../lib/attendance'
import { attendancePlacesQuery, nearbyAttendancePlace } from '../../lib/attendancePlaces'
import { formatDuration, formatISTDate, formatISTTime, todayIST } from '../../lib/dateTime'
import { supabase } from '../../lib/supabaseClient'

export function SalesAttendancePage() {
  const { state } = useAuth()
  const queryClient = useQueryClient()
  const position = useCurrentPosition()
  const [offline, setOffline] = useState(!navigator.onLine)
  const [now, setNow] = useState(() => new Date())
  const [message, setMessage] = useState('')

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    const timer = window.setInterval(() => setNow(new Date()), 60000)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); window.clearInterval(timer) }
  }, [])

  const userId = state.status === 'active' ? state.profile.id : null
  const attendanceOptions = attendanceQuery(userId)
  const attendance = useQuery(attendanceOptions)
  const { queryKey } = attendanceOptions
  const row = attendance.data
  const today = todayIST(now)
  const working = Boolean(row && row.end_time === null)
  const oldOpenDay = Boolean(row && row.end_time === null && row.work_date < today)
  const endedToday = Boolean(row && row.end_time !== null && row.work_date === today)
  const closedOldDayToday = Boolean(row?.end_time && row.work_date < today && todayIST(new Date(row.end_time)) === today)
  const displayedRow = row && (row.work_date === today || oldOpenDay || closedOldDayToday) ? row : null
  const locations = useQuery(attendanceLocationsQuery(userId, displayedRow?.id ?? null))
  const { start_lat, start_lng, end_lat, end_lng } = locations.data ?? {}
  const hasCoordinates = (start_lat != null && start_lng != null) || (end_lat != null && end_lng != null)
  const places = useQuery(attendancePlacesQuery(hasCoordinates))
  const loadingLocations = locations.isPending || locations.isFetching

  function locationLabel(latitude?: number | null, longitude?: number | null) {
    if (latitude == null || longitude == null) {
      if (loadingLocations) return 'Finding location…'
      return locations.isError ? 'Could not load location' : 'Location not captured'
    }
    if (places.isPending && !places.isPaused) return 'Finding location…'
    return nearbyAttendancePlace(places.data ?? [], latitude, longitude) ?? 'Place name unavailable'
  }

  async function refresh() {
    setMessage('')
    position.reset()
    await queryClient.invalidateQueries({ queryKey })
  }

  function handleError(error: unknown) {
    setMessage(error instanceof Error && error.message === 'offline' ? 'You are offline. Connect to the internet and try again.' : 'Could not update attendance. Please try again.')
    void queryClient.invalidateQueries({ queryKey })
  }

  const startMutation = useMutation({
    mutationFn: async (location: PositionResult | null) => {
      if (!navigator.onLine) throw new Error('offline')
      if (!supabase) throw new Error('Supabase is not configured.')
      const accuracy = location?.accuracy === undefined ? null : Number(location.accuracy)
      const { error } = await supabase.from('attendance').insert({ start_lat: location?.latitude ?? null, start_lng: location?.longitude ?? null, start_accuracy_m: Number.isFinite(accuracy) ? accuracy : null })
      if (error) throw error
    },
    onSuccess: refresh,
    onError: handleError,
  })

  const endMutation = useMutation({
    mutationFn: async ({ rowId, location }: { rowId: string; location: PositionResult | null }) => {
      if (!navigator.onLine) throw new Error('offline')
      if (!supabase) throw new Error('Supabase is not configured.')
      const accuracy = location?.accuracy === undefined ? null : Number(location.accuracy)
      const { error } = await supabase.from('attendance').update({ end_lat: location?.latitude ?? null, end_lng: location?.longitude ?? null, end_accuracy_m: Number.isFinite(accuracy) ? accuracy : null }).eq('id', rowId)
      if (error) throw error
    },
    onSuccess: refresh,
    onError: handleError,
  })

  const resetMutation = useMutation({
    networkMode: 'always',
    mutationFn: async (id: string) => {
      if (!navigator.onLine) throw new Error('You are offline. Reconnect and try again.')
      if (!supabase) throw new Error('Could not connect to Supabase.')
      const { data, error } = await supabase.rpc('reset_own_attendance', { p_attendance_id: id })
      if (error?.code === 'PGRST202' || error?.code === '42501') {
        throw new Error('Attendance reset needs to be enabled in Supabase. Contact your admin.')
      }
      if (error?.code === '23503') {
        throw new Error('This attendance record is linked to other data. Contact your admin.')
      }
      if (error) throw new Error('Could not delete attendance. Please try again.')
      if (data !== id) throw new Error('This record could not be deleted. Check the refreshed attendance status.')
      return data
    },
    onSuccess: async (deletedId) => {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, (current) => current?.id === deletedId ? null : current)
      await refresh()
    },
    onError: () => { void queryClient.invalidateQueries({ queryKey }) },
  })

  if (state.status !== 'active') return null
  const canReset = Boolean(row && (row.work_date === today || oldOpenDay))
  const busy = attendance.isPending || startMutation.isPending || endMutation.isPending || resetMutation.isPending || position.status === 'getting'

  async function requestStart(withoutLocation = false) {
    if (offline) return
    resetMutation.reset()
    setMessage('')
    try { startMutation.mutate(withoutLocation ? null : await position.request()) }
    catch (failure) { setMessage(locationFailureMessage(failure as PositionFailure)) }
  }

  async function requestEnd(withoutLocation = false) {
    if (!row || offline) return
    if (!window.confirm('Record your end time now?')) return
    resetMutation.reset()
    setMessage('')
    try { endMutation.mutate({ rowId: row.id, location: withoutLocation ? null : await position.request() }) }
    catch (failure) { setMessage(locationFailureMessage(failure as PositionFailure)) }
  }

  function reset() {
    if (!row || !canReset || busy || offline) return
    if (!window.confirm('Delete this attendance record? Its start and end times will be permanently removed from the database.')) return
    setMessage('')
    position.reset()
    resetMutation.mutate(row.id)
  }

  return (
    <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">{formatISTDate(now)}</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight">Mark my attendance</h1><p className="mt-2 text-muted">Record your workday start and end time. Location is requested for verification.</p></div>
        {offline && <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-900" role="alert">You are offline. Attendance needs an internet connection.</div>}
        {oldOpenDay && row && <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-950">Your day from {formatISTDate(row.work_date)} is still open. Record its end time or reset it before starting today.</div>}
        {closedOldDayToday && row && <p className="mb-4 rounded-2xl border border-border bg-white p-4 text-sm text-muted">The times shown are for {formatISTDate(row.work_date)}. You can start today’s attendance below.</p>}

        <section className="rounded-3xl border border-border bg-white p-5 shadow-card sm:p-7">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-5">
            <div><p className="text-xs font-bold uppercase tracking-wider text-muted">Current status</p><p className="mt-1 text-xl font-extrabold">{attendance.isPending ? 'Checking…' : working ? 'Day in progress' : endedToday ? 'Day completed' : 'Ready to start'}</p></div>
            <span className={`size-3 rounded-full ${working ? 'bg-success shadow-[0_0_0_6px_rgba(32,166,106,.12)]' : endedToday ? 'bg-brand shadow-[0_0_0_6px_rgba(91,20,104,.12)]' : 'bg-accent shadow-[0_0_0_6px_rgba(255,174,0,.16)]'}`} />
          </div>

          {attendance.isError ? (
            <div className="py-8 text-center"><p className="font-bold">Could not load attendance.</p><Button className="mt-4" onClick={() => void attendance.refetch()}>Try again</Button></div>
          ) : (
            <div className="relative mt-6 space-y-4 before:absolute before:bottom-16 before:left-[1.15rem] before:top-8 before:w-px before:bg-border">
              <TimeStep number="1" label="Start time" time={displayedRow ? formatISTTime(displayedRow.start_time) : null} active={!working && !endedToday}>
                {displayedRow && <AttendanceLocation label={locationLabel(start_lat, start_lng)} />}
                {!working && !endedToday && <Button className="mt-4 w-full sm:w-auto" disabled={busy || offline} onClick={() => void requestStart()}>{position.status === 'getting' ? 'Getting location…' : 'Record start time'}</Button>}
              </TimeStep>
              <TimeStep number="2" label="End time" time={displayedRow?.end_time ? formatISTTime(displayedRow.end_time) : null} active={working}>
                {displayedRow?.end_time && <AttendanceLocation label={locationLabel(end_lat, end_lng)} />}
                {working && row && <><p className="mt-1 text-sm text-muted">Running for {formatDuration(row.start_time, now)}</p><Button className="mt-4 w-full bg-accent text-brand-dark hover:bg-accent-soft sm:w-auto" disabled={busy || offline} onClick={() => void requestEnd()}>{position.status === 'getting' ? 'Getting location…' : 'Record end time'}</Button></>}
              </TimeStep>
            </div>
          )}

          {displayedRow && locations.isError && !attendance.isError && (
            <button type="button" className="mt-3 min-h-11 text-sm font-bold text-brand underline"
              onClick={() => void locations.refetch()}>Retry loading saved locations</button>
          )}
          {message && <LocationMessage message={message} failure={position.failure} onRetry={() => void (working ? requestEnd() : requestStart())} onContinue={() => void (working ? requestEnd(true) : requestStart(true))} />}
          {resetMutation.isError && <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-900" role="alert">{resetMutation.error.message}</p>}
          {resetMutation.isSuccess && <p className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900" role="status">Attendance reset. The record was deleted.</p>}
          <div className="mt-6 flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <Link to="/sales" className="hidden min-h-11 items-center justify-center rounded-xl px-4 text-sm font-bold text-brand hover:bg-brand/5 lg:inline-flex">← Back to home</Link>
            <button type="button" onClick={reset} disabled={!canReset || busy || offline} className="min-h-11 rounded-xl border border-red-200 px-4 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 sm:ml-auto lg:ml-0">{resetMutation.isPending ? 'Resetting…' : 'Reset attendance'}</button>
          </div>
        </section>
      </div>
    </main>
  )
}

function TimeStep({ number, label, time, active, children }: { number: string; label: string; time: string | null; active: boolean; children?: ReactNode }) {
  return <div className={`relative rounded-2xl border p-4 pl-14 transition sm:p-5 sm:pl-16 ${active ? 'border-brand/30 bg-brand/[0.035]' : 'border-border bg-canvas/50'}`}><span className={`absolute left-3 top-4 z-10 grid size-6 place-items-center rounded-full text-xs font-extrabold sm:left-3.5 sm:top-5 ${time ? 'bg-success text-white' : active ? 'bg-brand text-white' : 'bg-border text-muted'}`}>{time ? '✓' : number}</span><p className="text-sm font-bold text-muted">{label}</p><p className="mt-1 text-2xl font-extrabold tracking-tight">{time ?? 'Not recorded'}</p>{children}</div>
}

function AttendanceLocation({ label }: { label: string }) {
  return (
    <p className="mt-1.5 flex items-start gap-1.5 text-xs font-normal leading-4 text-muted" aria-live="polite">
      <AppIcon name="location" className="size-3.5 shrink-0" />
      <span className="min-w-0 break-words">{label}</span>
    </p>
  )
}

function LocationMessage({ message, failure, onRetry, onContinue }: { message: string; failure: PositionFailure | null; onRetry: () => void; onContinue: () => void }) {
  return <div className="mt-5 rounded-2xl bg-amber-50 p-4 text-sm" role="alert"><p className="font-bold text-amber-950">{message}</p>{failure === 'permission-denied' && <p className="mt-1 text-xs text-muted">Allow location from your browser's site permissions, then try again.</p>}{failure && <div className="mt-3 flex flex-wrap gap-2"><Button onClick={onRetry}>Try again</Button><Button variant="secondary" onClick={onContinue}>Continue without location</Button></div>}</div>
}

function locationFailureMessage(failure: PositionFailure) {
  if (failure === 'permission-denied') return 'Location permission was denied.'
  if (failure === 'timeout') return 'Getting your location timed out.'
  if (failure === 'unsupported') return 'Location is not supported by this browser.'
  return 'Your location is unavailable.'
}
