import { formatISTDate } from './dateTime'
import { formatQuoteNumber, productFormat, rupees, type QuoteItem } from './quotePricing'
import type { SalesQuoteRow } from './supabaseClient'

export const quoteIssuer = {
  brand: 'Slick Pick',
  company: 'Fitora Fox Pvt. Ltd.',
  billingAddress: 'Dhamdaha, Purnia 854205',
  gstin: '10AAGCF8563Q1Z5',
  email: 'slickpickfoods@gmail.com',
  logo: '/slick-pick-logo.jpeg',
}

export type QuoteTotalsValue = { subtotal: number; discount: number; delivery: number; gst: number; total: number }

export type QuoteDocumentData = {
  number: string
  createdAt: string
  validUntil: string
  salesperson: string
  customer: { name: string; type: string; contact?: string | null; mobile: string; area?: string | null; gstin?: string | null }
  payment: string
  remarks?: string | null
  items: QuoteItem[]
  totals: QuoteTotalsValue
}

export function quoteDocumentFromRow(record: SalesQuoteRow): QuoteDocumentData {
  return {
    number: formatQuoteNumber(record.quote_number), createdAt: record.created_at, validUntil: record.valid_until,
    salesperson: record.salesperson, payment: record.payment_terms, remarks: record.remarks,
    customer: { name: record.customer_name, type: record.customer_type, contact: record.contact_person, mobile: record.mobile, area: record.area, gstin: record.gstin },
    items: record.items, totals: record,
  }
}

export function quoteTerms(quote: QuoteDocumentData) {
  return [
    ['Issued on', formatISTDate(quote.createdAt)], ['Valid through', formatISTDate(quote.validUntil)],
    ['Payment terms', quote.payment], ['Prepared by', quote.salesperson],
  ]
}

export function quoteCustomerLines(customer: QuoteDocumentData['customer']) {
  return [
    [customer.type, customer.contact].filter(Boolean).join(' · '),
    customer.area,
    customer.mobile,
    customer.gstin ? `GSTIN ${customer.gstin}` : null,
  ].filter((value): value is string => Boolean(value))
}

export const quoteItemLabels = ['Quantity', 'Unit rate', 'Discount', 'GST', 'Amount before GST']

export function quoteLine(item: QuoteItem) {
  return {
    description: `${item.sku} · ${productFormat(item)}`,
    values: [
      `${item.quantity} ${item.unit === 'kg' ? 'kg' : item.quantity === 1 ? 'pack' : 'packs'}`,
      rupees(item.rate),
      `${item.discount_pct}%`,
      `${item.gst_rate}%`,
      rupees(item.net),
    ],
  }
}

export function quoteTotalsRows(totals: QuoteTotalsValue) {
  return [
    ['Product subtotal', rupees(totals.subtotal)],
    ['Discount', rupees(-totals.discount || 0)],
    ['Delivery', rupees(totals.delivery)],
    ['GST', rupees(totals.gst)],
  ]
}
