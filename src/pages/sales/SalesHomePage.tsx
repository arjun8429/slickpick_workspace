import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { AppIcon } from '../../components/AppShell'
import { useAuth } from '../../auth/useAuth'
import { formatISTDate, formatISTTime, todayIST } from '../../lib/dateTime'
import { supabase } from '../../lib/supabaseClient'
import { countVisitsOn } from '../../lib/salesVisits'
import { attendanceQuery } from '../../lib/attendance'

function greeting(date: Date) {
  const hour = Number(new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }).format(date))
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function SalesHomePage() {
  const { state } = useAuth()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  const userId = state.status === 'active' ? state.profile.id : null
  const attendance = useQuery(attendanceQuery(userId))
  const date = todayIST(now)
  const visitsToday = useQuery({
    queryKey: ['visits-today', userId, date],
    enabled: Boolean(userId),
    queryFn: async () => {
      if (!supabase || !userId) throw new Error('Supabase is not configured.')
      return countVisitsOn(supabase, date, userId)
    },
  })

  if (state.status !== 'active') return null
  const row = attendance.data
  const working = Boolean(row && row.work_date === todayIST() && row.end_time === null)
  const ended = Boolean(row && row.work_date === todayIST() && row.end_time !== null)
  const status = attendance.isPending ? 'Checking…' : working ? 'Working' : ended ? 'Day complete' : 'Not started'
  const statusTone = working ? 'bg-emerald-100 text-emerald-800' : ended ? 'bg-violet-100 text-violet-800' : 'bg-amber-100 text-amber-900'

  const quickActions = [
    { label: 'New visit', detail: 'Record a shop visit', to: '/sales/visit/new', icon: 'visits' as const, accent: true },
    { label: 'Generate quote', detail: 'Prepare a customer quotation', to: '/sales/quotes/new', icon: 'quote' as const, accent: false },
    { label: 'Product rates', detail: 'View current pricing', to: '/sales/rates', icon: 'rates' as const },
    { label: 'Available stock', detail: 'Check live quantity', to: '/sales/stock', icon: 'stock' as const },
  ]

  return (
    <main className="px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <section className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(125deg,#430a50_0%,#6c1678_62%,#8f318f_100%)] p-6 text-white shadow-card sm:p-8 lg:p-10">
          <div className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-accent/25 blur-2xl" />
          <div className="pointer-events-none absolute bottom-[-7rem] right-[18%] size-56 rounded-full border-[36px] border-white/5" />
          <div className="relative max-w-2xl">
            <p className="text-sm font-semibold text-white/65">{formatISTDate(now)}</p>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-[-0.04em] sm:text-4xl lg:text-5xl">
              {greeting(now)},<br /><span className="text-accent">{state.profile.fullName}</span>
            </h1>
            <p className="mt-4 max-w-lg text-sm leading-6 text-white/70 sm:text-base">Your sales day at a glance. Mark attendance, check stock and keep every visit moving.</p>
          </div>
        </section>

        <section>
          <div className="mb-3"><p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">Get things done</p><h2 className="mt-1 text-xl font-extrabold tracking-tight">Quick actions</h2></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {quickActions.map((action) => (
              <Link key={action.label} to={action.to} state={{ mobileBackTo: '/sales' }} className={`group rounded-3xl border p-5 shadow-card transition hover:-translate-y-1 ${action.accent ? 'border-brand bg-brand text-white' : 'border-border bg-white text-ink'}`}>
                <span className={`grid size-11 place-items-center rounded-2xl ${action.accent ? 'bg-white/15 text-accent' : 'bg-brand/10 text-brand'}`}><AppIcon name={action.icon} /></span>
                <h3 className="mt-5 font-extrabold">{action.label}</h3>
                <p className={`mt-1 text-sm ${action.accent ? 'text-white/65' : 'text-muted'}`}>{action.detail}</p>
                <span className={`mt-4 inline-block text-lg transition group-hover:translate-x-1 ${action.accent ? 'text-accent' : 'text-brand'}`}>→</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-[1fr_1.3fr]">
          <div className="rounded-3xl bg-accent p-5 text-brand-dark shadow-card sm:p-6">
            <p className="text-xs font-bold uppercase tracking-[0.16em] opacity-65">Your progress</p>
            <div className="mt-5 flex items-end justify-between gap-4">
              <div><p className="text-5xl font-black tracking-[-0.06em]">{visitsToday.data ?? 0}</p><p className="mt-1 text-sm font-bold">Visits recorded today</p></div>
              <span className="grid size-14 place-items-center rounded-2xl bg-brand-dark text-white"><AppIcon name="visits" className="size-7" /></span>
            </div>
          </div>

          <div className="rounded-3xl border border-border bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">Today</p><h2 className="mt-1 text-xl font-extrabold tracking-tight">Attendance</h2></div>
              <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${statusTone}`}>{status}</span>
            </div>
            {row && row.work_date === todayIST() ? (
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-canvas p-4"><p className="text-xs font-semibold text-muted">Start time</p><p className="mt-1 text-lg font-extrabold">{formatISTTime(row.start_time)}</p></div>
                <div className="rounded-2xl bg-canvas p-4"><p className="text-xs font-semibold text-muted">End time</p><p className="mt-1 text-lg font-extrabold">{row.end_time ? formatISTTime(row.end_time) : '—'}</p></div>
              </div>
            ) : <p className="mt-5 text-sm text-muted">You have not recorded your start time yet.</p>}
            <Link to="/sales/attendance" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white transition hover:bg-brand-hover"><AppIcon name="attendance" />{working ? 'Manage attendance' : 'Mark attendance'}</Link>
          </div>

        </section>
      </div>
    </main>
  )
}
