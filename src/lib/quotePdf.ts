import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces'
import {
  quoteCustomerLines, quoteIssuer, quoteItemLabels, quoteLine, quoteTerms, quoteTotalsRows, type QuoteDocumentData,
} from './quoteDocument'
import { rupees } from './quotePricing'
import { createSalesPdf, wrapLongWords } from './salesPdf'

const brand = '#3d0b49'
const accent = '#ffae00'
const ink = '#291a2d'
const muted = '#716575'
const border = '#e7dfea'
const canvas = '#f8f5fa'
const margin = 36
const pageWidth = 595.28 - 2 * margin

export async function createQuotePdf(quote: QuoteDocumentData) {
  const title = `Quotation ${quote.number}`
  const content: Content[] = [
    {
      table: {
        widths: [44, '*', 'auto'],
        body: [[
          { image: 'logo', width: 44, fillColor: brand },
          { stack: [{ text: quoteIssuer.brand, fontSize: 17, bold: true }, { text: quoteIssuer.company, color: '#f0dff4' }], color: '#ffffff', fillColor: brand },
          { stack: [{ text: 'Quotation', fontSize: 18, bold: true }, { text: quote.number, color: accent, bold: true }], alignment: 'right', color: '#ffffff', fillColor: brand },
        ]],
      },
      layout: { hLineWidth: (index) => index === 1 ? 3 : 0, hLineColor: () => accent, vLineWidth: () => 0, paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 11, paddingBottom: () => 10 },
      margin: [0, 0, 0, 15],
    },
    {
      columns: [
        { width: '*', stack: [
          { text: 'Billing details', style: 'label' },
          { text: quoteIssuer.billingAddress },
          { text: `GSTIN ${quoteIssuer.gstin}` },
          { text: quoteIssuer.email, link: `mailto:${quoteIssuer.email}`, color: brand },
        ] },
        { width: '*', stack: [
          { text: 'Prepared for', style: 'label' },
          { text: wrapLongWords(quote.customer.name, 24), bold: true },
          ...quoteCustomerLines(quote.customer).map((text) => ({ text: wrapLongWords(text, 24) })),
        ] },
      ],
      columnGap: 18,
      margin: [0, 0, 0, 14],
    },
    {
      columns: quoteTerms(quote).map(([label, value]) => ({
        width: '*', stack: [{ text: label, color: muted, fontSize: 8 }, { text: wrapLongWords(value), bold: true }],
      })),
      columnGap: 9,
      margin: [0, 0, 0, 16],
    },
    quoteItemsTable(quote),
    {
      table: {
        widths: [100, 88],
        dontBreakRows: true,
        body: [
          ...quoteTotalsRows(quote.totals).map(([label, amount]): TableCell[] => [
            { text: label, color: muted }, { text: amount, alignment: 'right', bold: true },
          ]),
          [
            { text: 'Quotation total', fillColor: canvas, color: brand, bold: true },
            { text: rupees(quote.totals.total), alignment: 'right', fillColor: canvas, color: brand, bold: true },
          ],
        ],
      },
      tableAlignment: 'right',
      unbreakable: true,
      layout: 'noBorders',
      margin: [0, 12, 0, 0],
    },
  ]
  if (quote.remarks) {
    content.push({ stack: [{ text: 'Remarks', style: 'label' }, { text: wrapLongWords(quote.remarks, 48) }], margin: [0, 12, 0, 0] })
  }

  const document: TDocumentDefinitions = {
    info: { title, author: quoteIssuer.company },
    pageSize: 'A4',
    pageMargins: [margin, margin, margin, 48],
    defaultStyle: { font: 'Quote', fontSize: 9.5, color: ink, lineHeight: 1.1 },
    styles: { label: { color: brand, bold: true, margin: [0, 0, 0, 4] } },
    content,
    footer: (page, count) => ({
      margin: [margin, 10, margin, 0],
      stack: [
        { canvas: [{ type: 'line', x1: 0, x2: pageWidth, y1: 0, y2: 0, lineColor: border, lineWidth: 0.8 }], margin: [0, 0, 0, 6] },
        { columns: [{ text: `${quoteIssuer.brand}  ·  ${quote.number}` }, { text: `${page} / ${count}`, alignment: 'right' }], fontSize: 8, color: muted },
      ],
    }),
  }
  return createSalesPdf(document, quote.number)
}

function quoteItemsTable(quote: QuoteDocumentData): Content {
  const headings: TableCell[] = ['Product', ...quoteItemLabels].map((text, index) => ({
    text, alignment: index === 0 ? 'left' : 'right', fillColor: canvas, color: brand, bold: true, fontSize: 8.5,
  }))
  const rows = quote.items.map((item): TableCell[] => {
    const line = quoteLine(item)
    return [
      { stack: [{ text: wrapLongWords(item.name), bold: true }, { text: wrapLongWords(line.description), color: muted, fontSize: 8 }] },
      ...line.values.map((text, index): TableCell => ({ text, alignment: 'right', bold: index === line.values.length - 1 })),
    ]
  })
  return {
    table: { widths: ['*', 65, 64, 47, 35, 84], headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, body: [headings, ...rows] },
    layout: {
      hLineWidth: (index) => index === 0 ? 0 : 0.5,
      hLineColor: () => border,
      vLineWidth: () => 0,
      paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 6, paddingBottom: () => 6,
    },
  }
}
