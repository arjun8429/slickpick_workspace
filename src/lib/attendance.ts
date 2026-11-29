import { queryOptions } from '@tanstack/react-query'
import { supabase } from './supabaseClient'

export function attendanceQuery(userId: string | null) {
  return queryOptions({
    queryKey: ['attendance', userId] as const,
    enabled: userId !== null,
    queryFn: async ({ signal }) => {
      if (!supabase || !userId) throw new Error('No active attendance session.')
      const { data, error } = await supabase.from('attendance')
        .select('id,work_date,start_time,end_time')
        .eq('user_id', userId)
        .order('work_date', { ascending: false })
        .order('start_time', { ascending: false })
        .limit(1)
        .abortSignal(signal)
        .maybeSingle()
      if (error) throw error
      return data
    },
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  })
}

export function attendanceLocationsQuery(userId: string | null, attendanceId: string | null) {
  return queryOptions({
    queryKey: ['attendance', userId, 'locations', attendanceId] as const,
    enabled: Boolean(userId && attendanceId),
    queryFn: async ({ signal }) => {
      if (!supabase || !userId || !attendanceId) throw new Error('No attendance record selected.')
      const { data, error } = await supabase.from('attendance')
        .select('start_lat,start_lng,end_lat,end_lng')
        .eq('user_id', userId)
        .eq('id', attendanceId)
        .abortSignal(signal)
        .maybeSingle()
      if (error) throw error
      return data
    },
    retry: false,
  })
}
