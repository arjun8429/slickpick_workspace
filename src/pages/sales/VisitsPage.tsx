import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { AppIcon } from '../../components/AppShell'
import { Button } from '../../components/Button'
import { DateFilter } from '../../components/DateFilter'
import { allDates, useDateFilter } from '../../hooks/useDateFilter'
import { formatISTDate, formatISTTime } from '../../lib/dateTime'
import { supabase, type SalesVisitSummary } from '../../lib/supabaseClient'
import { formatVisitOutcome, loadVisitHistory, refreshVisitLists, removeUnusedVisitPhoto, visitLogQuery, visitPhotoQuery } from '../../lib/salesVisits'
import { visitFieldLimits } from '../../lib/visitDraft'
import { visitNoteFlagsQuery } from '../../lib/visitAdminNotes'
import type { VisitNoteFlags } from '../../lib/supabaseClient'

export function VisitsPage() {
  const { state } = useAuth()
  const location = useLocation()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [page, setPage] = useState(0)
  const [dateFilter, setDateFilter] = useState(allDates)
  const visitDate = useDateFilter(dateFilter)
  const pageSize = 20
  const userId = state.status === 'active' ? state.profile.id : null
  const search = (searchParams.get('q') ?? '').trim().slice(0, visitFieldLimits.shopName)
  const visitSaved = Boolean(location.state?.visitSaved)
  const visitUpdated = Boolean(location.state?.visitUpdated)
  const visits = useQuery({
    queryKey: ['visits-list', userId, search, page, visitDate],
    enabled: Boolean(userId),
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async ({ signal }) => {
      if (!supabase || !userId) throw new Error('Supabase not configured')
      const from = page * pageSize
      return loadVisitHistory(supabase, userId, from, from + pageSize, search, signal, visitDate)
    },
  })
  const visibleVisits = visits.data?.slice(0, pageSize) ?? []
  const noteFlags = useQuery(visitNoteFlagsQuery(userId, visibleVisits.map((visit) => visit.id)))
  const flagsByVisit = new Map(noteFlags.data?.map((flags) => [`${flags.visit_source}:${flags.visit_id}`, flags]))
  const hasNextPage = Boolean(visits.data && visits.data.length > pageSize)

  const deletion = useMutation({
    networkMode: 'always',
    mutationFn: async (id: string) => {
      if (!navigator.onLine) throw new Error('You are offline. Reconnect and try again.')
      if (!supabase || !userId) throw new Error('Could not connect to remove this visit.')
      const { data, error } = await supabase.from('sales_visit_logs').delete()
        .eq('id', id).eq('user_id', userId).select('id,photo_path').maybeSingle()
      if (error?.code === '42501') throw new Error('Visit deletion needs to be enabled in Supabase.')
      if (error) throw new Error('Could not delete this visit. Please try again.')
      if (!data) throw new Error('This visit could not be deleted. Check the refreshed list.')
      const photoCleaned = await removeUnusedVisitPhoto(supabase, data.photo_path)
      return { ...data, photoCleaned }
    },
    onSuccess: async ({ id, photo_path: photoPath }) => {
      queryClient.removeQueries({ queryKey: visitLogQuery(userId, id).queryKey })
      if (photoPath) queryClient.removeQueries({ queryKey: visitPhotoQuery(userId, photoPath).queryKey })
      if (page > 0 && visibleVisits.length === 1 && !hasNextPage && visibleVisits[0].id === id) {
        setPage((current) => Math.max(0, current - 1))
      }
      await refreshVisitLists(queryClient)
    },
    onError: () => { void queryClient.invalidateQueries({ queryKey: ['visits-list', userId] }) },
  })

  function searchVisits(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('shopName') ?? '').trim()
    setPage(0)
    setSearchParams(name ? { q: name } : {})
  }

  function deleteVisit(visit: SalesVisitSummary) {
    if (deletion.isPending || visit.source !== 'log') return
    const shop = visit.shop_name ?? 'this shop'
    if (window.confirm(`Delete the visit for ${shop}? This cannot be undone.`)) deletion.mutate(visit.id)
  }

  if (state.status !== 'active') return null
  return (
    <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-5 flex items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold tracking-tight">Visits</h1>
          <Link to="/sales/visit/new" className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white shadow-sm transition hover:bg-brand-hover"><span className="text-lg" aria-hidden="true">+</span> New visit</Link>
        </header>

        <div className="mb-5 grid items-start gap-3 sm:max-w-3xl sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
          <form key={search} role="search" onSubmit={searchVisits} className="min-w-0">
            <label htmlFor="visit-search" className="mb-1.5 block text-sm font-bold">Search visits</label>
            <div className="flex gap-2">
              <input id="visit-search" name="shopName" type="search" enterKeyHint="search" defaultValue={search}
                maxLength={visitFieldLimits.shopName} placeholder="Search by shop name"
                className="min-h-12 min-w-0 flex-1 rounded-xl border border-border bg-white px-3.5 text-base" />
              <Button type="submit" className="inline-flex shrink-0 items-center gap-2">
                <AppIcon name="search" className="size-4" /> Search
              </Button>
            </div>
          </form>
          <DateFilter value={dateFilter} onChange={(value) => { setDateFilter(value); setPage(0) }} />
        </div>
        {search && (
          <div className="mb-4 flex items-center justify-between gap-3 text-sm">
            <p className="min-w-0 break-words text-muted">Results for <strong>{search}</strong></p>
            <button type="button" className="min-h-11 shrink-0 px-2 font-bold text-brand"
              onClick={() => { setPage(0); setSearchParams({}) }}>Clear search</button>
          </div>
        )}

        {(visitSaved || visitUpdated || deletion.isSuccess) && (
          <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900" role="status">
            {deletion.isSuccess ? 'Visit deleted.' : visitUpdated ? 'Visit updated.' : 'Visit saved.'}
          </p>
        )}
        {(deletion.data?.photoCleaned === false || location.state?.photoCleanupFailed) && (
          <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900" role="alert">The visit change was saved, but the previous photo could not be removed from storage.</p>
        )}
        {deletion.isError && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-900" role="alert">{deletion.error.message}</p>}

        {visits.isPending && <p className="rounded-2xl border border-border bg-white p-5 text-sm text-muted" role="status">Loading visits…</p>}
        {visits.isError && <div className="rounded-2xl border border-border bg-white p-5" role="alert"><p className="mb-3 font-semibold">Could not load visits.</p><Button onClick={() => void visits.refetch()}>Try again</Button></div>}

        {visits.data?.length === 0 && (
          <div className="rounded-3xl border border-dashed border-border bg-white p-10 text-center shadow-card">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand/10 text-brand"><AppIcon name={search ? 'search' : 'visits'} className="size-7" /></span>
            <h2 className="mt-4 font-extrabold">{page > 0 ? 'No more visits' : search ? 'No matching visits' : visitDate ? 'No visits on this date' : 'No visits yet'}</h2>
          </div>
        )}

        {visibleVisits.length > 0 && (
          <div className="grid gap-3 md:grid-cols-2">
            {visibleVisits.map((visit) => (
              <VisitCard key={`${visit.source}-${visit.id}`} visit={visit} onDelete={() => deleteVisit(visit)}
                flags={flagsByVisit.get(`${visit.source}:${visit.id}`)}
                deleteDisabled={deletion.isPending} deleting={deletion.isPending && deletion.variables === visit.id} />
            ))}
          </div>
        )}

        {(page > 0 || hasNextPage) && (
          <div className="mt-5 flex items-center justify-between gap-3">
            <Button className="bg-white text-brand ring-1 ring-border" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</Button>
            <span className="text-sm font-bold text-muted">Page {page + 1}</span>
            <Button disabled={!hasNextPage} onClick={() => setPage((value) => value + 1)}>Next</Button>
          </div>
        )}
      </div>
    </main>
  )
}

function VisitCard({ visit, onDelete, deleteDisabled, deleting, flags }: {
  visit: SalesVisitSummary; onDelete: () => void; deleteDisabled: boolean; deleting: boolean; flags?: VisitNoteFlags
}) {
  const path = `/sales/visits/${visit.source === 'log' ? 'log/' : ''}${visit.id}`
  const name = visit.shop_name ?? 'Shop visit'
  const iconClass = 'grid size-11 shrink-0 place-items-center rounded-xl border border-border transition disabled:opacity-50'

  return (
    <article className="rounded-3xl border border-border bg-white p-4 shadow-card transition hover:border-brand/25 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <Link to={path} className="group min-w-0 flex-1 rounded-lg">
          <p className="text-xs font-semibold text-muted">{formatISTDate(visit.visited_at)} · {formatISTTime(visit.visited_at)}</p>
          <h2 className="mt-2 break-words text-lg font-extrabold group-hover:text-brand">{name}</h2>
          {visit.shop_address && <p className="mt-0.5 line-clamp-2 break-words text-sm text-muted">{visit.shop_address}</p>}
        </Link>
        {visit.source === 'log' && (
          <div className="flex shrink-0 gap-1.5">
            <Link to={`${path}/edit`} className={`${iconClass} bg-brand/5 text-brand hover:bg-brand/10`}
              aria-label={`Edit visit for ${name}`} title="Edit visit"><AppIcon name="edit" /></Link>
            <button type="button" onClick={onDelete} disabled={deleteDisabled} aria-busy={deleting}
              className={`${iconClass} border-red-100 bg-red-50 text-red-700 hover:bg-red-100`}
              aria-label={`Delete visit for ${name}`} title="Delete visit">
              {deleting ? <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" /> : <AppIcon name="delete" />}
            </button>
          </div>
        )}
      </div>
      {(visit.outcome || visit.below_min_rate || visit.follow_up_date || flags?.has_ticket || flags?.has_follow_up) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {visit.outcome && <span className="rounded-full bg-brand/10 px-3 py-1.5 text-xs font-bold text-brand">{formatVisitOutcome(visit.outcome)}</span>}
          {visit.below_min_rate && <span className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900">Below minimum rate</span>}
          {visit.follow_up_date && <span className="rounded-full bg-brand/10 px-3 py-1.5 text-xs font-bold text-brand">Follow-up {formatISTDate(visit.follow_up_date)}</span>}
          {flags?.has_ticket && <Link to={`${path}#admin-feedback`} className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900">
            <AppIcon name="ticket" className="size-3.5" /> Admin ticket
          </Link>}
          {flags?.has_follow_up && <Link to={`${path}#admin-feedback`} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-3 py-1.5 text-xs font-bold text-brand">
            <AppIcon name="followUp" className="size-3.5" /> Admin follow-up request
          </Link>}
        </div>
      )}
    </article>
  )
}
