import { Navigate } from 'react-router'
import { roles } from '../auth/roles'
import { SignOutButton } from '../auth/SignOutButton'
import { useAuth } from '../auth/useAuth'
import { Layout } from './Layout'

export function AccountHome() {
  const { state } = useAuth()
  if (state.status !== 'active') return <Navigate to="/login" replace />

  return (
    <Layout>
      <h1 className="break-words text-3xl font-semibold tracking-tight">Hello, {state.profile.fullName}</h1>
      <p className="mt-2 text-muted">{roles[state.profile.role].label}</p>
      <div className="mt-6">
        <SignOutButton />
      </div>
    </Layout>
  )
}
