export const customerTypes = ['Retailer', 'Wholesaler', 'Distributor', 'Other'] as const
export const paymentTerms = ['Advance', 'On delivery', '7 days credit', '15 days credit', '30 days credit'] as const
export const validityOptions = [3, 7, 15, 30]
export const gstinPattern = '[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]'
export const maxQuoteItems = 20
export const maxQuoteQuantity = 100_000
export const maxQuoteAmount = 1_000_000

export type CustomerType = (typeof customerTypes)[number]

export type QuoteProduct = {
  id: string
  name: string
  sku: string
  unit: 'pack' | 'kg'
  pack_size_g: number | null
  retailer_rate: number
  distributor_rate: number
  min_rate: number
  gst_rate: number | null
}

export type QuoteDraftItem = { key: string; productId: string; quantity: string; discount: string }

export type QuoteItem = {
  product_id: string
  sku: string
  name: string
  unit: 'pack' | 'kg'
  pack_size_g: number | null
  quantity: number
  rate: number
  discount_pct: number
  gst_rate: number
  net: number
}

export function formatQuoteNumber(number: number) {
  return `SP-Q-${String(number).padStart(6, '0')}`
}

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
export function rupees(value: number) {
  return currency.format(value)
}

export function productFormat(product: Pick<QuoteProduct, 'unit' | 'pack_size_g'>) {
  if (product.unit === 'kg') return 'Bulk · per kg'
  return product.pack_size_g ? `${product.pack_size_g} g pack` : 'Per pack'
}

export function decimal(value: string, min: number, max: number) {
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(value)) return null
  const number = Number(value)
  return number >= min && number <= max ? number : null
}

export function catalogueRate(product: QuoteProduct, type: CustomerType) {
  const price = type === 'Wholesaler' || type === 'Distributor' ? product.distributor_rate : product.retailer_rate
  return Math.round(Number(price) * 100 + 1e-8) / 100
}

function hundredths(value: number) {
  return BigInt(Math.round(value * 100))
}

function roundDivision(value: bigint, divisor: bigint) {
  return (value + divisor / 2n) / divisor
}

function lineGstPaise(net: bigint, gstRate: number) {
  return roundDivision(net * hundredths(gstRate), 10_000n)
}

export function quoteItemGst(item: QuoteItem) {
  return Number(lineGstPaise(hundredths(item.net), item.gst_rate)) / 100
}

// Match PostgreSQL numeric rounding at each line before summing the quote.
export function priceLine(product: QuoteProduct, item: QuoteDraftItem, type: CustomerType) {
  const quantity = decimal(item.quantity, 0.01, maxQuoteQuantity)
  const discount = decimal(item.discount || '0', 0, 100)
  const rate = catalogueRate(product, type)
  const gst = product.gst_rate
  if (quantity === null || (product.unit === 'pack' && !Number.isInteger(quantity))) {
    return { error: product.unit === 'pack' ? 'Enter a whole number of packs.' : 'Enter a valid kg quantity (up to 2 decimals).' } as const
  }
  if (discount === null) return { error: 'Enter a discount from 0 to 100% (up to 2 decimals).' } as const
  if (gst === null || !(rate >= 0.01 && rate <= maxQuoteAmount)) {
    return { error: 'Ask your admin to set the catalogue rate and GST for this product.' } as const
  }
  const gross = roundDivision(hundredths(quantity) * hundredths(rate), 100n)
  const discountTotal = roundDivision(gross * hundredths(discount), 10_000n)
  const net = gross - discountTotal
  const tax = lineGstPaise(net, gst)
  const effectiveRate = Number(hundredths(rate) * (10_000n - hundredths(discount))) / 1_000_000
  return {
    quantity, discount, rate, gst, gross: Number(gross), discountTotal: Number(discountTotal),
    net: Number(net), tax: Number(tax),
    error: effectiveRate < product.min_rate ? 'This discount takes the rate below the catalogue minimum.' : null,
  }
}
