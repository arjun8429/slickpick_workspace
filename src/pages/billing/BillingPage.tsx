import { useEffect, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { AppIcon } from '../../components/AppShell'
import { Button } from '../../components/Button'
import { DateFilter } from '../../components/DateFilter'
import { FormSelect } from '../../components/FormSelect'
import { allDates, useDateFilter } from '../../hooks/useDateFilter'
import { formatBillNumber } from '../../lib/billDocument'
import { billingHistoryQuery, billingSalespeopleQuery, billingSetupMessage, billsPageSize } from '../../lib/billing'
import { formatISTDate } from '../../lib/dateTime'
import { rupees } from '../../lib/quotePricing'
import { isQuoteSetupMissing } from '../../lib/salesQuotes'

const field = 'block min-h-12 w-full min-w-0 rounded-xl border border-border bg-white px-3.5 text-base'
const columns = 'lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)]'

export function BillingPage() {
  const { state } = useAuth()
  if (state.status !== 'active') return null
  return <BillingHistory key={state.profile.id} userId={state.profile.id} admin={state.profile.role === 'admin'} />
}

function BillingHistory({ userId, admin }: { userId: string; admin: boolean }) {
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [salesperson, setSalesperson] = useState('')
  const [date, setDate] = useState(allDates)
  const [page, setPage] = useState(0)
  const billDate = useDateFilter(date)
  const draftSearch = draft.trim()
  const waitingForSearch = draftSearch !== search
  const base = admin ? '/admin/billing' : '/sales/billing'

  useEffect(() => {
    if (!waitingForSearch) return
    const timer = window.setTimeout(() => { setSearch(draftSearch); setPage(0) }, 250)
    return () => window.clearTimeout(timer)
  }, [draftSearch, waitingForSearch])

  const bills = useQuery(billingHistoryQuery(userId, search, salesperson, billDate, page))
  const salespeople = useQuery(billingSalespeopleQuery(userId, admin))
  const rows = bills.data?.slice(0, billsPageSize) ?? []
  const next = (bills.data?.length ?? 0) > billsPageSize
  const filtered = Boolean(search || salesperson || billDate)
  const loading = waitingForSearch || bills.isPending

  function applySearch(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    setSearch(draftSearch)
    setPage(0)
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <header className="mb-5">
        <h1 className="text-3xl font-extrabold tracking-tight">Billing</h1>
        <p className="mt-1 text-sm text-muted">{admin ? 'Find bills issued from your sales team’s quotations.' : 'Open the bills issued from your quotations.'}</p>
      </header>
      <form role="search" onSubmit={applySearch}
        className={`mb-5 grid items-start gap-4 rounded-3xl border border-border bg-white p-4 shadow-card sm:p-5 ${admin ? 'sm:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]' : 'sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]'}`}>
        <div className={admin ? 'min-w-0 sm:col-span-2 xl:col-span-1' : 'min-w-0'}>
          <label htmlFor="bill-search" className="mb-1.5 block text-sm font-bold">Search bills</label>
          <div className="flex gap-2">
            <input id="bill-search" type="search" value={draft} maxLength={120} onChange={(event) => setDraft(event.target.value)}
              enterKeyHint="search" placeholder={admin ? 'Customer, bill no. or salesperson' : 'Customer, bill or quote number'} className={field} />
            <Button type="submit" className="inline-flex shrink-0 items-center gap-2"><AppIcon name="search" className="size-4" />Search</Button>
          </div>
        </div>
        {admin && (
          <div className="min-w-0">
            <label htmlFor="billing-salesperson" className="mb-1.5 block text-sm font-bold">Salesperson</label>
            <FormSelect id="billing-salesperson" className={field} value={salesperson} disabled={!salespeople.data?.length}
              onChange={(event) => { setSalesperson(event.target.value); applySearch() }}>
              <option value="">{salespeople.isPending ? 'Loading salespeople…' : 'All salespeople'}</option>
              {salespeople.data?.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
            </FormSelect>
            {salespeople.isError && !bills.isError && <p role="alert" className="mt-1 text-sm text-red-900">
              Could not load salespeople.{' '}<button type="button" onClick={() => void salespeople.refetch()} className="min-h-8 font-bold underline">Try again</button>
            </p>}
          </div>
        )}
        <DateFilter value={date} label="Bill date" onChange={(value) => { setDate(value); applySearch() }} />
        {(draft || filtered || date.period !== 'all') && (
          <button type="button" className="min-h-11 w-fit text-sm font-bold text-brand underline"
            onClick={() => { setDraft(''); setSearch(''); setSalesperson(''); setDate(allDates); setPage(0) }}>Clear filters</button>
        )}
      </form>

      <section aria-label="Bill history" aria-busy={loading} className="overflow-hidden rounded-3xl border border-border bg-white shadow-card">
        {loading ? <p className="p-5 text-sm text-muted" role="status">{filtered || waitingForSearch ? 'Searching bills…' : 'Loading bills…'}</p>
          : bills.isError ? (
            <div className="space-y-3 p-5 text-sm text-red-900" role="alert">
              <p>{isQuoteSetupMissing(bills.error) ? billingSetupMessage : 'Could not load bills.'}</p>
              <Button onClick={() => { void bills.refetch(); if (admin) void salespeople.refetch() }}>Try again</Button>
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center text-muted" role="status">
              <AppIcon name="bill" className="mx-auto mb-2 size-7 text-brand" />
              <p className="font-bold">{page > 0 ? 'No more bills.' : filtered ? 'No matching bills.' : 'No bills issued yet.'}</p>
            </div>
          ) : (
            <>
              <div aria-hidden="true" className={`hidden gap-3 bg-canvas px-5 py-3 text-xs font-bold uppercase tracking-wide text-muted lg:grid ${columns}`}>
                <span>Bill / Customer</span><span>Salesperson</span><span>Issued (IST)</span><span className="text-right">Amount payable</span>
              </div>
              <ul className="divide-y divide-border">
                {rows.map((bill) => (
                  <li key={bill.quote_id}>
                    <Link to={`${base}/${bill.quote_id}`} className={`grid grid-cols-[minmax(0,1fr)_minmax(0,auto)] items-center gap-x-3 gap-y-1 px-4 py-4 hover:bg-canvas lg:px-5 ${columns}`}>
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <p className="text-xs font-bold text-brand">{formatBillNumber(bill.order_number)}</p>
                        <p className="font-extrabold">{bill.customer_name}</p>
                      </div>
                      <div className="col-start-1 row-start-2 min-w-0 text-sm text-muted [overflow-wrap:anywhere] lg:col-auto lg:row-auto">
                        {bill.salesperson}
                        {admin && bill.converted_by_admin && <p className="text-xs">Billed by admin</p>}
                      </div>
                      <time dateTime={bill.created_at} className="col-start-1 row-start-3 text-xs text-muted lg:col-auto lg:row-auto lg:text-sm">{formatISTDate(bill.created_at)}</time>
                      <p className="col-start-2 row-span-3 row-start-1 text-right font-extrabold tabular-nums [overflow-wrap:anywhere] lg:col-auto lg:row-auto">{rupees(bill.total)}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        {!loading && !bills.isError && (page > 0 || next) && (
          <div className="flex items-center justify-between gap-2 border-t border-border p-3">
            <Button disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</Button>
            <span className="text-sm text-muted">Page {page + 1}</span>
            <Button disabled={!next} onClick={() => setPage((value) => value + 1)}>Next</Button>
          </div>
        )}
      </section>
    </main>
  )
}
