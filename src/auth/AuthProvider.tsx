import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AppSupabaseClient } from '../lib/supabaseClient'
import { AuthContext } from './authContext'
import type { AuthState, Profile } from './authContext'
import { isRole } from './roles'

async function loadProfile(
  client: AppSupabaseClient,
  userId: string,
  signal: AbortSignal,
): Promise<Profile | null> {
  const { data, error } = await client
    .from('profiles')
    .select('full_name, role, is_active')
    .eq('id', userId)
    .abortSignal(signal)
    .maybeSingle()

  if (error) throw error
  if (!data?.is_active) return null
  if (!isRole(data.role)) throw new Error('Unrecognized profile role.')
  return { id: userId, fullName: data.full_name, role: data.role }
}

export function AuthProvider({
  client,
  children,
}: {
  client: AppSupabaseClient
  children: ReactNode
}) {
  const [userId, setUserId] = useState<string | null>()
  const [accountRejected, setAccountRejected] = useState(false)
  const [rejectionError, setRejectionError] = useState(false)
  const rejecting = useRef(false)
  const queryClient = useQueryClient()

  useEffect(() => {
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setAccountRejected(rejecting.current)
        rejecting.current = false
        queryClient.clear()
      }
      setUserId(session?.user.id ?? null)
    })
    return () => subscription.unsubscribe()
  }, [client, queryClient])

  const profile = useQuery({
    queryKey: ['profile', userId],
    queryFn: userId ? ({ signal }) => loadProfile(client, userId, signal) : skipToken,
    gcTime: 0,
    retry: 1,
    networkMode: 'always',
    refetchOnReconnect: true,
    refetchOnWindowFocus: false,
  })

  const signOut = useCallback(async () => {
    try {
      // Local sign-out clears this browser's session before server revocation.
      await client.auth.signOut({ scope: 'local' })
      Object.keys(localStorage).filter((key) => key.startsWith('drishti.visit-draft.')).forEach((key) => localStorage.removeItem(key))
      return true
    } catch {
      return false
    }
  }, [client])

  const rejectAccount = useCallback(() => {
    rejecting.current = true
    void signOut().then((signedOut) => setRejectionError(!signedOut))
  }, [signOut])

  const inactive = Boolean(userId) && profile.isSuccess && profile.data === null
  useEffect(() => {
    if (inactive) rejectAccount()
  }, [inactive, rejectAccount])

  async function signIn(email: string, password: string) {
    setAccountRejected(false)
    setRejectionError(false)
    if (!navigator.onLine) return 'Reconnect to the internet to sign in.'
    try {
      const { error } = await client.auth.signInWithPassword({ email, password })
      if (!error) return null
      if (error.code === 'invalid_credentials') return 'Incorrect email or password.'
    } catch {
      return 'Could not connect to sign in. Check your connection and try again.'
    }
    return 'Could not sign in. Check your connection or contact the owner.'
  }

  let state: AuthState
  if (userId === undefined) {
    state = { status: 'loading', message: 'Checking your session…' }
  } else if (userId === null) {
    state = { status: 'signedOut', accountRejected }
  } else if (profile.data) {
    state = { status: 'active', profile: profile.data }
  } else if (profile.isError) {
    state = { status: 'profileError', retry: () => void profile.refetch() }
  } else if (inactive && rejectionError) {
    state = { status: 'rejectionError', retry: rejectAccount }
  } else {
    state = { status: 'loading', message: inactive ? 'Signing out…' : 'Checking your profile…' }
  }

  return <AuthContext.Provider value={{ state, signIn, signOut }}>{children}</AuthContext.Provider>
}
