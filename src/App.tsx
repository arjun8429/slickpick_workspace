import { lazy } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { LoginPage } from './auth/LoginPage'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { RoleRoute } from './auth/RoleRoute'
import { roles } from './auth/roles'
import { useAuth } from './auth/useAuth'
import { ErrorState } from './components/ErrorState'
import { AppShell } from './components/AppShell'
import { supabase } from './lib/supabaseClient'
import AdminHome from './pages/admin/Home'
import SalesHome from './pages/sales/Home'
import { SalesAttendancePage } from './pages/sales/SalesAttendancePage'
import { ProfilePage } from './pages/ProfilePage'

const AdminVisitsPage = lazy(() => import('./pages/admin/AdminVisitsPage').then((module) => ({ default: module.AdminVisitsPage })))
const AdminVisitDetailPage = lazy(() => import('./pages/admin/AdminVisitDetailPage').then((module) => ({ default: module.AdminVisitDetailPage })))
const VisitsPage = lazy(() => import('./pages/sales/VisitsPage').then((module) => ({ default: module.VisitsPage })))
const VisitDetailPage = lazy(() => import('./pages/sales/VisitDetailPage').then((module) => ({ default: module.VisitDetailPage })))
const VisitLogDetailPage = lazy(() => import('./pages/sales/VisitLogDetailPage').then((module) => ({ default: module.VisitLogDetailPage })))
const VisitEditPage = lazy(() => import('./pages/sales/VisitNewPage').then((module) => ({ default: module.VisitEditPage })))
const VisitNewPage = lazy(() => import('./pages/sales/VisitNewPage').then((module) => ({ default: module.VisitNewPage })))
const NewQuotePage = lazy(() => import('./pages/quotes/NewQuotePage').then((module) => ({ default: module.NewQuotePage })))
const QuoteDetailPage = lazy(() => import('./pages/quotes/QuoteHistoryPage').then((module) => ({ default: module.QuoteDetailPage })))
const QuoteHistoryPage = lazy(() => import('./pages/quotes/QuoteHistoryPage').then((module) => ({ default: module.QuoteHistoryPage })))
const QuoteGstPage = lazy(() => import('./pages/quotes/QuoteGstPage').then((module) => ({ default: module.QuoteGstPage })))
const BillingPage = lazy(() => import('./pages/billing/BillingPage').then((module) => ({ default: module.BillingPage })))
const BillDetailPage = lazy(() => import('./pages/billing/BillDetailPage').then((module) => ({ default: module.BillDetailPage })))
const LegacyBillRedirect = lazy(() => import('./pages/billing/BillDetailPage').then((module) => ({ default: module.LegacyBillRedirect })))

function HomeRedirect() {
  const { state } = useAuth()
  return <Navigate to={state.status === 'active' ? roles[state.profile.role].home : '/login'} replace />
}

function NotFoundPage() {
  return (
    <ErrorState title="Page not found" message="The page you requested could not be found.">
      <Link className="inline-flex min-h-12 items-center font-semibold text-brand underline" to="/">
        Go home
      </Link>
    </ErrorState>
  )
}

export default function App() {
  if (!supabase) {
    return (
      <ErrorState
        title="Missing Supabase configuration"
        message="Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then restart the dev server or rebuild the app."
      />
    )
  }

  return (
    <AuthProvider client={supabase}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route index element={<HomeRedirect />} />
            <Route element={<RoleRoute role="admin" />}>
              <Route element={<AppShell />}>
                <Route path="/admin" element={<AdminHome />} />
                <Route path="/admin/rates" element={<AdminHome initialTab="rate" />} />
                <Route path="/admin/stock" element={<AdminHome initialTab="stock" />} />
                <Route path="/admin/visits" element={<AdminVisitsPage />} />
                <Route path="/admin/visits/:source/:userId/:id" element={<AdminVisitDetailPage />} />
                <Route path="/admin/quotes" element={<QuoteHistoryPage />} />
                <Route path="/admin/quotes/gst" element={<QuoteGstPage />} />
                <Route path="/admin/quotes/:id" element={<QuoteDetailPage />} />
                <Route path="/admin/quotes/:id/bill" element={<LegacyBillRedirect />} />
                <Route path="/admin/billing" element={<BillingPage />} />
                <Route path="/admin/billing/:id" element={<BillDetailPage />} />
                <Route path="/admin/profile" element={<ProfilePage />} />
              </Route>
            </Route>
            <Route element={<RoleRoute role="sales_executive" />}>
              <Route element={<AppShell />}>
                <Route path="/sales" element={<SalesHome />} />
                <Route path="/sales/attendance" element={<SalesAttendancePage />} />
                <Route path="/sales/rates" element={<SalesHome initialTab="rate" />} />
                <Route path="/sales/stock" element={<SalesHome initialTab="stock" />} />
                <Route path="/sales/visits" element={<VisitsPage />} />
                <Route path="/sales/visits/log/:id" element={<VisitLogDetailPage />} />
                <Route path="/sales/visits/log/:id/edit" element={<VisitEditPage />} />
                <Route path="/sales/visits/:id" element={<VisitDetailPage />} />
                <Route path="/sales/visit/new" element={<VisitNewPage />} />
                <Route path="/sales/quotes" element={<QuoteHistoryPage />} />
                <Route path="/sales/quotes/new" element={<NewQuotePage />} />
                <Route path="/sales/quotes/:id" element={<QuoteDetailPage />} />
                <Route path="/sales/quotes/:id/bill" element={<LegacyBillRedirect />} />
                <Route path="/sales/billing" element={<BillingPage />} />
                <Route path="/sales/billing/:id" element={<BillDetailPage />} />
                <Route path="/sales/profile" element={<ProfilePage />} />
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
