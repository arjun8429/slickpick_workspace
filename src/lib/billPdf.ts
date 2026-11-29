import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces'
import { billItemLabels, billLine, type BillDocumentData } from './billDocument'
import { formatISTDate } from './dateTime'
import { quoteCustomerLines, quoteIssuer, quoteTotalsRows } from './quoteDocument'
import { rupees } from './quotePricing'
import { createSalesPdf, wrapLongWords } from './salesPdf'

const purple = '#3d0b49'
const muted = '#716575'
const rule = '#e7dfea'
const paper = '#f8f5fa'
const amber = '#fff3d6'
const margin = 36
const width = 595.28 - 2 * margin

export function createBillPdf(bill: BillDocumentData) {
  const content: Content[] = [
    { canvas: [{ type: 'rect', x: 0, y: 0, w: width, h: 4, color: purple }], margin: [0, 0, 0, 18] },
    {
      columns: [
        { image: 'logo', width: 40 },
        { width: '*', stack: [
          { text: quoteIssuer.brand, fontSize: 17, bold: true },
          { text: quoteIssuer.company, bold: true },
          { text: quoteIssuer.billingAddress },
          { text: `GSTIN ${quoteIssuer.gstin}` },
          { text: quoteIssuer.email, link: `mailto:${quoteIssuer.email}`, color: purple },
        ] },
        { width: 148, alignment: 'right', stack: [
          { text: 'BILL', fontSize: 26, color: purple, bold: true },
          { text: bill.number, bold: true, fontSize: 12 },
          { text: formatISTDate(bill.issuedAt), color: muted },
        ] },
      ],
      columnGap: 10,
      margin: [0, 0, 0, 17],
    },
    {
      columns: [
        { width: '*', stack: [
          { text: 'BILL TO', style: 'label' },
          { text: wrapLongWords(bill.customer.name, 24), fontSize: 13, bold: true },
          ...quoteCustomerLines(bill.customer).map((text) => ({ text: wrapLongWords(text, 24) })),
        ] },
        { width: 186, layout: 'noBorders', table: { widths: ['*'], body: [[{
          fillColor: amber,
          margin: [10, 7, 10, 7],
          stack: [
            { text: 'AMOUNT PAYABLE', style: 'label' },
            { text: rupees(bill.totals.total), fontSize: 20, bold: true, color: purple },
            { text: bill.payment, color: muted, margin: [0, 4, 0, 0] },
          ],
        }]] } },
      ],
      columnGap: 16,
      margin: [0, 0, 0, 17],
    },
    billItemsTable(bill),
    {
      margin: [0, 15, 0, 0],
      columnGap: 20,
      columns: [
        { width: '*', stack: [
          { text: 'BILL REFERENCE', style: 'label' },
          { text: `Quotation ${bill.quoteNumber}` },
          { text: `Salesperson ${wrapLongWords(bill.salesperson, 20)}` },
        ] },
        { width: 213, unbreakable: true, layout: 'noBorders', table: {
          widths: ['*', 98],
          body: [
            ...quoteTotalsRows(bill.totals).map(([label, amount]): TableCell[] => [
              { text: label, color: muted }, { text: amount, alignment: 'right', bold: true },
            ]),
            [
              { text: 'Amount payable', color: '#ffffff', fillColor: purple, bold: true, margin: [4, 4, 0, 4] },
              { text: rupees(bill.totals.total), alignment: 'right', color: '#ffffff', fillColor: purple, bold: true, margin: [0, 4, 4, 4] },
            ],
          ],
        } },
      ],
    },
  ]
  if (bill.remarks) content.push({ stack: [{ text: 'NOTES', style: 'label' }, { text: wrapLongWords(bill.remarks, 48) }], margin: [0, 12, 0, 0] })

  const document: TDocumentDefinitions = {
    info: { title: `Bill ${bill.number}`, author: quoteIssuer.company },
    pageSize: 'A4',
    pageMargins: [margin, margin, margin, 48],
    defaultStyle: { font: 'Quote', fontSize: 9.5, color: '#291a2d', lineHeight: 1.1 },
    styles: { label: { fontSize: 8, color: purple, bold: true, margin: [0, 0, 0, 3] } },
    content,
    footer: (page, count) => ({
      margin: [margin, 10, margin, 0],
      stack: [
        { canvas: [{ type: 'line', x1: 0, x2: width, y1: 0, y2: 0, lineColor: rule, lineWidth: 0.8 }], margin: [0, 0, 0, 5] },
        { columns: [{ text: `${quoteIssuer.brand}  ·  ${bill.number}` }, { text: `Page ${page} of ${count}`, alignment: 'right' }], fontSize: 8, color: muted },
      ],
    }),
  }
  return createSalesPdf(document, bill.number)
}

function billItemsTable(bill: BillDocumentData): Content {
  const headings: TableCell[] = ['Item', ...billItemLabels].map((text, index) => ({
    text, alignment: index === 0 ? 'left' : 'right', color: '#ffffff', fillColor: purple, bold: true, fontSize: 8.5,
  }))
  const rows = bill.items.map((item, row): TableCell[] => {
    const line = billLine(item)
    const fillColor = row % 2 === 0 ? '#ffffff' : paper
    return [
      { fillColor, stack: [
        { text: wrapLongWords(item.name), bold: true },
        { text: wrapLongWords([line.description, line.discount].filter(Boolean).join(' · ')), color: muted, fontSize: 8 },
      ] },
      ...line.values.map((text, index): TableCell => ({ text: wrapLongWords(text), alignment: 'right', fillColor, bold: index === line.values.length - 1 })),
    ]
  })
  return {
    table: { widths: ['*', 51, 55, 69, 68, 79], headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, body: [headings, ...rows] },
    layout: {
      hLineWidth: (index) => index < 2 ? 0 : 0.5,
      hLineColor: () => rule,
      vLineWidth: () => 0,
      paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 7, paddingBottom: () => 7,
    },
  }
}
