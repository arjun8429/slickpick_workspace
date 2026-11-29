import { queryOptions } from '@tanstack/react-query'
import { supabase } from './supabaseClient'

export const billsPageSize = 20
export const billingSetupMessage = 'Apply the Billing Register migration in Supabase to enable this page.'

export function billingHistoryQuery(userId: string, search: string, salesperson: string, date: string, page: number) {
  return queryOptions({
    queryKey: ['billing-history', userId, search, salesperson, date, page],
    queryFn: async ({ signal }) => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const { data, error } = await supabase.rpc('billing_history', {
        p_search: search, p_salesperson_id: salesperson || null, p_bill_date: date || null,
        p_offset: page * billsPageSize, p_limit: billsPageSize + 1,
      }).abortSignal(signal)
      if (error) throw error
      return data
    },
    retry: false,
  })
}

export function billingSalespeopleQuery(userId: string, enabled: boolean) {
  return queryOptions({
    queryKey: ['billing-salespeople', userId],
    enabled,
    queryFn: async ({ signal }) => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const { data, error } = await supabase.rpc('billing_salespeople').abortSignal(signal)
      if (error) throw error
      return data
    },
    retry: false,
  })
}
