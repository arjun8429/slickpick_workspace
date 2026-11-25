import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { LoginPage } from './auth/LoginPage'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { RoleRoute } from './auth/RoleRoute'
import { roles } from './auth/roles'
import { useAuth } from './auth/useAuth'
import { ErrorState } from './components/ErrorState'
import { supabase } from './lib/supabaseClient'
import AdminHome from './pages/admin/Home'
import SalesHome from './pages/sales/Home'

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
        message="Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then restart the dev server or rebuild the app."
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
              <Route path="/admin" element={<AdminHome />} />
            </Route>
            <Route element={<RoleRoute role="sales_executive" />}>
              <Route path="/sales" element={<SalesHome />} />
            </Route>
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
