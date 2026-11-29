import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { AppIcon } from '../../components/AppShell'
import { Button } from '../../components/Button'
import { FormSelect } from '../../components/FormSelect'
import { todayIST } from '../../lib/dateTime'
import type { QuoteTotalsValue } from '../../lib/quoteDocument'
import {
  catalogueRate, customerTypes, decimal, gstinPattern, maxQuoteAmount, maxQuoteItems,
  maxQuoteQuantity, paymentTerms, priceLine, productFormat, rupees, validityOptions,
  type CustomerType, type QuoteDraftItem, type QuoteItem,
} from '../../lib/quotePricing'
import { isQuoteSetupMissing, quoteCatalogueQuery, quoteSetupMessage } from '../../lib/salesQuotes'
import { visitOutletsQuery } from '../../lib/salesVisits'
import { supabase, type SalesVisitOutlet } from '../../lib/supabaseClient'
import { QuoteDocument, QuoteTotals } from './QuoteDocument'

const fieldClass = 'mt-1.5 block min-h-12 w-full min-w-0 rounded-xl border border-border bg-white px-3 py-2 text-base font-normal text-ink'
const secondaryLink = 'hidden min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold text-brand hover:bg-brand/5 lg:inline-flex'
const emptyCustomer = { name: '', contact: '', mobile: '', type: 'Retailer' as CustomerType, area: '', gstin: '' }
const emptyItem = (): QuoteDraftItem => ({ key: crypto.randomUUID(), productId: '', quantity: '1', discount: '0' })

export function NewQuotePage() {
  const { state } = useAuth()
  if (state.status !== 'active') return null
  return <NewQuoteForm key={state.profile.id} userId={state.profile.id} salesperson={state.profile.fullName} />
}

function NewQuoteForm({ userId, salesperson }: { userId: string; salesperson: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const catalogue = useQuery(quoteCatalogueQuery(userId))
  const [customer, setCustomer] = useState(emptyCustomer)
  const [existing, setExisting] = useState(false)
  const [shopSearch, setShopSearch] = useState('')
  const [outletId, setOutletId] = useState<string | null>(null)
  const lookup = shopSearch.trim()
  const outlets = useQuery({ ...visitOutletsQuery(userId, lookup), enabled: existing && !outletId && lookup.length >= 2 })
  const [items, setItems] = useState(() => [emptyItem()])
  const [payment, setPayment] = useState<string>(paymentTerms[0])
  const [days, setDays] = useState(7)
  const [delivery, setDelivery] = useState('0')
  const [remarks, setRemarks] = useState('')
  const [review, setReview] = useState<{ items: QuoteItem[]; totals: QuoteTotalsValue } | null>(null)
  const [error, setError] = useState('')
  const [saveUnconfirmed, setSaveUnconfirmed] = useState(false)
  const requestId = useRef(crypto.randomUUID())
  const saving = useRef(false)
  const products = catalogue.data ?? []
  const lines = items.map((item) => {
    const product = products.find((entry) => entry.id === item.productId)
    return { item, product, price: product ? priceLine(product, item, customer.type) : null }
  })
  const amounts = lines.reduce((sum, { price }) => ({
    subtotal: sum.subtotal + (price?.gross ?? 0),
    discount: sum.discount + (price?.discountTotal ?? 0),
    gst: sum.gst + (price?.tax ?? 0),
  }), { subtotal: 0, discount: 0, gst: 0 })
  const deliveryAmount = decimal(delivery || '0', 0, maxQuoteAmount)
  const totals = {
    subtotal: amounts.subtotal / 100, discount: amounts.discount / 100, gst: amounts.gst / 100,
    delivery: deliveryAmount ?? 0,
    total: (amounts.subtotal - amounts.discount + amounts.gst + Math.round((deliveryAmount ?? 0) * 100)) / 100,
  }
  const pricedItems: QuoteItem[] = lines.flatMap(({ product, price }) => product && price?.net !== undefined && !price.error ? [{
    product_id: product.id, name: product.name, sku: product.sku, unit: product.unit, pack_size_g: product.pack_size_g,
    quantity: price.quantity, rate: price.rate, discount_pct: price.discount, gst_rate: price.gst, net: price.net / 100,
  }] : [])
  const saveQuote = useMutation({
    networkMode: 'always',
    mutationFn: async (snapshot: NonNullable<typeof review>) => {
      if (!navigator.onLine || !supabase) throw new Error('Reconnect to generate the quotation.')
      const { data, error } = await supabase.rpc('generate_sales_quote', {
        p_id: requestId.current,
        p_customer: cleanCustomer(),
        p_terms: { payment, valid_days: days, delivery: snapshot.totals.delivery, remarks: remarks.trim() },
        p_items: snapshot.items.map((item) => ({
          product_id: item.product_id, quantity: item.quantity, discount_pct: item.discount_pct,
          expected_rate: item.rate, expected_gst: item.gst_rate,
        })),
      })
      if (error) throw error
      return data
    },
    onSuccess: (id) => {
      void queryClient.invalidateQueries({ queryKey: ['quotes'] })
      void navigate(`/sales/quotes/${id}`, { replace: true, state: { generated: true } })
      window.scrollTo(0, 0)
    },
    onError: (cause) => {
      if (isQuoteSetupMissing(cause)) setError(quoteSetupMessage)
      else if ('code' in cause && cause.code === '22023') {
        setError(cause.message)
        setReview(null)
        setSaveUnconfirmed(false)
        void catalogue.refetch()
      } else if (cause instanceof Error) setError(cause.message)
      else {
        setError('Could not confirm the quotation was saved. Retry to check the same quote.')
        setSaveUnconfirmed(true)
      }
    },
    onSettled: () => { saving.current = false },
  })

  function cleanCustomer() {
    return {
      ...customer, name: customer.name.trim(), contact: customer.contact.trim(), mobile: customer.mobile.trim(),
      area: customer.area.trim(), gstin: customer.gstin.trim().toUpperCase(),
    }
  }

  function chooseOutlet(outlet: SalesVisitOutlet) {
    setOutletId(outlet.outlet_id)
    const type = outlet.shop_category === 'Distributor' ? 'Distributor' : outlet.shop_category === 'Wholesaler' ? 'Wholesaler' : 'Retailer'
    setCustomer({
      ...emptyCustomer, name: outlet.shop_name, contact: outlet.owner_contact ?? '', mobile: outlet.mobile ?? '', type,
      area: [outlet.market_locality, outlet.town_city, outlet.district].filter(Boolean).join(', ').slice(0, 180),
    })
  }

  function updateItem(key: string, values: Partial<QuoteDraftItem>) {
    setItems((current) => current.map((item) => item.key === key ? { ...item, ...values } : item))
  }

  function reviewQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (existing && !outletId) return setError('Choose a saved outlet or switch to New customer.')
    if (!cleanCustomer().name) return setError('Enter the shop or business name.')
    if (pricedItems.length !== items.length) {
      return setError(lines.find(({ price }) => price?.error)?.price?.error ?? 'Choose a product for every line.')
    }
    if (deliveryAmount === null) return setError('Enter a valid delivery charge.')
    setError('')
    setReview({ items: pricedItems, totals })
    window.scrollTo(0, 0)
  }

  const quoteDate = todayIST()
  const validUntil = new Date(`${quoteDate}T00:00:00Z`)
  validUntil.setUTCDate(validUntil.getUTCDate() + days)
  const configuredProducts = products.filter((product) => product.gst_rate !== null).length
  const editable = !catalogue.isError && !catalogue.isPending && configuredProducts > 0
  const productLimit = Math.min(maxQuoteItems, configuredProducts)

  return (
    <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <Link className={secondaryLink} to="/sales/quotes">← My quotes</Link>
      <header className="mb-6 mt-2 flex flex-wrap items-end justify-between gap-4 rounded-3xl bg-brand-dark p-5 text-white sm:p-7">
        <div>
          <h1 className="text-3xl font-black tracking-tight">{review ? 'Review quotation' : 'Generate quote'}</h1>
          <p className="mt-1 text-sm text-white/75">{review ? 'Check the details before issuing this quote.' : 'Build a customer quote using your current product catalogue.'}</p>
        </div>
        <div className="flex max-w-full items-center gap-3 rounded-xl bg-white/10 px-3 py-2">
          <AppIcon name="profile" className="size-5 shrink-0 text-accent" />
          <div className="min-w-0"><p className="text-xs text-white/75">Prepared by</p><p className="break-words text-sm font-bold">{salesperson}</p></div>
        </div>
      </header>

      {review ? (
        <div className="space-y-4">
          <QuoteDocument number="Preview" createdAt={quoteDate} validUntil={validUntil.toISOString().slice(0, 10)}
            salesperson={salesperson} customer={cleanCustomer()} payment={payment} remarks={remarks} items={review.items} totals={review.totals} />
          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900">{error}</p>}
          <div className="flex flex-col justify-end gap-2 sm:flex-row">
            <Button variant="secondary" disabled={saveQuote.isPending || saveUnconfirmed}
              onClick={() => { setReview(null); setError(''); window.scrollTo(0, 0) }}>Edit quote</Button>
            <Button disabled={saveQuote.isPending} onClick={() => {
              if (saving.current) return
              saving.current = true
              setError('')
              saveQuote.mutate(review)
            }}>{saveQuote.isPending ? 'Generating…' : 'Generate quotation'}</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={reviewQuote} className="items-start gap-5 xl:grid xl:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0 space-y-5">
            <Section title="Customer details">
              <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Customer source">
                {[false, true].map((mode) => (
                  <button key={String(mode)} type="button" aria-pressed={existing === mode}
                    className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${existing === mode ? 'border-brand bg-brand/10 text-brand' : 'border-border text-muted'}`}
                    onClick={() => {
                      if (existing === mode) return
                      setExisting(mode)
                      setOutletId(null)
                      setShopSearch('')
                      setCustomer(emptyCustomer)
                      setError('')
                    }}>{mode ? 'Existing customer' : 'New customer'}</button>
                ))}
              </div>
              {existing && (
                <div className="mb-4 rounded-xl border border-border bg-canvas p-3">
                  {outletId ? (
                    <button className="min-h-10 text-sm font-bold text-brand underline" type="button"
                      onClick={() => { setOutletId(null); setShopSearch(''); setCustomer(emptyCustomer) }}>Choose a different outlet</button>
                  ) : (
                    <>
                      <label className="block text-sm font-bold">Search your saved outlets
                        <input className={fieldClass} type="search" maxLength={120} value={shopSearch}
                          placeholder="Enter at least two characters" onChange={(event) => setShopSearch(event.target.value)} />
                      </label>
                      {lookup.length >= 2 && <div className="mt-2" aria-live="polite">
                        {outlets.isPending && <p className="text-sm text-muted">Searching outlets…</p>}
                        {outlets.isError && <p className="text-sm text-red-900">Could not load outlets. <button type="button" className="underline" onClick={() => void outlets.refetch()}>Try again</button></p>}
                        {outlets.data?.length === 0 && <p className="text-sm text-muted">No matching outlets. Use New customer to enter the details.</p>}
                        {outlets.data?.map((outlet) => (
                          <button key={outlet.outlet_id} className="block min-h-11 w-full rounded-lg px-2 text-left text-sm font-bold text-brand hover:bg-white"
                            type="button" onClick={() => chooseOutlet(outlet)}>
                            {outlet.shop_name} <span className="font-normal text-muted">{[outlet.market_locality, outlet.town_city].filter(Boolean).join(', ')}</span>
                          </button>
                        ))}
                      </div>}
                    </>
                  )}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-bold sm:col-span-2">Shop / business name *
                  <input className={fieldClass} required maxLength={120} value={customer.name}
                    placeholder="e.g. Krishna General Store" onChange={(event) => setCustomer({ ...customer, name: event.target.value })} />
                </label>
                <label className="block text-sm font-bold">Contact person
                  <input className={fieldClass} maxLength={120} value={customer.contact}
                    onChange={(event) => setCustomer({ ...customer, contact: event.target.value })} />
                </label>
                <label className="block text-sm font-bold">Mobile / WhatsApp *
                  <input className={fieldClass} required type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10}
                    placeholder="10-digit number" value={customer.mobile}
                    onChange={(event) => setCustomer({ ...customer, mobile: event.target.value.replace(/\D/g, '') })} />
                </label>
                <label className="block text-sm font-bold">Customer type
                  <FormSelect className={fieldClass} value={customer.type}
                    onChange={(event) => setCustomer({ ...customer, type: event.target.value as CustomerType })}>
                    {customerTypes.map((type) => <option key={type}>{type}</option>)}
                  </FormSelect>
                </label>
                <label className="block text-sm font-bold">Area / town
                  <input className={fieldClass} maxLength={180} value={customer.area}
                    onChange={(event) => setCustomer({ ...customer, area: event.target.value })} />
                </label>
                <label className="block text-sm font-bold">Customer GSTIN (optional)
                  <input className={fieldClass} pattern={gstinPattern} title="Enter a valid 15-character GSTIN"
                    maxLength={15} value={customer.gstin} onChange={(event) => setCustomer({ ...customer, gstin: event.target.value.toUpperCase() })} />
                </label>
              </div>
            </Section>

            <Section title="Products">
              <p className="mb-4 text-sm text-muted">
                {customer.type === 'Wholesaler' || customer.type === 'Distributor' ? 'Distributor' : 'Retailer'} prices and GST come from the catalogue.
              </p>
              {catalogue.isPending && <p role="status" className="text-sm text-muted">Loading products…</p>}
              {catalogue.isError && <p role="alert" className="text-sm text-red-900">
                {isQuoteSetupMissing(catalogue.error) ? quoteSetupMessage : 'Could not load the product catalogue.'}{' '}
                <button type="button" className="underline" onClick={() => void catalogue.refetch()}>Try again</button>
              </p>}
              {catalogue.isSuccess && !editable && (
                <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Ask your admin to configure GST for an active product before generating a quote.</p>
              )}
              <div className="space-y-3">
                {lines.map(({ item, product, price }, index) => (
                  <fieldset key={item.key} disabled={!editable} className="min-w-0 rounded-2xl border border-border bg-canvas p-3 sm:p-4">
                    <legend className="sr-only">Product {index + 1}</legend>
                    <div className="flex items-start justify-between gap-3">
                      <label className="block min-w-0 flex-1 text-sm font-bold">Product
                        <FormSelect className={fieldClass} value={item.productId} required
                          onChange={(event) => updateItem(item.key, { productId: event.target.value })}>
                          <option value="">Choose a product</option>
                          {products.map((choice) => (
                            <option key={choice.id} value={choice.id}
                              disabled={choice.gst_rate === null || items.some((other) => other.key !== item.key && other.productId === choice.id)}>
                              {choice.name} · {choice.sku}{choice.gst_rate === null ? ' · GST pending' : ''}
                            </option>
                          ))}
                        </FormSelect>
                      </label>
                      {items.length > 1 && <button type="button" aria-label={`Remove product ${index + 1}`}
                        className="mt-6 grid size-12 shrink-0 place-items-center rounded-xl border border-border bg-white text-brand"
                        onClick={() => setItems((current) => current.filter((entry) => entry.key !== item.key))}><AppIcon name="delete" /></button>}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="block text-sm font-bold">Quantity{product && (product.unit === 'kg' ? ' (kg)' : ' (packs)')}
                        <input className={fieldClass} required type="number" inputMode={product?.unit === 'kg' ? 'decimal' : 'numeric'}
                          min={product?.unit === 'kg' ? '0.01' : '1'} max={maxQuoteQuantity} step={product?.unit === 'kg' ? '0.01' : '1'}
                          value={item.quantity} onChange={(event) => updateItem(item.key, { quantity: event.target.value })} />
                      </label>
                      <label className="block text-sm font-bold">Discount (%)
                        <input className={fieldClass} type="number" inputMode="decimal" min="0" max="100" step="0.01"
                          value={item.discount} onChange={(event) => updateItem(item.key, { discount: event.target.value })} />
                      </label>
                    </div>
                    {product && (
                      <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm">
                        <span className="text-muted">{productFormat(product)} · {rupees(catalogueRate(product, customer.type))} / {product.unit} · GST {product.gst_rate ?? '–'}%</span>
                        {price?.net !== undefined && <strong>Net {rupees(price.net / 100)}</strong>}
                      </div>
                    )}
                    {price?.error && <p className="mt-2 text-sm font-semibold text-red-800">{price.error}</p>}
                  </fieldset>
                ))}
              </div>
              <Button variant="secondary" className="mt-3"
                disabled={!editable || items.length >= productLimit}
                onClick={() => setItems((current) => [...current, emptyItem()])}>+ Add another product</Button>
              {editable && items.length >= productLimit && (
                <p className="mt-2 text-xs text-muted">
                  {items.length >= maxQuoteItems ? `A quote can include up to ${maxQuoteItems} products.` : 'Each available product can be added once.'}
                </p>
              )}
            </Section>

            <Section title="Commercial terms">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-bold">Payment terms
                  <FormSelect className={fieldClass} value={payment} onChange={(event) => setPayment(event.target.value)}>
                    {paymentTerms.map((term) => <option key={term}>{term}</option>)}
                  </FormSelect>
                </label>
                <label className="block text-sm font-bold">Quote validity
                  <FormSelect className={fieldClass} value={days} onChange={(event) => setDays(Number(event.target.value))}>
                    {validityOptions.map((option) => <option key={option} value={option}>{option} days</option>)}
                  </FormSelect>
                </label>
                <label className="block text-sm font-bold">Delivery charges (₹)
                  <input className={fieldClass} type="number" inputMode="decimal" min="0" max={maxQuoteAmount} step="0.01"
                    value={delivery} onChange={(event) => setDelivery(event.target.value)} />
                </label>
                <label className="block text-sm font-bold sm:col-span-2">Remarks (optional)
                  <textarea className={fieldClass} rows={3} maxLength={1000} value={remarks}
                    onChange={(event) => setRemarks(event.target.value)} />
                </label>
              </div>
            </Section>
          </div>
          <section className="mt-5 rounded-3xl border border-border bg-white p-5 shadow-card xl:sticky xl:top-24 xl:mt-0">
            <h2 className="mb-4 text-lg font-extrabold">Quote summary</h2>
            <QuoteTotals totals={totals} />
            <p className="mt-3 text-xs leading-relaxed text-muted">GST is calculated on discounted products. Enter delivery as the final charge.</p>
            {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-900">{error}</p>}
            <Button type="submit" className="mt-5 w-full" disabled={!editable}>Review quotation</Button>
          </section>
        </form>
      )}
    </main>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-border bg-white p-4 shadow-card sm:p-6">
      <h2 className="mb-4 text-xl font-extrabold tracking-tight">{title}</h2>
      {children}
    </section>
  )
}
