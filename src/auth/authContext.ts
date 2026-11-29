import { createContext } from 'react'
import type { Role } from './roles'

export const inactiveAccountMessage = 'Your account is not active. Please contact the owner.'

export type Profile = {
  id: string
  fullName: string
  role: Role
}

export type AuthState =
  | { status: 'loading'; message: string }
  | { status: 'signedOut'; accountRejected: boolean }
  | { status: 'profileError'; retry: () => void }
  | { status: 'rejectionError'; retry: () => void }
  | { status: 'active'; profile: Profile }

export const AuthContext = createContext<{
  state: AuthState
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<boolean>
} | null>(null)
