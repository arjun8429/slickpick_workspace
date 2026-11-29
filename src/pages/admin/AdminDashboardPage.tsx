import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { AppIcon } from '../../components/AppShell'
import { formatISTDate, todayIST } from '../../lib/dateTime'
import { supabase } from '../../lib/supabaseClient'
import { countVisitsOn } from '../../lib/salesVisits'

export function AdminDashboardPage() {
  const { state } = useAuth()
  const [now] = useState(() => new Date())
  const overview = useQuery({
    queryKey: ['admin-overview', todayIST()],
    enabled: state.status === 'active',
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const [products, stock, visits] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact' }).eq('is_active', true),
        supabase.from('stock').select('product_id,quantity,low_stock_level'),
        countVisitsOn(supabase, todayIST()),
      ])
      if (products.error) throw products.error
      if (stock.error) throw stock.error
      const activeProductIds = new Set(products.data.map((product) => product.id))
      return {
        products: products.count ?? 0,
        lowStock: stock.data.filter((item) =>
          activeProductIds.has(item.product_id) && Number(item.quantity) <= Number(item.low_stock_level)).length,
        visits,
      }
    },
  })

  if (state.status !== 'active') return null
  const data = overview.data

  return (
    <main className="px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <section className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(125deg,#430a50_0%,#6c1678_68%,#8e2b8a_100%)] p-6 text-white shadow-card sm:p-8 lg:p-10">
          <div className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-accent/25 blur-2xl" />
          <div className="relative"><p className="text-sm font-semibold text-white/65">{formatISTDate(now)}</p><h1 className="mt-4 text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">Welcome, <span className="text-accent">{state.profile.fullName}</span></h1><p className="mt-3 max-w-xl text-white/70">Monitor today’s sales activity, keep pricing current and stay ahead of low stock.</p></div>
        </section>

        <section className="grid gap-3 sm:grid-cols-3">
          <Metric label="Active products" value={data?.products} icon="rates" />
          <Metric label="Low stock items" value={data?.lowStock} icon="stock" warning={Boolean(data?.lowStock)} />
          <Metric label="Visits today" value={data?.visits} icon="visits" />
        </section>

        <section className="rounded-3xl border border-border bg-white p-5 shadow-card sm:p-6">
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">Manage workspace</p><h2 className="mt-1 text-xl font-extrabold">Admin tools</h2></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <AdminLink to="/admin/rates" icon="rates" title="Product rates" description="Add products and manage retailer, distributor and minimum prices." />
            <AdminLink to="/admin/stock" icon="stock" title="Stock control" description="Manage products, quantities and low-stock levels." />
            <AdminLink to="/admin/quotes" icon="quote" title="Quote register" description="Find quotations issued by the sales team and configure product GST." />
          </div>
        </section>
      </div>
    </main>
  )
}

function Metric({ label, value, icon, warning = false }: { label: string; value?: number; icon: 'rates' | 'stock' | 'visits'; warning?: boolean }) {
  return <article className="rounded-3xl border border-border bg-white p-5 shadow-card"><div className="flex items-center justify-between"><span className={`grid size-11 place-items-center rounded-2xl ${warning ? 'bg-amber-100 text-amber-800' : 'bg-brand/10 text-brand'}`}><AppIcon name={icon} /></span><span className="text-3xl font-black tracking-[-0.05em]">{value ?? '—'}</span></div><p className="mt-5 text-sm font-bold text-muted">{label}</p></article>
}

function AdminLink({ to, icon, title, description }: { to: string; icon: 'rates' | 'stock' | 'quote'; title: string; description: string }) {
  return <Link to={to} className="group flex items-start gap-4 rounded-2xl border border-border p-4 transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-card"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent text-brand-dark"><AppIcon name={icon} /></span><span><span className="font-extrabold">{title}</span><span className="mt-1 block text-sm leading-5 text-muted">{description}</span><span className="mt-3 inline-block font-bold text-brand transition group-hover:translate-x-1">Open →</span></span></Link>
}
