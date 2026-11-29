import { useEffect, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { AppIcon } from '../../components/AppShell'
import { Button } from '../../components/Button'
import { FormSelect } from '../../components/FormSelect'
import { AdminVisitActions } from '../../components/VisitAdminFeedback'
import { DateFilter } from '../../components/DateFilter'
import { allDates, useDateFilter } from '../../hooks/useDateFilter'
import { formatISTDate, formatISTTime } from '../../lib/dateTime'
import { formatVisitOutcome, isVisitSchemaMissing } from '../../lib/salesVisits'
import { supabase, type AdminVisitSummary } from '../../lib/supabaseClient'

const pageSize = 20
const searchLimit = 120
const controlClass = 'block min-h-12 w-full min-w-0 rounded-xl border border-border bg-white px-3.5 text-base'

export function AdminVisitsPage() {
  const { state } = useAuth()
  if (state.status !== 'active') return null
  return <AdminVisitHistory key={state.profile.id} userId={state.profile.id} />
}

function AdminVisitHistory({ userId }: { userId: string }) {
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [salesperson, setSalesperson] = useState('')
  const [dateFilter, setDateFilter] = useState(allDates)
  const visitDate = useDateFilter(dateFilter)
  const [page, setPage] = useState(0)
  const draftSearch = draft.trim()
  const waitingForSearch = draftSearch !== search

  useEffect(() => {
    if (!waitingForSearch) return
    const timer = window.setTimeout(() => {
      setSearch(draftSearch)
      setPage(0)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [draftSearch, waitingForSearch])

  const salespeople = useQuery({
    queryKey: ['admin-visit-salespeople', userId],
    queryFn: async ({ signal }) => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const { data, error } = await supabase.rpc('admin_visit_salespeople').abortSignal(signal)
      if (error) throw error
      return data
    },
    retry: false,
  })
  const visits = useQuery({
    queryKey: ['admin-visits', userId, search, salesperson, page, visitDate],
    queryFn: async ({ signal }) => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const { data, error } = await supabase.rpc('admin_visit_history', {
        p_search: search, p_salesperson_id: salesperson || null, p_offset: page * pageSize, p_limit: pageSize + 1,
        ...(visitDate ? { p_visit_date: visitDate } : {}),
      }).abortSignal(signal)
      if (error) throw error
      return data
    },
    retry: false,
    refetchInterval: 10_000,
  })

  const rows = visits.data?.slice(0, pageSize) ?? []
  const hasNext = (visits.data?.length ?? 0) > pageSize
  const filtered = Boolean(search || salesperson || visitDate)
  const loading = waitingForSearch || visits.isPending

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSearch(draftSearch)
    setPage(0)
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <header className="mb-5">
        <h1 className="text-3xl font-extrabold tracking-tight">Visits</h1>
        <p className="mt-1 text-sm text-muted">See the visits recorded by your sales team, newest first.</p>
      </header>

      <form role="search" onSubmit={applySearch}
        className="mb-5 grid items-start gap-4 rounded-3xl border border-border bg-white p-4 shadow-card sm:grid-cols-2 sm:p-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 sm:col-span-2 xl:col-span-1">
          <label htmlFor="team-visit-search" className="mb-1.5 block text-sm font-bold">Search visits</label>
          <div className="flex gap-2">
            <input id="team-visit-search" type="search" enterKeyHint="search" maxLength={searchLimit} value={draft}
              placeholder="Shop or salesperson" className={controlClass} onChange={(event) => setDraft(event.target.value)} />
            <Button type="submit" className="inline-flex shrink-0 items-center gap-2">
              <AppIcon name="search" className="size-4" />Search
            </Button>
          </div>
        </div>

        <div className="min-w-0">
          <label htmlFor="team-visit-salesperson" className="mb-1.5 block text-sm font-bold">Salesperson</label>
          <FormSelect id="team-visit-salesperson" className={controlClass} value={salesperson} disabled={!salespeople.data?.length}
            onChange={(event) => {
              setSalesperson(event.target.value)
              setSearch(draftSearch)
              setPage(0)
            }}>
            <option value="">{salespeople.isPending ? 'Loading salespeople…' : 'All salespeople'}</option>
            {salespeople.data?.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
          </FormSelect>
          {salespeople.isError && !isAdminVisitSetupMissing(salespeople.error) && (
            <p className="mt-2 text-sm text-red-900" role="alert">
              Could not load salespeople.{' '}
              <button type="button" className="font-bold underline" onClick={() => void salespeople.refetch()}>Try again</button>
            </p>
          )}
          {salespeople.data?.length === 0 && <p className="mt-2 text-sm text-muted">No active salespeople.</p>}
        </div>

        <DateFilter value={dateFilter} onChange={(value) => {
          setDateFilter(value)
          setSearch(draftSearch)
          setPage(0)
        }} />

        {(draft || filtered || dateFilter.period !== 'all') && (
          <button type="button" className="min-h-10 w-fit text-sm font-bold text-brand underline"
            onClick={() => { setDraft(''); setSearch(''); setSalesperson(''); setDateFilter(allDates); setPage(0) }}>Clear filters</button>
        )}
      </form>

      <section aria-label="Visit history" aria-busy={loading} className="overflow-hidden rounded-3xl border border-border bg-white shadow-card">
        {loading ? <p role="status" className="p-5 text-sm text-muted">{filtered || waitingForSearch ? 'Searching visits…' : 'Loading visits…'}</p>
          : visits.isError ? (
            <div className="space-y-3 p-5 text-sm text-red-900" role="alert">
              <p>{isAdminVisitSetupMissing(visits.error)
                ? visitDate ? 'Apply the Visits date filter and order bills migration in Supabase to filter by date.' : 'Apply the Admin Visits SQL migration in Supabase to enable this page.'
                : 'Could not load visits.'}</p>
              <Button onClick={() => { void visits.refetch(); void salespeople.refetch() }}>Try again</Button>
            </div>
          ) : rows.length === 0 ? (
            <p role="status" className="p-8 text-center font-semibold text-muted">{page > 0 ? 'No more visits.' : filtered ? 'No matching visits.' : 'No visits recorded yet.'}</p>
          ) : (
            <>
              <div aria-hidden="true" className="hidden grid-cols-[1.5fr_1fr_1fr_1fr_6rem] gap-4 bg-canvas px-5 py-3 text-xs font-bold uppercase tracking-wide text-muted md:grid">
                <span>Shop</span><span>Salesperson</span><span>Visited (IST)</span><span>Outcome</span><span>Actions</span>
              </div>
              <ul className="divide-y divide-border">
                {rows.map((visit) => <VisitRow key={`${visit.source}:${visit.user_id}:${visit.id}`} visit={visit} />)}
              </ul>
            </>
          )}
        {!loading && !visits.isError && (page > 0 || hasNext) && (
          <div className="flex items-center justify-between gap-2 border-t border-border p-3">
            <Button disabled={page === 0} onClick={() => setPage((current) => current - 1)}>Previous</Button>
            <span className="text-sm text-muted">Page {page + 1}</span>
            <Button disabled={!hasNext} onClick={() => setPage((current) => current + 1)}>Next</Button>
          </div>
        )}
      </section>
    </main>
  )
}

function VisitRow({ visit }: { visit: AdminVisitSummary }) {
  const shop = visit.shop_name ?? 'Shop visit'
  const detailPath = `/admin/visits/${visit.source}/${visit.user_id}/${visit.id}`

  return (
    <li className="group relative grid grid-cols-2 items-start gap-3 px-4 py-4 text-sm transition-colors hover:bg-canvas md:grid-cols-[1.5fr_1fr_1fr_1fr_6rem] md:gap-4 md:px-5">
      <div className="col-span-2 min-w-0 break-words md:col-span-1">
        <Link to={detailPath}
          className="font-extrabold text-brand underline-offset-2 group-hover:underline after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-focus focus-visible:after:ring-inset">
          {shop}<span className="sr-only"> visit details</span>
        </Link>
        {visit.shop_address && <p className="mt-0.5 text-muted">{visit.shop_address}</p>}
      </div>
      <div className="min-w-0 break-words">
        <p className="text-xs font-semibold text-muted md:sr-only">Salesperson</p>
        <p className="font-semibold">{visit.salesperson_name ?? 'Unknown salesperson'}</p>
        {visit.salesperson_name && !visit.salesperson_active && <p className="text-xs text-muted">Former or inactive</p>}
      </div>
      <div>
        <p className="text-xs font-semibold text-muted md:sr-only">Visited (IST)</p>
        <time dateTime={visit.visited_at}>
          <span className="block">{formatISTDate(visit.visited_at)}</span>
          <span className="text-xs text-muted">{formatISTTime(visit.visited_at)}</span>
        </time>
      </div>
      <div className="flex min-w-0 flex-wrap items-start gap-2 md:flex-col">
        {visit.outcome && <span className="rounded-full bg-brand/10 px-2.5 py-1 text-xs font-bold text-brand">{formatVisitOutcome(visit.outcome)}</span>}
        {visit.below_min_rate && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">Below minimum rate</span>}
        {visit.follow_up_date && <span className="text-xs text-muted">Follow-up {formatISTDate(visit.follow_up_date)}</span>}
        {!visit.outcome && !visit.below_min_rate && !visit.follow_up_date && <span className="text-xs text-muted">No outcome recorded</span>}
      </div>
      <AdminVisitActions visit={{ id: visit.id, user_id: visit.user_id, source: visit.source, shop }} />
    </li>
  )
}

function isAdminVisitSetupMissing(error: unknown) {
  if (typeof error !== 'object' || !error || !('code' in error)) return false
  const { code } = error
  return typeof code === 'string' && (code === 'PGRST202' || code === '42883' || isVisitSchemaMissing({ code }))
}
