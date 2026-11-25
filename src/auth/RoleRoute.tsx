import { Navigate, Outlet } from 'react-router'
import { roles } from './roles'
import type { Role } from './roles'
import { useAuth } from './useAuth'

export function RoleRoute({ role }: { role: Role }) {
  const { state } = useAuth()
  if (state.status !== 'active') return <Navigate to="/login" replace />
  if (state.profile.role !== role) return <Navigate to={roles[state.profile.role].home} replace />
  return <Outlet />
}
