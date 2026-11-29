import { quoteLine, type QuoteDocumentData } from './quoteDocument'
import { quoteItemGst, rupees, type QuoteItem } from './quotePricing'

export type BillDocumentData = Pick<QuoteDocumentData, 'salesperson' | 'customer' | 'payment' | 'remarks' | 'items' | 'totals'> & {
  number: string
  issuedAt: string
  quoteNumber: string
}

export function formatBillNumber(number: number) {
  return `SP-O-${String(number).padStart(6, '0')}`
}

export const billItemLabels = ['Quantity', 'Unit price', 'Taxable value', 'GST', 'Line total']

export function billLine(item: QuoteItem) {
  const line = quoteLine(item)
  const gst = quoteItemGst(item)
  return {
    description: line.description,
    discount: item.discount_pct ? `${item.discount_pct}% discount` : '',
    values: [line.values[0], line.values[1], rupees(item.net), `${rupees(gst)} (${item.gst_rate}%)`, rupees(item.net + gst)],
  }
}
