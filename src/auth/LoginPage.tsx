import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate } from 'react-router'
import { Button } from '../components/Button'
import { Layout } from '../components/Layout'
import { AuthStatus } from './AuthStatus'
import { inactiveAccountMessage } from './authContext'
import { roles } from './roles'
import { useAuth } from './useAuth'

const inputClass = 'mt-1.5 min-h-12 w-full rounded-lg border border-border px-3 text-base'

function LoginForm({ accountRejected }: { accountRejected: boolean }) {
  const { signIn } = useAuth()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const fields = new FormData(event.currentTarget)
    const email = String(fields.get('email') ?? '').trim()
    const password = String(fields.get('password') ?? '')
    setPending(true)
    setError(null)
    const message = await signIn(email, password)
    if (message) {
      setError(message)
      setPending(false)
    }
  }

  const message = error ?? (accountRejected ? inactiveAccountMessage : null)
  return (
    <Layout>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Welcome back</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Sign in to continue</h1>
      <p className="mt-2 text-sm text-muted">Access your Slick Pick sales workspace.</p>
      <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
        <label className="block font-medium">
          Email
          <input
            className={inputClass}
            type="email"
            name="email"
            autoComplete="username"
            autoCapitalize="none"
            required
          />
        </label>
        <label className="block font-medium">
          Password
          <input
            className={inputClass}
            type="password"
            name="password"
            autoComplete="current-password"
            required
          />
        </label>
        {message && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>}
        <Button className="w-full" type="submit" disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </Layout>
  )
}

export function LoginPage() {
  const { state } = useAuth()
  if (state.status === 'active') return <Navigate to={roles[state.profile.role].home} replace />
  if (state.status === 'signedOut') return <LoginForm accountRejected={state.accountRejected} />
  return <AuthStatus state={state} />
}
