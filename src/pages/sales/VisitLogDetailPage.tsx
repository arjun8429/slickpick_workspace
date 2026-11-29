import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { AppIcon } from '../../components/AppShell'
import { Button } from '../../components/Button'
import { VisitAdminFeedback } from '../../components/VisitAdminFeedback'
import { attendancePlacesQuery, nearbyAttendancePlace } from '../../lib/attendancePlaces'
import { formatISTDate, formatISTTime } from '../../lib/dateTime'
import { visitLogQuery, visitPhotoBucket, visitPhotoQuery } from '../../lib/salesVisits'
import type { SalesVisitLogRow } from '../../lib/supabaseClient'

export function VisitLogDetailPage() {
  const { id } = useParams()
  const { state } = useAuth()
  const userId = state.status === 'active' ? state.profile.id : null
  const visit = useQuery(visitLogQuery(userId, id))
  const record = visit.data

  return (
    <main className="px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-3xl">
        <Link to="/sales/visits" className="mb-3 hidden min-h-11 items-center text-sm font-bold text-brand lg:inline-flex">← Back to visits</Link>
        {visit.isPending && <p role="status" className="text-sm text-muted">Loading visit…</p>}
        {visit.isError && <div role="alert"><p className="mb-3">Could not load this visit.</p><Button onClick={() => void visit.refetch()}>Try again</Button></div>}
        {visit.isSuccess && !visit.data && <p role="alert">Visit not found.</p>}
        {record && userId && (
          <>
            <VisitLogDetails record={record} viewerId={userId} actions={
              <Link to={`/sales/visits/log/${record.id}/edit`} className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-white text-brand hover:bg-brand/10" aria-label="Edit visit" title="Edit visit">
                <AppIcon name="edit" />
              </Link>
            } />
            <VisitAdminFeedback viewerId={userId} visit={{ id: record.id, user_id: record.user_id, source: 'log' }} />
          </>
        )}
      </div>
    </main>
  )
}

export function VisitLogDetails({ record, viewerId, salesperson, actions }: {
  record: SalesVisitLogRow; viewerId: string; salesperson?: string; actions?: ReactNode
}) {
  return (
    <article className="overflow-hidden rounded-3xl border border-border bg-white shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-brand/5 p-5 sm:p-7">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-muted">{formatISTDate(record.visited_at)} · {formatISTTime(record.visited_at)} IST</p>
          <h1 className="mt-2 break-words text-3xl font-extrabold tracking-tight">{record.shop_name}</h1>
          {salesperson && <p className="mt-1 break-words text-sm text-muted">Recorded by {salesperson}</p>}
        </div>
        {actions}
      </header>
      <dl className="divide-y divide-border px-5 sm:px-7">
        {record.visit_type ? (
          <>
            <Detail label="Visit type" value={record.visit_type} />
            <Detail label="Owner/contact person" value={record.owner_contact} />
            <Detail label="Mobile number" value={record.mobile} />
            <Detail label="Shop category" value={record.shop_category} />
            <Detail label="Market/Locality" value={record.market_locality} />
            <Detail label="Town/City" value={record.town_city} />
            <Detail label="District" value={record.district} />
            {record.gps_lat == null || record.gps_lng == null
              ? <Detail label="Shop location" value="Location unavailable" />
              : <ShopLocationDetail latitude={record.gps_lat} longitude={record.gps_lng} />}
            <Detail label="Reason for no location" value={record.no_location_reason} />
            <Detail label="Currently selling makhana?" value={record.selling_makhana} />
            <Detail label="Estimated monthly makhana sales" value={record.monthly_makhana_sales} />
            <Detail label="Interested packet sizes" value={record.interested_packet_sizes?.join(', ')} />
            <Detail label="Loose raw order" value={record.loose_order_kg == null ? null : `${record.loose_order_kg} kg`} />
            <Detail label="Visit outcome" value={record.visit_outcome} />
            <Detail label="Reason for no order" value={record.no_order_reason} />
          </>
        ) : <Detail label="Shop address" value={record.shop_address} />}
        <Detail label="Requirement" value={record.requirement} />
        <Detail label="Quote shared" value={record.quote_shared} />
        {record.follow_up_date && <Detail label="Next follow-up date" value={formatISTDate(record.follow_up_date)} />}
        <Detail label="Remarks/Feedback" value={record.remarks} />
      </dl>
      {record.photo_path && (
        <section className="border-t border-border p-5 sm:p-7">
          <h2 className="mb-3 text-sm font-bold">Shop photo</h2>
          <VisitPhoto viewerId={viewerId} path={record.photo_path} label="Photo attached to this visit" />
        </section>
      )}
    </article>
  )
}

export function VisitPhoto({ viewerId, path, label, bucket = visitPhotoBucket }: {
  viewerId: string; path: string; label: string; bucket?: string
}) {
  const photo = useQuery(visitPhotoQuery(viewerId, path, bucket))
  if (photo.isPending) return <p role="status" className="text-sm text-muted">Loading photo…</p>
  if (photo.isError) return (
    <div role="alert">
      <p className="mb-2 text-sm text-muted">Could not load the photo.</p>
      <Button onClick={() => void photo.refetch()}>Try again</Button>
    </div>
  )
  return <img src={photo.data} alt={label} className="max-h-96 max-w-full rounded-xl object-contain" />
}

export function ShopLocationDetail({ latitude, longitude }: { latitude: number; longitude: number }) {
  const places = useQuery(attendancePlacesQuery(true))
  const name = places.data && nearbyAttendancePlace(places.data, latitude, longitude)
  return <Detail label="Shop location" value={name ?? (places.isPending ? 'Finding location…' : 'Place name unavailable')} />
}

export function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null
  return <div className="py-4"><dt className="text-sm font-bold">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-muted">{value}</dd></div>
}
