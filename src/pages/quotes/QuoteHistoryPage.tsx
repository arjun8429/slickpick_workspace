import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import type { Role } from '../../auth/roles'
import { AppIcon } from '../../components/AppShell'
import { Button } from '../../components/Button'
import { DocumentPdfActions } from '../../components/DocumentPdfActions'
import { formatISTDate, todayIST } from '../../lib/dateTime'
import { quoteDocumentFromRow } from '../../lib/quoteDocument'
import { formatQuoteNumber, rupees } from '../../lib/quotePricing'
import { isQuoteSetupMissing, orderSetupMessage, quoteDetailQuery, quoteHistoryQuery, quoteOrderQuery, quotePageSize, quoteSetupMessage } from '../../lib/salesQuotes'
import { supabase } from '../../lib/supabaseClient'
import { QuoteDocument } from './QuoteDocument'

const linkButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold text-brand hover:bg-brand/5'
const primaryLink = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-hover'
const orderAction = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-50'
const pageClass = 'mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8'

export function QuoteHistoryPage() {
  const { state } = useAuth()
  if (state.status !== 'active') return null
  return <QuoteHistory key={state.profile.id} userId={state.profile.id} role={state.profile.role} />
}

function QuoteHistory({ userId, role }: { userId: string; role: Role }) {
  const admin = role === 'admin'
  const base = admin ? '/admin/quotes' : '/sales/quotes'
  const [params, setParams] = useSearchParams()
  const search = (params.get('q') ?? '').trim().slice(0, 120)
  const [page, setPage] = useState(0)
  const quotes = useQuery(quoteHistoryQuery(userId, role, search, page))
  const rows = quotes.data?.slice(0, quotePageSize) ?? []
  const today = todayIST()

  function searchQuotes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = String(new FormData(event.currentTarget).get('q') ?? '').trim()
    setPage(0)
    setParams(value ? { q: value } : {})
  }

  return (
    <main className={pageClass}>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight">{admin ? 'Quote register' : 'My quotes'}</h1>
          <p className="mt-1 text-sm text-muted">{admin ? 'Track quotations issued by your sales team.' : 'Open or share a quotation you’ve issued.'}</p>
        </div>
        <Link to={admin ? `${base}/gst` : `${base}/new`} className={primaryLink}>
          <AppIcon name={admin ? 'rates' : 'quote'} />{admin ? 'Product GST' : 'Generate quote'}
        </Link>
      </header>

      <section className="overflow-hidden rounded-3xl border border-border bg-white shadow-card">
        <form key={search} role="search" onSubmit={searchQuotes} className="flex flex-wrap items-center gap-2 border-b border-border p-4">
          <input aria-label="Search quotes" name="q" type="search" defaultValue={search} maxLength={120}
            placeholder={admin ? 'Customer, salesperson or quote number' : 'Customer or quote number'}
            className="min-h-12 min-w-0 flex-[1_1_12rem] rounded-xl border border-border px-3 text-base sm:max-w-md" />
          <Button type="submit"><span className="flex items-center gap-2"><AppIcon name="search" />Search</span></Button>
          {search && <button className={linkButton} type="button" onClick={() => { setPage(0); setParams({}) }}>Clear</button>}
        </form>
        {quotes.isPending && <p className="p-5 text-sm text-muted" role="status">Loading quotations…</p>}
        {quotes.isError && <QuoteError error={quotes.error} retry={() => void quotes.refetch()} />}
        {quotes.isSuccess && rows.length === 0 && (
          <div className="p-8 text-center text-muted">
            <AppIcon name="quote" className="mx-auto mb-3 size-8 text-brand" />
            <p className="font-bold">{search ? 'No matching quotations.' : page > 0 ? 'No more quotations.' : 'No quotations issued yet.'}</p>
          </div>
        )}
        {rows.length > 0 && (
          <>
            <div aria-hidden="true" className="hidden grid-cols-[1.5fr_1fr_1fr_1fr] gap-3 bg-canvas px-5 py-3 text-xs font-bold uppercase tracking-wide text-muted md:grid">
              <span>Quote / Customer</span><span>{admin ? 'Salesperson' : 'Customer type'}</span><span>Issued</span><span className="text-right">Total</span>
            </div>
            <ul className="divide-y divide-border">
              {rows.map((quote) => (
                <li key={quote.id}>
                  <Link to={`${base}/${quote.id}`}
                    className="grid grid-cols-[minmax(0,1fr)_minmax(0,auto)] items-center gap-x-3 gap-y-1 px-4 py-4 hover:bg-canvas md:grid-cols-[1.5fr_1fr_1fr_1fr] md:px-5">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-brand">{formatQuoteNumber(quote.quote_number)}</p>
                      <p className="break-words font-extrabold">{quote.customer_name}</p>
                    </div>
                    <p className="col-start-1 row-start-2 min-w-0 break-words text-sm text-muted md:col-auto md:row-auto">
                      {admin ? quote.salesperson : quote.customer_type}
                    </p>
                    <p className="col-start-1 row-start-3 text-xs text-muted md:col-auto md:row-auto md:text-sm">{formatISTDate(quote.created_at)}</p>
                    <div className="col-start-2 row-span-3 row-start-1 text-right md:col-auto md:row-auto">
                      <p className="font-extrabold tabular-nums [overflow-wrap:anywhere]">{rupees(quote.total)}</p>
                      <p className={`text-xs font-semibold ${quote.valid_until >= today ? 'text-emerald-800' : 'text-muted'}`}>
                        {quote.valid_until >= today ? 'Valid' : 'Expired'}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        {(page > 0 || (quotes.data?.length ?? 0) > quotePageSize) && (
          <div className="flex items-center justify-between gap-2 border-t border-border p-3">
            <Button disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</Button>
            <span className="text-sm text-muted">Page {page + 1}</span>
            <Button disabled={(quotes.data?.length ?? 0) <= quotePageSize} onClick={() => setPage((value) => value + 1)}>Next</Button>
          </div>
        )}
      </section>
    </main>
  )
}

export function QuoteDetailPage() {
  const { state } = useAuth()
  const { id } = useParams()
  if (state.status !== 'active') return null
  return <QuoteDetail key={`${state.profile.id}:${id}`} userId={state.profile.id} role={state.profile.role} id={id} />
}

function QuoteDetail({ userId, role, id }: { userId: string; role: Role; id?: string }) {
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  useEffect(() => { window.scrollTo(0, 0) }, [])
  const admin = role === 'admin'
  const base = admin ? '/admin' : '/sales'
  const quote = useQuery(quoteDetailQuery(userId, role, id))
  const record = quote.data
  const order = useQuery(quoteOrderQuery(userId, record?.id))
  const document = useMemo(() => record ? quoteDocumentFromRow(record) : null, [record])

  const conversion = useMutation({
    networkMode: 'always',
    mutationFn: async (quoteId: string) => {
      if (!supabase || !navigator.onLine) throw new Error('Reconnect to convert this quote to an order.')
      const { data, error } = await supabase.rpc('convert_sales_quote_to_order', { p_quote_id: quoteId })
      if (error) throw error
      return data
    },
    onSuccess: async (order, quoteId) => {
      const { queryKey } = quoteOrderQuery(userId, quoteId)
      await queryClient.cancelQueries({ queryKey })
      if (order?.quote_id === quoteId) queryClient.setQueryData(queryKey, order)
      else void queryClient.invalidateQueries({ queryKey })
      void queryClient.invalidateQueries({ queryKey: ['billing-history'] })
      void queryClient.invalidateQueries({ queryKey: ['billing-salespeople'] })
      navigate(`${base}/billing/${quoteId}`, { state: { billGenerated: true } })
    },
  })

  return (
    <main className={`${pageClass} quote-print-page`}>
      <div className="quote-print-controls mb-4 flex flex-col items-stretch justify-between gap-2 md:flex-row md:items-start">
        <Link to={`${base}/quotes`} className="hidden min-h-11 w-fit shrink-0 items-center justify-center rounded-xl px-3 text-sm font-bold text-brand hover:bg-brand/5 lg:inline-flex">
          ← {admin ? 'Quote register' : 'My quotes'}
        </Link>
        {document && record && (
          <div className="grid gap-2 sm:flex sm:items-start md:justify-end">
            <DocumentPdfActions document={document} />
            {order.data ? (
              <Link to={`${base}/billing/${record.id}`} className={`${orderAction} shrink-0`}><AppIcon name="bill" className="size-4" />View bill</Link>
            ) : (
              <button type="button" className={`${orderAction} shrink-0`} disabled={order.isPending || conversion.isPending}
                onClick={() => conversion.mutate(record.id)}>
                <AppIcon name="bill" className="size-4" />{conversion.isPending ? 'Creating bill…' : 'Create bill'}
              </button>
            )}
          </div>
        )}
      </div>
      {record && location.state?.generated && (
        <p role="status" className="quote-print-controls mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Quotation generated and saved.</p>
      )}
      {quote.isPending && <p role="status" className="p-4 text-sm text-muted">Loading quotation…</p>}
      {quote.isError && <QuoteError error={quote.error} retry={() => void quote.refetch()} />}
      {quote.isSuccess && !record && <p role="alert" className="p-4 text-sm text-muted">Quotation not found.</p>}
      {conversion.isError && (
        <p className="quote-print-controls mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-900" role="alert">
          {isQuoteSetupMissing(conversion.error) ? orderSetupMessage : conversion.error instanceof Error ? conversion.error.message : 'Could not create the bill. Try again.'}
        </p>
      )}
      {document && <QuoteDocument {...document} />}
    </main>
  )
}

export function QuoteError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="space-y-3 p-5 text-sm text-red-900">
      <p>{isQuoteSetupMissing(error) ? quoteSetupMessage : 'Could not load quotations. Check your connection and try again.'}</p>
      <Button onClick={retry}>Try again</Button>
    </div>
  )
}
