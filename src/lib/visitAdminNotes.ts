import { queryOptions } from '@tanstack/react-query'
import { isVisitSchemaMissing } from './salesVisits'
import { supabase, type SalesVisitSummary } from './supabaseClient'

export type VisitReference = Pick<SalesVisitSummary, 'id' | 'source' | 'user_id'>

export const visitNoteKinds = {
  ticket: { action: 'Raise ticket', label: 'Ticket', icon: 'ticket' },
  follow_up: { action: 'Request follow-up', label: 'Follow-up request', icon: 'followUp' },
} as const

export const visitNotesSetupMessage = 'Apply the visit feedback migration in Supabase to enable this feature.'

export function isVisitNotesSetupMissing(error: unknown) {
  if (typeof error !== 'object' || !error || !('code' in error)) return false
  const { code } = error
  return typeof code === 'string' && (code === 'PGRST202' || code === '42883' || isVisitSchemaMissing({ code }))
}

export function visitAdminNotesQuery(viewerId: string, visit: VisitReference) {
  return queryOptions({
    queryKey: ['visit-admin-notes', viewerId, visit.source, visit.user_id, visit.id],
    queryFn: async ({ signal }) => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const { data, error } = await supabase.from('visit_admin_notes').select('*')
        .eq('visit_source', visit.source).eq('visit_user_id', visit.user_id).eq('visit_id', visit.id)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).abortSignal(signal)
      if (error) throw error
      return data
    },
    retry: false,
    refetchInterval: 15_000,
  })
}

export function visitNoteFlagsQuery(viewerId: string | null, visitIds: string[]) {
  return queryOptions({
    queryKey: ['visit-note-flags', viewerId, visitIds],
    enabled: Boolean(viewerId && visitIds.length),
    queryFn: async ({ signal }) => {
      if (!supabase || !viewerId) throw new Error('Supabase is not configured.')
      const { data, error } = await supabase.from('visit_admin_note_flags').select('*')
        .eq('visit_user_id', viewerId).in('visit_id', visitIds).abortSignal(signal)
      if (error && isVisitNotesSetupMissing(error)) return []
      if (error) throw error
      return data
    },
    retry: false,
    refetchInterval: 15_000,
  })
}
