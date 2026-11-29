import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { Button } from '../../components/Button'
import { AdminVisitActions, VisitAdminFeedback } from '../../components/VisitAdminFeedback'
import { supabase, type AdminVisitDetail } from '../../lib/supabaseClient'
import { isVisitNotesSetupMissing, visitNotesSetupMessage, type VisitReference } from '../../lib/visitAdminNotes'
import { LegacyVisitDetails } from '../sales/VisitDetailPage'
import { VisitLogDetails } from '../sales/VisitLogDetailPage'

export function AdminVisitDetailPage() {
  const { state } = useAuth()
  const { source, userId, id } = useParams()
  useEffect(() => { window.scrollTo(0, 0) }, [source, userId, id])
  if (state.status !== 'active') return null
  const reference: VisitReference | null = (source === 'log' || source === 'legacy') && userId && id
    ? { id, source, user_id: userId } : null
  return <AdminVisitDetailView viewerId={state.profile.id} reference={reference} />
}

function AdminVisitDetailView({ viewerId, reference }: { viewerId: string; reference: VisitReference | null }) {
  const detail = useQuery({
    queryKey: ['admin-visit-detail', viewerId, reference],
    enabled: Boolean(reference),
    queryFn: async ({ signal }): Promise<AdminVisitDetail | null> => {
      if (!supabase || !reference) throw new Error('No visit selected.')
      const { data, error } = await supabase.rpc('admin_visit_detail', {
        p_source: reference.source, p_visit_id: reference.id, p_visit_user_id: reference.user_id,
      }).abortSignal(signal)
      if (error) throw error
      return data
    },
    retry: false,
  })
  const record = detail.data
  const target = record && {
    id: record.visit.id, user_id: record.visit.user_id, source: record.source,
    shop: record.source === 'log' ? record.visit.shop_name : record.shop?.name ?? 'Shop visit',
  }
  const actions = target && <AdminVisitActions key={`${target.user_id}:${target.id}`} visit={target} />

  return (
    <main className="mx-auto max-w-3xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <Link to="/admin/visits" className="mb-3 hidden min-h-11 items-center text-sm font-bold text-brand lg:inline-flex">← Back to visits</Link>
      {reference && detail.isPending && <p role="status" className="text-sm text-muted">Loading visit…</p>}
      {detail.isError && (
        <div role="alert">
          <p className="mb-3">{isVisitNotesSetupMissing(detail.error) ? visitNotesSetupMessage : 'Could not load this visit.'}</p>
          <Button onClick={() => void detail.refetch()}>Try again</Button>
        </div>
      )}
      {(!reference || (detail.isSuccess && !record)) && <p role="alert">Visit not found.</p>}
      {record && target && (
        <>
          {record.source === 'log' ? (
            <VisitLogDetails record={record.visit} viewerId={viewerId} salesperson={record.salesperson ?? 'Unknown salesperson'}
              actions={actions} />
          ) : (
            <LegacyVisitDetails data={record} viewerId={viewerId} salesperson={record.salesperson ?? 'Unknown salesperson'}
              actions={actions} />
          )}
          <VisitAdminFeedback viewerId={viewerId} visit={target} admin />
        </>
      )}
    </main>
  )
}
