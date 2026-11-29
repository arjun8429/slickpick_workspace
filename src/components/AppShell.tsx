import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { SignOutButton } from '../auth/SignOutButton'
import { useAuth } from '../auth/useAuth'

type IconName = 'home' | 'rates' | 'stock' | 'visits' | 'profile' | 'attendance' | 'menu' | 'close' | 'search' | 'edit' | 'delete' | 'location' | 'quote' | 'ticket' | 'followUp' | 'share' | 'download' | 'bill' | 'back'

const salesNavigation = [
  { label: 'Home', to: '/sales', icon: 'home' as const, end: true },
  { label: 'Rates', to: '/sales/rates', icon: 'rates' as const },
  { label: 'Stock', to: '/sales/stock', icon: 'stock' as const },
  { label: 'Visits', to: '/sales/visits', icon: 'visits' as const },
  { label: 'My quotes', to: '/sales/quotes', icon: 'quote' as const },
  { label: 'Billing', to: '/sales/billing', icon: 'bill' as const },
  { label: 'Profile', to: '/sales/profile', icon: 'profile' as const },
]

const adminNavigation = [
  { label: 'Home', to: '/admin', icon: 'home' as const, end: true },
  { label: 'Rates', to: '/admin/rates', icon: 'rates' as const },
  { label: 'Stock', to: '/admin/stock', icon: 'stock' as const },
  { label: 'Visits', to: '/admin/visits', icon: 'visits' as const },
  { label: 'Quote register', to: '/admin/quotes', icon: 'quote' as const },
  { label: 'Billing', to: '/admin/billing', icon: 'bill' as const },
  { label: 'Profile', to: '/admin/profile', icon: 'profile' as const },
]

function Brand({ compact = false, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  return (
    <Link to="/" onClick={onNavigate} className="flex min-w-0 items-center gap-3" aria-label="Slick Pick home">
      <span className={`${compact ? 'size-10' : 'size-12'} shrink-0 overflow-hidden rounded-2xl bg-brand shadow-sm ring-1 ring-white/10`}>
        <img src="/slick-pick-logo.jpeg" alt="" className="h-full w-full object-cover" />
      </span>
      <span className="min-w-0">
        <span className={`block truncate font-extrabold tracking-[-0.04em] ${compact ? 'text-lg text-ink' : 'text-xl text-white'}`}>Slick Pick</span>
        {!compact && <span className="block text-xs font-medium text-white/60">Sales workspace</span>}
      </span>
    </Link>
  )
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const { state } = useAuth()
  if (state.status !== 'active') return null
  const items = state.profile.role === 'admin' ? adminNavigation : salesNavigation

  return (
    <nav className="space-y-1.5" aria-label="Main navigation">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) => `group flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition ${isActive ? 'bg-white text-brand shadow-sm' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
        >
          <AppIcon name={item.icon} className="size-5" />
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}

function AttendanceLink({ compact = false, iconOnly = false, onNavigate }: { compact?: boolean; iconOnly?: boolean; onNavigate?: () => void }) {
  const location = useLocation()
  return (
    <Link
      to="/sales/attendance"
      state={{ mobileBackTo: `${location.pathname}${location.search}${location.hash}` }}
      onClick={onNavigate}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl bg-accent font-bold text-brand-dark shadow-sm transition hover:-translate-y-0.5 hover:bg-accent-soft ${compact ? 'px-2 min-[350px]:px-3' : 'px-4'}`}
      aria-label="Mark my attendance"
    >
      <AppIcon name="attendance" className="size-5" />
      {compact ? !iconOnly && <span className="hidden text-xs min-[350px]:inline">Attendance</span> : <span>Mark my attendance</span>}
    </Link>
  )
}

function pageTitle(pathname: string) {
  if (pathname.endsWith('/quotes/new')) return 'Generate quote'
  if (pathname.endsWith('/quotes/gst')) return 'Product GST'
  if (pathname.includes('/billing/')) return 'Bill details'
  if (pathname.endsWith('/billing')) return 'Billing'
  if (pathname.includes('/quotes/')) return 'Quotation'
  if (pathname === '/admin/quotes') return 'Quote register'
  if (pathname === '/sales/quotes') return 'My quotes'
  if (pathname.includes('/attendance')) return 'Attendance'
  if (pathname.includes('/visit/new')) return 'New visit'
  if (pathname.startsWith('/sales/visits/log/') && pathname.endsWith('/edit')) return 'Edit visit'
  if (pathname.includes('/visits/')) return 'Visit details'
  if (pathname.endsWith('/visits')) return 'Visits'
  if (pathname.endsWith('/rates')) return 'Product rates'
  if (pathname.endsWith('/stock')) return 'Stock overview'
  if (pathname.endsWith('/profile')) return 'Your profile'
  return 'Dashboard'
}

function mobileBackPath(pathname: string, home: string, from: unknown) {
  const [, , section, first, second, third] = pathname.split('/')
  switch (section) {
    case 'rates':
    case 'stock':
      return home
    case 'attendance':
      return typeof from === 'string' && from !== pathname && (from === home || from.startsWith(`${home}/`)) ? from : home
    case 'visit':
      return from === home ? home : `${home}/visits`
    case 'visits':
      if (first === 'log' && second && third === 'edit') return `${home}/visits/log/${second}`
      return first ? `${home}/visits` : home
    case 'quotes':
      if (first === 'new' && from === home) return home
      return first ? `${home}/quotes` : home
    case 'billing':
      return first ? `${home}/billing` : home
    default:
      return null
  }
}

export function AppShell({ children }: { children?: ReactNode }) {
  const { state } = useAuth()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const sales = state.status === 'active' && state.profile.role === 'sales_executive'

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [menuOpen])

  if (state.status !== 'active') return children ?? <Outlet />
  const pathname = location.pathname.replace(/\/+$/, '')
  const title = pageTitle(pathname)
  const backTo = mobileBackPath(pathname, sales ? '/sales' : '/admin', location.state?.mobileBackTo)

  return (
    <div className="app-shell min-h-dvh bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 flex-col overflow-y-auto bg-brand-dark p-5 lg:flex">
        <Brand />
        <div className="mt-10 flex-1"><Navigation /></div>
        <div className="border-t border-white/10 pt-4">
          <p className="truncate px-2 text-sm font-semibold text-white">{state.profile.fullName}</p>
          <p className="mb-3 px-2 text-xs text-white/55">{state.profile.role === 'admin' ? 'Administrator' : 'Sales Executive'}</p>
          <SignOutButton className="w-full bg-white/10 text-white hover:bg-white/20" />
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex min-h-18 items-center gap-2 border-b border-border/80 bg-white/90 px-3 backdrop-blur-xl sm:gap-3 sm:px-4 lg:hidden">
        {backTo && (
          <Link to={backTo} replace className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-border bg-white px-2 text-sm font-bold text-brand hover:bg-brand/5">
            <AppIcon name="back" className="size-4" />Back
          </Link>
        )}
        {backTo && <p className="min-w-0 flex-1 truncate text-sm font-extrabold text-ink">{title}</p>}
        <button type="button" onClick={() => setMenuOpen(true)} className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-white text-ink" aria-label="Open menu">
          <AppIcon name="menu" className="size-6" />
        </button>
        {!backTo && <Brand compact />}
        {sales && pathname !== '/sales/attendance' && <div className="ml-auto shrink-0"><AttendanceLink compact iconOnly={Boolean(backTo)} /></div>}
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-black/50" onClick={() => setMenuOpen(false)} aria-label="Close menu" />
          <aside className="relative flex h-full w-[84%] max-w-xs flex-col overflow-y-auto bg-brand-dark p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <Brand onNavigate={() => setMenuOpen(false)} />
              <button type="button" onClick={() => setMenuOpen(false)} className="grid size-10 place-items-center rounded-xl bg-white/10 text-white" aria-label="Close menu">
                <AppIcon name="close" className="size-5" />
              </button>
            </div>
            <div className="mt-9 flex-1"><Navigation onNavigate={() => setMenuOpen(false)} /></div>
            {sales && pathname !== '/sales/attendance' && <AttendanceLink onNavigate={() => setMenuOpen(false)} />}
            <div className="mt-4 border-t border-white/10 pt-4">
              <p className="truncate px-2 text-sm font-semibold text-white">{state.profile.fullName}</p>
              <p className="mb-3 px-2 text-xs text-white/55">{state.profile.role === 'admin' ? 'Administrator' : 'Sales Executive'}</p>
              <SignOutButton className="w-full bg-white/10 text-white hover:bg-white/20" />
            </div>
          </aside>
        </div>
      )}

      <div className="app-shell-content lg:pl-72">
        <header className="sticky top-0 z-20 hidden min-h-20 items-center justify-between border-b border-border/70 bg-white/85 px-8 backdrop-blur-xl lg:flex">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted">Slick Pick workspace</p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight">{title}</h1>
          </div>
          {sales && <AttendanceLink />}
        </header>
        <div className="mx-auto w-full max-w-[1440px]">
          <Suspense fallback={<p className="px-4 py-6 text-sm text-muted sm:px-6" role="status">Loading page…</p>}>
            {children ?? <Outlet />}
          </Suspense>
        </div>
      </div>
    </div>
  )
}

export function AppIcon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  const paths: Record<IconName, ReactNode> = {
    home: <><path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10M9 20v-6h6v6"/></>,
    rates: <><path d="M20 13 13 20l-9-9V4h7l9 9Z"/><path d="M8.5 8.5h.01"/></>,
    stock: <><path d="m4 7 8-4 8 4-8 4-8-4Z"/><path d="m4 12 8 4 8-4M4 17l8 4 8-4"/></>,
    visits: <><path d="M9 18H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v4"/><path d="M8 7h5M8 11h3"/><path d="M16 21s4-3.3 4-7a4 4 0 1 0-8 0c0 3.7 4 7 4 7Z"/><path d="M16 14h.01"/></>,
    quote: <><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10Z"/><path d="M13 3v7h7M8 14h8M8 17h6"/></>,
    share: <><path d="M12 15V3m-4 4 4-4 4 4M7 11H5v9h14v-9h-2"/></>,
    download: <path d="M12 3v12m-4-4 4 4 4-4M5 17v3h14v-3"/>,
    bill: <><path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21Z"/><path d="M8 8h8m-8 4h8m-4 4h4"/></>,
    profile: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
    attendance: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    location: <><path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    menu: <path d="M4 7h16M4 12h16M4 17h16"/>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    back: <path d="m14 5-7 7 7 7M7 12h14"/>,
    search: <><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></>,
    edit: <><path d="m15 5 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z"/></>,
    delete: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/></>,
    ticket: <><path d="M4 6h16a1 1 0 0 1 1 1v3a2 2 0 0 0 0 4v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a2 2 0 0 0 0-4V7a1 1 0 0 1 1-1Z"/><path d="M15 8.5v1m0 2v1m0 2v1"/></>,
    followUp: <><path d="M20 10a7 7 0 1 0-2 7l3 2v-4a7 7 0 0 0 1-3"/><path d="M12 8v4l2 1m4-7h4m-2-2v4"/></>,
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{paths[name]}</svg>
}
