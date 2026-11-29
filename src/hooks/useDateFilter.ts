import { useEffect, useState } from 'react'
import { todayIST } from '../lib/dateTime'

export const datePeriods = ['all', 'today', 'yesterday', 'custom'] as const
export type DateSelection = { period: (typeof datePeriods)[number]; date: string }
export const allDates: DateSelection = { period: 'all', date: '' }

export function useDateFilter({ period, date }: DateSelection) {
  const [today, setToday] = useState(() => todayIST())

  useEffect(() => {
    const refresh = () => setToday(todayIST())
    const timer = window.setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])

  if (period === 'today') return today
  if (period === 'yesterday') return todayIST(new Date(Date.parse(today) - 86_400_000))
  return period === 'custom' && date <= today ? date : ''
}
