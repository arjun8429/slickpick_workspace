import { queryOptions } from '@tanstack/react-query'
import { supabase } from './supabaseClient'
import type { Role } from '../auth/roles'

export function quoteCatalogueQuery(userId: string) {
  return queryOptions({
    queryKey: ['quote-catalogue', userId],
    queryFn: async ({ signal }) => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const [products, settings] = await Promise.all([
        supabase.from('products').select('id,name,sku,unit,pack_size_g,retailer_rate,distributor_rate,min_rate')
          .eq('is_active', true).order('sort_order').order('name').abortSignal(signal),
        supabase.from('quote_product_gst').select('product_id,gst_rate').abortSignal(signal),
      ])
      if (products.error) throw products.error
      if (settings.error) throw settings.error
      const gst = new Map(settings.data.map((row) => [row.product_id, Number(row.gst_rate)]))
      return products.data.map((product) => ({ ...product, gst_rate: gst.get(product.id) ?? null }))
    },
    retry: false,
  })
}

export const quotePageSize = 20

export function quoteHistoryQuery(userId: string, role: Role, search: string, page: number) {
  return queryOptions({
    queryKey: ['quotes', userId, role, search, page],
    queryFn: async ({ signal }) => {
      if (!supabase) throw new Error('Supabase is not configured.')
      let query = supabase.from('sales_quotes')
        .select('id,quote_number,salesperson,created_at,valid_until,customer_name,customer_type,total')
      if (role === 'sales_executive') query = query.eq('created_by', userId)
      const number = /^(?:SP-Q-)?(\d{1,15})$/i.exec(search)?.[1]
      if (number) query = query.eq('quote_number', Number(number))
      else if (search) query = query.ilike('search_name', `%${search.replace(/[\\%_]/g, '\\$&')}%`)
      const from = page * quotePageSize
      const { data, error } = await query.order('quote_number', { ascending: false })
        .range(from, from + quotePageSize).abortSignal(signal)
      if (error) throw error
      return data
    },
    retry: false,
  })
}

export function quoteDetailQuery(userId: string, role: Role, id?: string) {
  return queryOptions({
    queryKey: ['quote', userId, role, id],
    enabled: Boolean(id),
    queryFn: async ({ signal }) => {
      if (!supabase || !id) throw new Error('No quotation selected.')
      let query = supabase.from('sales_quotes').select('*').eq('id', id)
      if (role === 'sales_executive') query = query.eq('created_by', userId)
      const { data, error } = await query.abortSignal(signal).maybeSingle()
      if (error) throw error
      return data
    },
    retry: false,
  })
}

export function quoteOrderQuery(userId: string, id?: string) {
  return queryOptions({
    queryKey: ['quote-order', userId, id],
    enabled: Boolean(id),
    queryFn: async ({ signal }) => {
      if (!supabase || !id) throw new Error('No quotation selected.')
      const { data, error } = await supabase.from('sales_orders').select('quote_id,order_number,created_at')
        .eq('quote_id', id).abortSignal(signal).maybeSingle()
      if (error) throw error
      return data
    },
    retry: false,
  })
}

export function isQuoteSetupMissing(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error
    && ['PGRST205', '42P01', 'PGRST202', '42883'].some((code) => code === error.code)
}

export const quoteSetupMessage = 'Apply the sales quotes migration in Supabase to enable quotations.'
export const orderSetupMessage = 'Apply the Visits date filter and order bills migration in Supabase to enable bills.'
