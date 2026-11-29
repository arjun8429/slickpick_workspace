import { useState } from 'react'
import { Button } from '../components/Button'
import { useAuth } from './useAuth'

export function SignOutButton({ className = '' }: { className?: string }) {
  const { signOut } = useAuth()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function handleSignOut() {
    setPending(true)
    setFailed(false)
    if (!(await signOut())) {
      setFailed(true)
      setPending(false)
    }
  }

  return (
    <div>
      <Button className={className} disabled={pending} onClick={handleSignOut}>
        {pending ? 'Logging out…' : 'Log out'}
      </Button>
      {failed && <p role="alert" className="mt-2 text-red-800">Could not log out. Try again.</p>}
    </div>
  )
}
