import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { Button } from '../../components/Button'
import { decimal, productFormat, type QuoteProduct } from '../../lib/quotePricing'
import { quoteCatalogueQuery } from '../../lib/salesQuotes'
import { supabase } from '../../lib/supabaseClient'
import { QuoteError } from './QuoteHistoryPage'

export function QuoteGstPage() {
  const { state } = useAuth()
  if (state.status !== 'active') return null
  return <QuoteGstSettings userId={state.profile.id} />
}

function QuoteGstSettings({ userId }: { userId: string }) {
  const catalogue = useQuery(quoteCatalogueQuery(userId))

  return (
    <main className="mx-auto max-w-4xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <Link to="/admin/quotes" className="hidden min-h-11 items-center text-sm font-bold text-brand lg:inline-flex">← Quote register</Link>
      <header className="mb-5 mt-2">
        <h1 className="text-3xl font-black tracking-tight">Product GST</h1>
        <p className="mt-2 text-sm text-muted">Set the GST rate used in new quotations. Catalogue rates are treated as pre-GST. Enter 0 if the quoted GST rate is zero.</p>
      </header>
      <div className="divide-y divide-border rounded-3xl border border-border bg-white shadow-card">
        {catalogue.isPending && <p role="status" className="p-5 text-sm text-muted">Loading active products…</p>}
        {catalogue.isError && <QuoteError error={catalogue.error} retry={() => void catalogue.refetch()} />}
        {catalogue.data?.length === 0 && <p className="p-5 text-sm text-muted">There are no active products in the catalogue.</p>}
        {catalogue.data?.map((product) => <GstEditor key={product.id} product={product} />)}
      </div>
    </main>
  )
}

function GstEditor({ product }: { product: QuoteProduct }) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const value = draft ?? String(product.gst_rate ?? '')
  const save = useMutation({
    networkMode: 'always',
    mutationFn: async (rate: number) => {
      if (!supabase || !navigator.onLine) throw new Error('No connection.')
      const { error } = await supabase.from('quote_product_gst').upsert({ product_id: product.id, gst_rate: rate })
      if (error) throw error
    },
    onSuccess: async (_result, rate) => {
      queryClient.setQueriesData<QuoteProduct[]>({ queryKey: ['quote-catalogue'] },
        (current) => current?.map((item) => item.id === product.id ? { ...item, gst_rate: rate } : item))
      setDraft(null)
      await queryClient.invalidateQueries({ queryKey: ['quote-catalogue'] })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const rate = decimal(value, 0, 100)
    setInvalid(rate === null)
    if (rate !== null && !save.isPending) save.mutate(rate)
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end justify-between gap-3 p-4 sm:px-5">
      <div className="min-w-0 flex-[1_1_13rem] self-center">
        <p className="break-words font-extrabold">{product.name}</p>
        <p className="text-xs text-muted">{product.sku} · {productFormat(product)}{product.gst_rate === null && ' · GST pending'}</p>
      </div>
      <label className="block w-28 text-sm font-bold">GST (%)
        <input aria-label={`GST for ${product.sku}`} className="mt-1 min-h-12 w-full rounded-xl border border-border px-3"
          required type="number" step="0.01" min="0" max="100" inputMode="decimal" value={value} disabled={save.isPending}
          onChange={(event) => { setDraft(event.target.value); setInvalid(false); save.reset() }} />
      </label>
      <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save GST'}</Button>
      {invalid && <p role="alert" className="basis-full text-sm text-red-900">Enter a GST rate from 0 to 100% with up to two decimals.</p>}
      {save.isError && <p role="alert" className="basis-full text-sm text-red-900">Could not save GST. Check your connection and try again.</p>}
      {save.isSuccess && <p role="status" className="basis-full text-sm font-semibold text-emerald-800">GST saved.</p>}
    </form>
  )
}
