import { useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import type { Role } from '../../auth/roles'
import { useAuth } from '../../auth/useAuth'
import { Button } from '../../components/Button'
import { DocumentPdfActions } from '../../components/DocumentPdfActions'
import { formatBillNumber, type BillDocumentData } from '../../lib/billDocument'
import { quoteDocumentFromRow } from '../../lib/quoteDocument'
import { isQuoteSetupMissing, orderSetupMessage, quoteDetailQuery, quoteOrderQuery } from '../../lib/salesQuotes'
import { BillDocument } from './BillDocument'

const link = 'inline-flex min-h-11 w-fit items-center rounded-xl px-3 text-sm font-bold text-brand hover:bg-brand/5'

export function BillDetailPage() {
  const { state } = useAuth()
  const { id } = useParams()
  if (state.status !== 'active') return null
  return <BillDetail key={`${state.profile.id}:${id}`} id={id} userId={state.profile.id} role={state.profile.role} />
}

export function LegacyBillRedirect() {
  const { state } = useAuth()
  const { id } = useParams()
  if (state.status !== 'active' || !id) return null
  const base = state.profile.role === 'admin' ? '/admin' : '/sales'
  return <Navigate to={`${base}/billing/${id}`} replace />
}

function BillDetail({ id, userId, role }: { id?: string; userId: string; role: Role }) {
  const location = useLocation()
  const base = role === 'admin' ? '/admin' : '/sales'
  useEffect(() => { window.scrollTo(0, 0) }, [])

  const order = useQuery(quoteOrderQuery(userId, id))
  const quote = useQuery(quoteDetailQuery(userId, role, id))
  const savedOrder = order.data
  const savedQuote = quote.data
  const bill = useMemo<BillDocumentData | null>(() => {
    if (!savedOrder || !savedQuote) return null
    const source = quoteDocumentFromRow(savedQuote)
    return { ...source, number: formatBillNumber(savedOrder.order_number), issuedAt: savedOrder.created_at, quoteNumber: source.number }
  }, [savedOrder, savedQuote])
  const loading = order.isPending || quote.isPending
  const error = order.error ?? quote.error

  return (
    <main className="quote-print-page mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <div className="quote-print-controls mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="flex flex-wrap gap-x-1">
          <Link to={`${base}/billing`} className="hidden min-h-11 w-fit items-center rounded-xl px-3 text-sm font-bold text-brand hover:bg-brand/5 lg:inline-flex">← Billing</Link>
          {savedQuote && <Link to={`${base}/quotes/${savedQuote.id}`} className={link}>View quotation</Link>}
        </div>
        {bill && <DocumentPdfActions document={bill} />}
      </div>
      {bill && location.state?.billGenerated && <p role="status" className="quote-print-controls mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
        Bill {bill.number} created and saved in Billing.
      </p>}
      {loading && !error && <p role="status" className="p-4 text-sm text-muted">Loading bill…</p>}
      {error && <div role="alert" className="space-y-2 p-4 text-sm text-red-900">
        <p>{isQuoteSetupMissing(error) ? orderSetupMessage : 'Could not load this bill.'}</p>
        <Button onClick={() => { void order.refetch(); void quote.refetch() }}>Try again</Button>
      </div>}
      {!loading && !error && !bill && <p role="status" className="p-4 text-sm text-muted">Bill not found.</p>}
      {bill && <BillDocument bill={bill} />}
    </main>
  )
}
