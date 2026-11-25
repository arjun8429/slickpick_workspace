import type { ReactNode } from 'react'

export function Layout({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-8 sm:px-8">
      <div className="w-full max-w-sm">
        <div className="mb-5 flex items-center gap-3 font-semibold tracking-tight text-brand">
          <img src="/pwa-192.png" alt="" width={40} height={40} className="rounded-xl" />
          Makhana Sales
        </div>
        <section className="rounded-2xl border border-border bg-white p-5 shadow-sm sm:p-7">
          {children}
        </section>
      </div>
    </main>
  )
}
