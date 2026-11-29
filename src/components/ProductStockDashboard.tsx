import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { supabase, type ProductRow } from '../lib/supabaseClient'
import { useAuth } from '../auth/useAuth'
import { AppIcon } from './AppShell'
import { Button } from './Button'
import { FormSelect } from './FormSelect'
import { ErrorState } from './ErrorState'
import { LoadingState } from './LoadingState'

const productColumns = 'id,sku,name,unit,pack_size_g,mrp,retailer_rate,distributor_rate,min_rate,description,is_active,sort_order,created_at,updated_at'

function money(value: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value)
}

type Product = ProductRow

type Stock = {
  product_id: string
  quantity: number
  low_stock_level: number
}

function refreshCatalogue(queryClient: QueryClient) {
  return Promise.all(['products', 'stock', 'quote-catalogue', 'admin-overview']
    .map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
}

function writeError(error: unknown, fallback: string) {
  if (typeof error !== 'object' || error === null || !('code' in error)) return error instanceof Error ? error.message : fallback
  if (error.code === 'PGRST202' || error.code === '42883') {
    return 'Apply the Admin Product Management migration in Supabase to enable this action.'
  }
  if (error.code === '23505') return 'That SKU is already in use.'
  if (error.code === 'P0002') return 'This product is no longer available. Refresh the catalogue.'
  if (error.code === '42501') return 'Only active admins can manage products and stock.'
  if (error.code === '22023' && 'message' in error && typeof error.message === 'string') return error.message
  return fallback
}

export function ProductStockDashboard({ admin, initialTab = 'rate' }: { admin: boolean; initialTab?: 'rate' | 'stock' }) {
  const { state } = useAuth()
  const tab = initialTab
  const [editing, setEditing] = useState<Product | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [selected, setSelected] = useState<Product | null>(null)
  const [removing, setRemoving] = useState<Product | null>(null)
  const [notice, setNotice] = useState('')
  const userId = state.status === 'active' ? state.profile.id : null

  const products = useQuery({
    queryKey: ['products', userId, admin],
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const query = supabase.from('products').select(productColumns).order('sort_order').order('name')
      const { data, error } = await (admin ? query : query.eq('is_active', true))
      if (error) throw error
      return data
    },
  })

  const stock = useQuery({
    queryKey: ['stock', userId],
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured.')
      const { data, error } = await supabase.from('stock').select('product_id,quantity,low_stock_level')
      if (error) throw error
      return data
    },
  })

  if (state.status !== 'active') return null
  if (products.isPending || stock.isPending) return <LoadingState message="Loading catalog and stock…" />
  if (products.isError) return <ErrorState title="Could not load the rate card" message="Please check your connection and try again." retry={() => void products.refetch()} />
  if (stock.isError) return <ErrorState title="Could not load stock" message="Please check your connection and try again." retry={() => void stock.refetch()} />
  const stockRows = stock.data

  function openEditor(product: Product | null) {
    setNotice('')
    setSelected(null)
    setEditing(product)
    setShowForm(true)
  }

  function openDelete(product: Product) {
    setNotice('')
    setSelected(null)
    setRemoving(product)
  }

  return (
    <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto w-full max-w-6xl">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">Product catalogue</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight">{tab === 'rate' ? 'Product rates' : 'Available stock'}</h1><p className="mt-2 text-sm text-muted">{tab === 'rate' ? 'Tap any product to view its complete pricing and current stock.' : admin ? 'Manage products, stock quantities and low-stock alerts.' : 'Monitor quantity levels across the complete Slick Pick range.'}</p></div>
          {admin && <Button onClick={() => openEditor(null)}>+ Add product</Button>}
        </header>
        {notice && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{notice}</p>}

        {tab === 'rate' ? (
          <RateCard products={products.data} stock={stockRows} onSelect={setSelected} />
        ) : (
          <StockView products={products.data} stock={stockRows} admin={admin} onEdit={openEditor} onDelete={openDelete} />
        )}

        {selected && <ProductDetail product={selected} stock={stockRows.find((item) => item.product_id === selected.id)} admin={admin}
          onClose={() => setSelected(null)} onEdit={() => openEditor(selected)} onDelete={() => openDelete(selected)} />}
        {showForm && admin && <ProductForm product={editing} stock={stockRows.find((item) => item.product_id === editing?.id)}
          onClose={() => setShowForm(false)} onSaved={() => {
            setShowForm(false)
            setNotice(editing ? 'Changes saved.' : 'Product and opening stock added.')
          }} />}
        {removing && admin && <DeleteProductDialog product={removing} onClose={() => setRemoving(null)} onRemoved={(result) => {
          setRemoving(null)
          setNotice(result === 'archived' ? 'Product archived. Existing history is preserved.' : 'Product and its stock removed.')
        }} />}
      </div>
    </main>
  )
}

function RateCard({ products, stock, onSelect }: { products: Product[]; stock: Stock[]; onSelect: (product: Product) => void }) {
  const quantities = new Map(stock.map((item) => [item.product_id, item]))
  return (
    <section>
      {products.length === 0 ? <EmptyState message="No products have been added yet." /> : (
        <div className="overflow-hidden rounded-3xl border border-border bg-white shadow-card">
          {products.map((product, index) => {
            const item = quantities.get(product.id)
            const low = item ? Number(item.quantity) <= Number(item.low_stock_level) : true
            return <button type="button" key={product.id} onClick={() => onSelect(product)} className={`group flex min-h-20 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-brand/[0.035] sm:px-5 ${index ? 'border-t border-border' : ''}`}>
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent text-sm font-black text-brand-dark">{product.pack_size_g ? `${product.pack_size_g}g` : 'kg'}</span>
              <span className="min-w-0 flex-1"><span className="block truncate font-extrabold">{product.name}</span><span className="mt-0.5 block text-xs font-semibold text-muted">{product.sku} · {product.unit === 'pack' ? `${product.pack_size_g} gram pack` : 'Per kilogram'}{!product.is_active && ' · Inactive'}</span></span>
              <span className="hidden text-right sm:block"><span className="block text-xs font-semibold text-muted">Retailer rate</span><span className="font-extrabold text-brand">{money(product.retailer_rate)}</span></span>
              <span className={`hidden rounded-full px-2.5 py-1 text-xs font-bold md:inline-flex ${low ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>{item ? `${item.quantity} left` : 'No stock'}</span>
              <span className="ml-1 text-xl text-brand transition group-hover:translate-x-1">›</span>
            </button>
          })}
        </div>
      )}
    </section>
  )
}

function ProductDetail({ product, stock, admin, onClose, onEdit, onDelete }: {
  product: Product; stock?: Stock; admin: boolean; onClose: () => void; onEdit: () => void; onDelete: () => void
}) {
  const quantity = stock?.quantity ?? 0
  const lowStock = quantity <= (stock?.low_stock_level ?? 0)
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="product-title" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose() }}>
      <section className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] bg-white p-5 shadow-2xl sm:rounded-[2rem] sm:p-7">
        <div className="mx-auto mb-5 h-1.5 w-12 rounded-full bg-border sm:hidden" />
        <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.15em] text-brand">{product.sku}</p><h2 id="product-title" className="mt-2 text-2xl font-extrabold tracking-tight">{product.name}</h2><p className="mt-1 text-sm text-muted">{product.unit === 'pack' ? `${product.pack_size_g} gram pack` : 'Priced per kilogram'}</p></div><button type="button" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-xl bg-canvas text-xl font-bold" aria-label="Close">×</button></div>

        <div className={`mt-6 rounded-2xl p-5 ${lowStock ? 'bg-red-50 text-red-900' : 'bg-emerald-50 text-emerald-900'}`}><p className="text-xs font-bold uppercase tracking-wider opacity-65">Total quantity left</p><div className="mt-1 flex items-end justify-between gap-3"><p className="text-4xl font-black tracking-[-0.05em]">{quantity}</p><span className="rounded-full bg-white/75 px-3 py-1 text-xs font-bold">{lowStock ? 'Low stock' : 'In stock'}</span></div></div>

        <dl className="mt-4 grid grid-cols-2 gap-3">
          <RateBox label="Retailer rate" value={product.retailer_rate} featured />
          <RateBox label="Distributor rate" value={product.distributor_rate} />
          <RateBox label="Minimum rate" value={product.min_rate} />
          <RateBox label="MRP" value={product.mrp} />
        </dl>
        {product.description && <div className="mt-4 rounded-2xl bg-canvas p-4"><p className="text-xs font-bold uppercase tracking-wider text-muted">Product details</p><p className="mt-2 text-sm leading-6">{product.description}</p></div>}
        <div className="mt-6 flex flex-wrap gap-3">
          {admin && <><Button className="flex-1" onClick={onEdit}>Edit product</Button><DeleteProductButton product={product} onClick={onDelete} /></>}
          <Button variant="secondary" className="flex-1" onClick={onClose}>Close</Button>
        </div>
      </section>
    </div>
  )
}

function RateBox({ label, value, featured = false }: { label: string; value: number; featured?: boolean }) {
  return <div className={`rounded-2xl p-4 ${featured ? 'bg-brand text-white' : 'bg-canvas'}`}><dt className={`text-xs font-semibold ${featured ? 'text-white/65' : 'text-muted'}`}>{label}</dt><dd className="mt-1 text-lg font-extrabold">{money(value)}</dd></div>
}

function StockView({ products, stock, admin, onEdit, onDelete }: {
  products: Product[]; stock: Stock[]; admin: boolean
  onEdit: (product: Product) => void; onDelete: (product: Product) => void
}) {
  const quantities = new Map(stock.map((item) => [item.product_id, item]))
  return (
    <section>
      <h2 className="mb-3 text-xl font-semibold">Stock</h2>
      {products.length === 0 ? <EmptyState message="No products have been added yet." /> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {products.map((product) => {
            const item = quantities.get(product.id)
            const quantity = item?.quantity ?? 0
            const low = item?.low_stock_level ?? 0
            const lowStock = quantity <= low
            return (
              <article key={product.id} className="rounded-3xl border border-border bg-white p-5 shadow-card">
                <p className="break-words text-xs font-semibold uppercase tracking-wide text-muted">{product.sku}</p>
                <h3 className="mt-1 break-words font-extrabold">{product.name}</h3>
                <div className="mt-4 flex items-end justify-between gap-3">
                  <div><p className="text-sm text-muted">Available</p><p className="text-3xl font-semibold">{quantity} <span className="text-sm font-semibold text-muted">{product.unit === 'kg' ? 'kg' : 'packs'}</span></p></div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${!product.is_active ? 'bg-canvas text-muted' : lowStock ? 'bg-red-100 text-red-900' : 'bg-green-100 text-green-900'}`}>{!product.is_active ? 'Inactive' : lowStock ? 'Low stock' : 'In stock'}</span>
                </div>
                {admin && (
                  <>
                    <p className="mt-3 text-sm text-muted">Low-stock threshold <span className="font-semibold text-ink">{low}</span></p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                      <Button variant="secondary" className="inline-flex flex-1 items-center justify-center gap-1.5"
                        aria-label={`Edit product & stock for ${product.name}`} onClick={() => onEdit(product)}><AppIcon name="edit" className="size-4 shrink-0" />Edit product &amp; stock</Button>
                      <DeleteProductButton product={product} onClick={() => onDelete(product)} />
                    </div>
                  </>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}

type StockDraft = { quantity: string; lowStock: string }
const inputClass = 'mt-1 min-h-12 w-full min-w-0 rounded-xl border border-border px-3 text-base text-ink'

function stockDraft(item?: Stock): StockDraft {
  return { quantity: String(item?.quantity ?? 0), lowStock: String(item?.low_stock_level ?? 0) }
}

function stockAmounts(values: StockDraft) {
  return { p_quantity: Number(values.quantity), p_low_stock_level: Number(values.lowStock) }
}

function StockFields({ values, disabled, onChange }: { values: StockDraft; disabled: boolean; onChange: (values: StockDraft) => void }) {
  return (
    <fieldset className="grid min-w-0 grid-cols-2 gap-2" disabled={disabled}>
      <label className="text-sm text-muted">Quantity
        <input className={inputClass} type="number" min="0" step="0.01" inputMode="decimal" value={values.quantity}
          onChange={(event) => onChange({ ...values, quantity: event.target.value })} required />
      </label>
      <label className="text-sm text-muted">Low-stock threshold
        <input className={inputClass} type="number" min="0" step="0.01" inputMode="decimal" value={values.lowStock}
          onChange={(event) => onChange({ ...values, lowStock: event.target.value })} required />
      </label>
    </fieldset>
  )
}

function EmptyState({ message }: { message: string }) {
  return <div className="rounded-2xl border border-dashed border-border bg-white p-8 text-center text-muted">{message}</div>
}

function ProductForm({ product, stock, onClose, onSaved }: {
  product: Product | null; stock?: Stock; onClose: () => void; onSaved: () => void
}) {
  const queryClient = useQueryClient()
  const [initialStock] = useState(() => stockDraft(stock))
  const [stockValues, setStockValues] = useState(initialStock)
  const [form, setForm] = useState({
    sku: product?.sku ?? '', name: product?.name ?? '', unit: product?.unit ?? 'pack', pack_size_g: product?.pack_size_g ? String(product.pack_size_g) : '',
    mrp: String(product?.mrp ?? 0), retailer_rate: String(product?.retailer_rate ?? 0), distributor_rate: String(product?.distributor_rate ?? 0), min_rate: String(product?.min_rate ?? 0),
    description: product?.description ?? '', is_active: product?.is_active ?? true, sort_order: String(product?.sort_order ?? 0),
  })
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      if (!supabase || !navigator.onLine) throw new Error('Connect to the internet to save the product.')
      const values = {
        sku: form.sku.trim(), name: form.name.trim(), unit: form.unit,
        pack_size_g: form.unit === 'pack' ? Number(form.pack_size_g) : null,
        mrp: Number(form.mrp), retailer_rate: Number(form.retailer_rate), distributor_rate: Number(form.distributor_rate), min_rate: Number(form.min_rate),
        description: form.description.trim() || null, is_active: form.is_active, sort_order: Number(form.sort_order),
      }
      if (!values.sku || !values.name) throw new Error('SKU and name are required.')
      if (values.unit === 'pack' && (!values.pack_size_g || values.pack_size_g <= 0)) throw new Error('Pack size is required for pack products.')
      if (values.min_rate > values.retailer_rate || values.min_rate > values.distributor_rate || values.retailer_rate > values.mrp || values.distributor_rate > values.mrp) throw new Error('Check rate order: minimum ≤ retailer/distributor ≤ MRP.')
      const amounts = stockAmounts(stockValues)
      const stockChanged = !product || !stock || Number(initialStock.quantity) !== amounts.p_quantity || Number(initialStock.lowStock) !== amounts.p_low_stock_level
      const { error } = await supabase.rpc('admin_save_catalogue_product', {
        p_product_id: product?.id ?? null, p_product: values,
        p_quantity: stockChanged ? amounts.p_quantity : null,
        p_low_stock_level: stockChanged ? amounts.p_low_stock_level : null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await refreshCatalogue(queryClient); onSaved() },
  })
  const set = <Field extends keyof typeof form>(key: Field, value: typeof form[Field]) => {
    mutation.reset()
    setForm((current) => ({ ...current, [key]: value }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!mutation.isPending) mutation.mutate()
  }

  return (
    <CatalogueDialog title={product ? 'Edit product' : 'Add product'} busy={mutation.isPending} onClose={onClose}>
      <form onSubmit={submit}>
        <fieldset disabled={mutation.isPending} className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="text-sm text-muted">SKU<input className={inputClass} value={form.sku} onChange={(e) => set('sku', e.target.value)} required /></label>
          <label className="text-sm text-muted">Name<input className={inputClass} value={form.name} onChange={(e) => set('name', e.target.value)} required /></label>
          <label className="text-sm text-muted">Unit<FormSelect className={inputClass} value={form.unit} onChange={(e) => set('unit', e.target.value === 'kg' ? 'kg' : 'pack')}><option value="pack">Pack</option><option value="kg">kg</option></FormSelect></label>
          {form.unit === 'pack' && <label className="text-sm text-muted">Pack size (g)<input className={inputClass} type="number" min="1" value={form.pack_size_g} onChange={(e) => set('pack_size_g', e.target.value)} required /></label>}
          {([
            ['mrp', 'MRP'], ['retailer_rate', 'Retailer rate'], ['distributor_rate', 'Distributor rate'], ['min_rate', 'Minimum rate'],
          ] as const).map(([key, label]) => (
            <label key={key} className="text-sm text-muted">{label}<input className={inputClass} type="number" min="0" step="0.01" inputMode="decimal"
              value={form[key]} onChange={(e) => set(key, e.target.value)} required /></label>
          ))}
          <label className="text-sm text-muted">Sort order<input className={inputClass} type="number" min="0" value={form.sort_order} onChange={(e) => set('sort_order', e.target.value)} required /></label>
          <label className="flex min-h-12 items-center gap-2 text-sm text-muted sm:col-span-2"><input type="checkbox" checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} />Active</label>
          <label className="text-sm text-muted sm:col-span-2">Description<textarea className={`${inputClass} py-2`} rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} /></label>
        </fieldset>
        <section className="mt-4 rounded-xl border border-border bg-canvas p-3">
          <h3 className="mb-2 text-sm font-bold">{product ? 'Stock details' : 'Opening stock'}</h3>
          <StockFields values={stockValues} disabled={mutation.isPending}
            onChange={(next) => { setStockValues(next); mutation.reset() }} />
        </section>
        {mutation.isError && <p className="mt-3 text-sm text-red-800" role="alert">{writeError(mutation.error, 'Could not save the product.')}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : product ? 'Save changes' : 'Add product'}</Button>
        </div>
      </form>
    </CatalogueDialog>
  )
}

function DeleteProductButton({ product, onClick }: { product: Product; onClick: () => void }) {
  return (
    <button type="button" aria-label={`Delete product ${product.name}`} title="Delete product"
      className="grid size-12 shrink-0 place-items-center rounded-xl border border-red-200 bg-red-50 text-red-800 hover:bg-red-100"
      onClick={onClick}><AppIcon name="delete" /></button>
  )
}

function DeleteProductDialog({ product, onClose, onRemoved }: {
  product: Product; onClose: () => void; onRemoved: (result: 'deleted' | 'archived') => void
}) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      if (!supabase || !navigator.onLine) throw new Error('Connect to the internet to delete the product.')
      const { data, error } = await supabase.rpc('admin_delete_catalogue_product', { p_product_id: product.id })
      if (error) throw error
      return data
    },
    onSuccess: async (result) => { await refreshCatalogue(queryClient); onRemoved(result) },
  })
  return (
    <CatalogueDialog title="Delete product?" busy={mutation.isPending} onClose={onClose}>
      <p className="mt-2 break-words text-sm text-muted">
        <strong>{product.name}</strong> ({product.sku}) will be removed from the Sales catalogue.
        Products linked to visit or quote history are archived. Unused products and their stock can be permanently removed.
      </p>
      {mutation.isError && <p className="mt-3 text-sm text-red-800" role="alert">{writeError(mutation.error, 'Could not remove this product.')}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" autoFocus onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
        <button type="button" disabled={mutation.isPending} onClick={() => mutation.mutate()}
          className="min-h-12 rounded-xl bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50">
          {mutation.isPending ? 'Removing…' : 'Delete product'}
        </button>
      </div>
    </CatalogueDialog>
  )
}

function CatalogueDialog({ title, busy, onClose, children }: {
  title: string; busy: boolean; onClose: () => void; children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => { element?.close() }
  }, [])
  return (
    <dialog ref={dialog} aria-labelledby={heading} onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-3xl border border-border bg-white p-5 text-ink shadow-xl backdrop:bg-brand-dark/50 sm:p-6">
      <h2 id={heading} className="text-xl font-extrabold">{title}</h2>
      {children}
    </dialog>
  )
}
