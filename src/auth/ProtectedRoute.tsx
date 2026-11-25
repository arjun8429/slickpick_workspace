import { Navigate, Outlet } from 'react-router'
import { AuthStatus } from './AuthStatus'
import { useAuth } from './useAuth'

export function ProtectedRoute() {
  const { state } = useAuth()
  if (state.status === 'active') return <Outlet />
  if (state.status === 'signedOut') return <Navigate to="/login" replace />
  return <AuthStatus state={state} />
}
