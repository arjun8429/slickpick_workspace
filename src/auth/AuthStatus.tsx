import { ErrorState } from '../components/ErrorState'
import { LoadingState } from '../components/LoadingState'
import { inactiveAccountMessage } from './authContext'
import type { AuthState } from './authContext'
import { SignOutButton } from './SignOutButton'

export function AuthStatus({
  state,
}: {
  state: Exclude<AuthState, { status: 'active' | 'signedOut' }>
}) {
  if (state.status === 'loading') return <LoadingState message={state.message} />
  if (state.status === 'rejectionError') {
    return <ErrorState title="Account unavailable" message={inactiveAccountMessage} retry={state.retry} />
  }
  return (
    <ErrorState
      title="Could not load your profile"
      message="Check your connection and try again. Contact the owner if the problem continues."
      retry={state.retry}
    >
      <SignOutButton />
    </ErrorState>
  )
}
