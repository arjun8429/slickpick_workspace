import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { supabase } from './supabaseClient'
import type { AppSupabaseClient, SalesVisitSummary } from './supabaseClient'

export const visitPhotoBucket = 'sales-visit-photos'

const outcomeLabels: Record<string, string> = {
  order_taken: 'Order taken',
  interested: 'Interested',
  not_interested: 'Not interested',
  callback: 'Callback',
}

export function formatVisitOutcome(outcome: string) {
  return outcomeLabels[outcome] ?? outcome.replaceAll('_', ' ')
}

export function isVisitSchemaMissing(error: { code: string }) {
  return error.code === 'PGRST205' || error.code === '42P01'
}

export function visitLogQuery(userId: string | null, id: string | undefined) {
  return queryOptions({
    queryKey: ['visit-log', userId, id] as const,
    enabled: Boolean(userId && id),
    queryFn: async ({ signal }) => {
      if (!supabase || !userId || !id) throw new Error('Visit not found')
      const { data, error } = await supabase.from('sales_visit_logs').select('*')
        .eq('id', id).eq('user_id', userId).abortSignal(signal).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function visitPhotoQuery(userId: string | null, photoPath: string | null | undefined, bucket = visitPhotoBucket) {
  return queryOptions({
    queryKey: ['visit-log-photo', userId, photoPath, bucket] as const,
    enabled: Boolean(userId && photoPath),
    queryFn: async () => {
      if (!supabase || !photoPath) throw new Error('Photo not found')
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(photoPath, 300)
      if (error) throw error
      return data.signedUrl
    },
  })
}

export function visitOutletsQuery(userId: string, shopName = '') {
  return queryOptions({
    queryKey: ['visit-outlets', userId, shopName] as const,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      if (!supabase) throw new Error('Could not connect to load shops.')
      let query = supabase.from('sales_visit_outlets').select('*').eq('user_id', userId)
      if (shopName) query = query.ilike('shop_name', shopNamePattern(shopName))
      const { data, error } = await query.order('shop_name').limit(shopName ? 8 : 500).abortSignal(signal)
      if (error && isVisitSchemaMissing(error)) return []
      if (error) throw error
      return data
    },
  })
}

export function visitPlacesQuery(userId: string) {
  return queryOptions({
    queryKey: ['visit-outlets', userId, 'places'] as const,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) => {
      if (!supabase) throw new Error('Could not load saved places.')
      const { data, error } = await supabase.from('sales_visit_outlets')
        .select('town_city,district,market_locality').eq('user_id', userId)
        .not('town_city', 'is', null).order('town_city').limit(1000).abortSignal(signal)
      if (error && isVisitSchemaMissing(error)) return []
      if (error) throw error
      return data
    },
  })
}

export async function removeUnusedVisitPhoto(client: AppSupabaseClient, path: string | null) {
  if (!path) return true
  try {
    const { data, error } = await client.storage.from(visitPhotoBucket).remove([path])
    return !error && Boolean(data?.length)
  } catch {
    return false
  }
}

export function refreshVisitLists(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['visits-list'] }),
    queryClient.invalidateQueries({ queryKey: ['admin-visits'] }),
    queryClient.invalidateQueries({ queryKey: ['admin-visit-detail'] }),
    queryClient.invalidateQueries({ queryKey: ['visit-note-flags'] }),
    queryClient.invalidateQueries({ queryKey: ['visits-today'] }),
    queryClient.invalidateQueries({ queryKey: ['admin-overview'] }),
    queryClient.invalidateQueries({ queryKey: ['visit-outlets'] }),
  ])
}

export async function countVisitsOn(client: AppSupabaseClient, date: string, userId?: string) {
  let history = client.from('sales_visit_history').select('id', { count: 'exact', head: true }).eq('visit_date', date)
  if (userId) history = history.eq('user_id', userId)
  const result = await history
  if (!result.error) return result.count ?? 0
  if (result.status !== 404 && !isVisitSchemaMissing(result.error)) throw result.error

  let legacy = client.from('visits').select('id', { count: 'exact', head: true }).eq('visit_date', date)
  if (userId) legacy = legacy.eq('user_id', userId)
  const { count, error } = await legacy
  if (error) throw error
  return count ?? 0
}

export async function loadVisitHistory(
  client: AppSupabaseClient, userId: string, from: number, to: number, search: string, signal: AbortSignal, visitDate = '',
): Promise<SalesVisitSummary[]> {
  const pattern = shopNamePattern(search)
  let historyQuery = client.from('sales_visit_history').select('*').eq('user_id', userId)
  if (visitDate) historyQuery = historyQuery.eq('visit_date', visitDate)
  if (search) historyQuery = historyQuery.ilike('shop_name', pattern)
  const history = await historyQuery.order('visited_at', { ascending: false }).order('id', { ascending: false })
    .range(from, to).abortSignal(signal)
  if (!history.error) return history.data
  if (!isVisitSchemaMissing(history.error)) throw history.error

  // Keep existing reports readable while the new schema is being rolled out.
  let legacyQuery = client.from('visits')
    .select('id,user_id,visited_at,visit_date,shop_id,outcome,next_followup_date').eq('user_id', userId)
  if (visitDate) legacyQuery = legacyQuery.eq('visit_date', visitDate)
  if (search) {
    const matches = await client.from('shops').select('id').ilike('name', pattern).abortSignal(signal)
    if (matches.error) throw matches.error
    if (matches.data.length === 0) return []
    legacyQuery = legacyQuery.in('shop_id', matches.data.map((shop) => shop.id))
  }
  const { data: visits, error } = await legacyQuery
    .order('visited_at', { ascending: false }).order('id', { ascending: false }).range(from, to).abortSignal(signal)
  if (error) throw error
  if (visits.length === 0) return []

  const shopIds = [...new Set(visits.map((visit) => visit.shop_id))]
  const [shops, items] = await Promise.all([
    client.from('shops').select('id,name,area').in('id', shopIds).abortSignal(signal),
    client.from('visit_items').select('visit_id').in('visit_id', visits.map((visit) => visit.id)).eq('below_min_rate', true).abortSignal(signal),
  ])
  if (shops.error) throw shops.error
  if (items.error) throw items.error

  const byShop = new Map(shops.data.map((shop) => [shop.id, shop]))
  const belowMinimum = new Set(items.data.map((item) => item.visit_id))
  return visits.map((visit) => ({
    id: visit.id,
    user_id: visit.user_id,
    visited_at: visit.visited_at,
    visit_date: visit.visit_date,
    source: 'legacy',
    shop_name: byShop.get(visit.shop_id)?.name ?? null,
    shop_address: byShop.get(visit.shop_id)?.area ?? null,
    outcome: visit.outcome,
    follow_up_date: visit.next_followup_date,
    below_min_rate: belowMinimum.has(visit.id),
  }))
}

function shopNamePattern(name: string) {
  return `%${name.replace(/[\\%_]/g, '\\$&')}%`
}
