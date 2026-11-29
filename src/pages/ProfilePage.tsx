import { SignOutButton } from '../auth/SignOutButton'
import { useAuth } from '../auth/useAuth'

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')
}

export function ProfilePage() {
  const { state } = useAuth()
  if (state.status !== 'active') return null
  const role = state.profile.role === 'admin' ? 'Administrator' : 'Sales Executive'

  return (
    <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-3xl">
        <section className="overflow-hidden rounded-3xl border border-border bg-white shadow-card">
          <div className="h-28 bg-[linear-gradient(120deg,#4f0e5c,#781b84_62%,#ffad00)]" />
          <div className="px-5 pb-6 sm:px-8">
            <div className="-mt-12 grid size-24 place-items-center rounded-3xl border-4 border-white bg-accent text-2xl font-extrabold text-brand-dark shadow-lg">{initials(state.profile.fullName)}</div>
            <h1 className="mt-4 text-2xl font-extrabold tracking-tight">{state.profile.fullName}</h1>
            <p className="mt-1 text-muted">{role} · Slick Pick</p>

            <dl className="mt-7 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-canvas p-4"><dt className="text-xs font-bold uppercase tracking-wider text-muted">Role</dt><dd className="mt-1 font-semibold">{role}</dd></div>
              <div className="rounded-2xl bg-canvas p-4"><dt className="text-xs font-bold uppercase tracking-wider text-muted">Account status</dt><dd className="mt-1 flex items-center gap-2 font-semibold"><span className="size-2 rounded-full bg-success" /> Active</dd></div>
            </dl>

            <div className="mt-7 border-t border-border pt-5 sm:hidden"><SignOutButton className="w-full" /></div>
          </div>
        </section>
      </div>
    </main>
  )
}
