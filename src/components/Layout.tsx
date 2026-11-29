import type { ReactNode } from 'react'

export function Layout({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-brand-dark px-4 py-8 sm:px-8">
      <div className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-accent/15 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-20 -right-16 size-80 rounded-full bg-white/10 blur-3xl" />
      <div className="relative w-full max-w-md">
        <div className="mb-6 flex items-center gap-3 font-extrabold tracking-tight text-white">
          <span className="size-12 overflow-hidden rounded-2xl shadow-lg ring-1 ring-white/20"><img src="/slick-pick-logo.jpeg" alt="" className="h-full w-full object-cover" /></span>
          <span><span className="block text-xl tracking-[-0.04em]">Slick Pick</span><span className="block text-xs font-medium tracking-normal text-white/60">Sales workspace</span></span>
        </div>
        <section className="rounded-3xl border border-white/20 bg-white p-6 shadow-2xl sm:p-8">
          {children}
        </section>
      </div>
    </main>
  )
}
