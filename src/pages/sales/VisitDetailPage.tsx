import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../auth/useAuth'
import { Button } from '../../components/Button'
import { SalesBottomNav } from '../../components/SalesBottomNav'
import { VisitAdminFeedback } from '../../components/VisitAdminFeedback'
import { formatISTDate, formatISTTime } from '../../lib/dateTime'
import { rupees } from '../../lib/quotePricing'
import { formatVisitOutcome } from '../../lib/salesVisits'
import { supabase, type LegacyVisitDetail } from '../../lib/supabaseClient'
import { Detail, ShopLocationDetail, VisitPhoto } from './VisitLogDetailPage'

export function VisitDetailPage() {
  const { id } = useParams()
  const { state } = useAuth()
  const viewerId = state.status === 'active' ? state.profile.id : null
  const visit = useQuery({
    queryKey: ['visit-detail', viewerId, id],
    enabled: Boolean(viewerId && id),
    queryFn: async ({ signal }): Promise<LegacyVisitDetail | null> => {
      if (!supabase || !id || !viewerId) throw new Error('Visit not found')
      const client = supabase
      const record = await client.from('visits').select('*').eq('id', id).eq('user_id', viewerId).abortSignal(signal).maybeSingle()
      if (record.error) throw record.error
      if (!record.data) return null
      const [shop, items, photos] = await Promise.all([
        client.from('shops').select('name,area').eq('id', record.data.shop_id).abortSignal(signal).maybeSingle(),
        client.from('visit_items').select('kind,quantity,rate,below_min_rate,product_id').eq('visit_id', id).abortSignal(signal),
        client.from('visit_photos').select('id,kind,storage_path').eq('visit_id', id).abortSignal(signal),
      ])
      if (shop.error) throw shop.error
      if (items.error) throw items.error
      if (photos.error) throw photos.error

      const productIds = [...new Set(items.data.map((item) => item.product_id))]
      const products = new Map<string, NonNullable<LegacyVisitDetail['items'][number]['products']>>()
      if (productIds.length) {
        const result = await client.from('products').select('id,name,unit').in('id', productIds).abortSignal(signal)
        if (result.error) throw result.error
        for (const product of result.data) products.set(product.id, product)
      }
      return {
        visit: record.data,
        shop: shop.data,
        items: items.data.map((item) => ({ ...item, products: products.get(item.product_id) ?? null })),
        photos: photos.data,
      }
    },
  })

  return (
    <>
      <main className="mx-auto max-w-3xl px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:py-8">
        <Link to="/sales/visits" className="mb-3 hidden min-h-11 items-center text-sm font-bold text-brand lg:inline-flex">← Back to visits</Link>
        {visit.isPending && <p role="status" className="text-sm text-muted">Loading visit…</p>}
        {visit.isError && <div role="alert"><p className="mb-3">Could not load this visit.</p><Button onClick={() => void visit.refetch()}>Try again</Button></div>}
        {visit.isSuccess && !visit.data && <p role="alert">Visit not found.</p>}
        {visit.data && viewerId && (
          <>
            <LegacyVisitDetails data={visit.data} viewerId={viewerId} />
            <VisitAdminFeedback viewerId={viewerId} visit={{ id: visit.data.visit.id, user_id: visit.data.visit.user_id, source: 'legacy' }} />
          </>
        )}
      </main>
      <SalesBottomNav />
    </>
  )
}

export function LegacyVisitDetails({ data, viewerId, salesperson, actions }: {
  data: LegacyVisitDetail; viewerId: string; salesperson?: string; actions?: ReactNode
}) {
  const { visit, shop, items, photos } = data
  const orderTotal = items.filter((item) => item.kind === 'order')
    .reduce((total, item) => total + Number(item.quantity) * Number(item.rate ?? 0), 0)

  return (
    <article className="overflow-hidden rounded-3xl border border-border bg-white shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-brand/5 p-5 sm:p-7">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-muted">{formatISTDate(visit.visited_at)} · {formatISTTime(visit.visited_at)} IST</p>
          <h1 className="mt-2 break-words text-3xl font-extrabold tracking-tight">{shop?.name ?? 'Shop visit'}</h1>
          {salesperson && <p className="mt-1 break-words text-sm text-muted">Recorded by {salesperson}</p>}
        </div>
        {actions}
      </header>
      <dl className="divide-y divide-border px-5 sm:px-7">
        <Detail label="Shop address" value={shop?.area} />
        <Detail label="Visit type" value={visit.visit_type} />
        <Detail label="Outcome" value={formatVisitOutcome(visit.outcome)} />
        <Detail label="Lead temperature" value={visit.lead_temperature} />
        <Detail label="Decision maker met" value={visit.decision_maker_met} />
        <Detail label="Payment terms" value={[visit.payment_terms, visit.credit_days ? `${visit.credit_days} days` : null].filter(Boolean).join(' · ')} />
        <Detail label="Competitor" value={[visit.competitor_brand, visit.competitor_price == null ? null : rupees(visit.competitor_price)].filter(Boolean).join(' · ')} />
        <Detail label="Reason for no order" value={visit.loss_reason?.replaceAll('_', ' ')} />
        <Detail label="Next follow-up" value={visit.next_followup_date ? formatISTDate(visit.next_followup_date) : null} />
        {visit.gps_lat != null && visit.gps_lng != null && <ShopLocationDetail latitude={visit.gps_lat} longitude={visit.gps_lng} />}
        <Detail label="Notes" value={visit.notes} />
      </dl>
      {items.length > 0 && (
        <section className="space-y-2 border-t border-border p-5 sm:p-7">
          <h2 className="font-bold">Products</h2>
          {items.map((item, index) => (
            <div key={index} className="flex justify-between gap-2 rounded-xl border border-border p-3 text-sm">
              <div className="min-w-0 break-words">
                <p className="font-semibold">{item.products?.name ?? 'Product'}</p>
                <p className="text-muted">{item.kind} · Qty {item.quantity}{item.below_min_rate && ' · Below minimum'}</p>
              </div>
              {item.rate !== null && <p className="font-semibold">{rupees(Number(item.rate) * Number(item.quantity))}</p>}
            </div>
          ))}
          <p className="pt-2 text-right text-sm font-semibold">Order total {rupees(orderTotal)}</p>
        </section>
      )}
      {photos.length > 0 && (
        <section className="border-t border-border p-5 sm:p-7">
          <h2 className="mb-3 font-bold">Visit photos</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {photos.map((photo) => <VisitPhoto key={photo.id} viewerId={viewerId} path={photo.storage_path}
              label={photo.kind.replaceAll('_', ' ')} bucket="visit-photos" />)}
          </div>
        </section>
      )}
    </article>
  )
}
