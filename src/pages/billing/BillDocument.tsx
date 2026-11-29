import { billItemLabels, billLine, type BillDocumentData } from '../../lib/billDocument'
import { formatISTDate } from '../../lib/dateTime'
import { quoteCustomerLines, quoteIssuer, quoteTotalsRows } from '../../lib/quoteDocument'
import { rupees } from '../../lib/quotePricing'

const label = 'text-xs font-bold uppercase tracking-wider text-brand'
const wrap = 'min-w-0 [overflow-wrap:anywhere]'

export function BillDocument({ bill }: { bill: BillDocumentData }) {
  const payable = rupees(bill.totals.total)
  return (
    <article className="quote-document overflow-hidden rounded-2xl border-x border-b border-t-4 border-border border-t-brand bg-white shadow-card">
      <header className="flex flex-wrap justify-between gap-4 border-b border-border p-4 sm:p-7">
        <div className={`flex items-start gap-3 ${wrap}`}>
          <img src={quoteIssuer.logo} className="size-11 shrink-0 rounded-lg object-cover sm:size-14" alt="" />
          <div className={`text-sm leading-relaxed ${wrap}`}>
            <p className="text-lg font-extrabold leading-tight sm:text-xl">{quoteIssuer.brand}</p>
            <address className="mt-1 not-italic text-muted">
              <p className="font-semibold text-ink">{quoteIssuer.company}</p>
              <p>{quoteIssuer.billingAddress}</p>
              <p>GSTIN {quoteIssuer.gstin}</p>
              <a href={`mailto:${quoteIssuer.email}`} className="font-semibold text-brand hover:underline">{quoteIssuer.email}</a>
            </address>
          </div>
        </div>
        <div className={`${wrap} sm:text-right`}>
          <h2 className="text-3xl font-black uppercase leading-tight tracking-tight text-brand">Bill</h2>
          <p className="mt-1 font-bold tabular-nums">{bill.number}</p>
          <p className="mt-0.5 text-sm text-muted">{formatISTDate(bill.issuedAt)}</p>
        </div>
      </header>

      <div className="space-y-5 p-4 sm:space-y-6 sm:p-7">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]">
          <section className={`${wrap} rounded-xl border border-border p-3.5 text-sm leading-relaxed sm:p-4`}>
            <h3 className={label}>Bill to</h3>
            <p className="mt-1 text-base font-extrabold">{bill.customer.name}</p>
            {quoteCustomerLines(bill.customer).map((line, index) => <p className="text-muted" key={index}>{line}</p>)}
          </section>
          <dl className={`${wrap} rounded-xl bg-amber-50 p-3.5 sm:p-4`}>
            <div>
              <dt className={label}>Amount payable</dt>
              <dd className="mt-1 text-2xl font-black tabular-nums text-brand sm:text-3xl">{payable}</dd>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-2 text-sm">
              <dt className="text-muted">Payment terms</dt><dd className="font-semibold">{bill.payment}</dd>
            </div>
          </dl>
        </div>

        <table role="table" aria-label="Billed items" className="block w-full text-left text-sm tabular-nums md:table">
          <thead role="rowgroup" className="hidden bg-brand-dark text-xs text-white md:table-header-group">
            <tr role="row">
              {['Item', ...billItemLabels].map((item) => <th key={item} scope="col" className="px-2 py-2.5 first:rounded-l-lg first:pl-3 not-first:text-right last:rounded-r-lg last:pr-3">{item}</th>)}
            </tr>
          </thead>
          <tbody role="rowgroup" className="grid gap-2 md:table-row-group">
            {bill.items.map((item) => {
              const line = billLine(item)
              return (
                <tr key={item.product_id} role="row" className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-border p-3 even:bg-canvas md:table-row md:rounded-none md:border-x-0 md:border-t-0 md:p-0">
                  <th role="rowheader" scope="row" className={`${wrap} col-span-2 align-top md:py-3 md:pl-3 md:pr-2`}>
                    {item.name}<span className="block text-xs font-normal text-muted">{[line.description, line.discount].filter(Boolean).join(' · ')}</span>
                  </th>
                  {line.values.map((value, index) => (
                    <td key={billItemLabels[index]} role="cell" className={`${wrap} align-top last:col-span-2 last:flex last:justify-between last:gap-2 last:border-t last:border-border last:pt-2 last:font-extrabold last:text-brand md:px-2 md:py-3 md:text-right md:last:table-cell md:last:border-0 md:last:pr-3 md:last:pt-3`}>
                      <span className="block text-xs font-normal text-muted md:hidden">{billItemLabels[index]}</span>
                      <span>{value}</span>
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>

        <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] sm:items-start">
          <div className={`${wrap} space-y-3 text-sm`}>
            <div>
              <p className={label}>Bill reference</p>
              <p className="mt-1">Quotation <span className="font-semibold">{bill.quoteNumber}</span></p>
              <p className="text-muted">Salesperson {bill.salesperson}</p>
            </div>
            {bill.remarks && <section><h3 className={label}>Notes</h3><p className="mt-1 whitespace-pre-wrap">{bill.remarks}</p></section>}
          </div>
          <dl className={`${wrap} overflow-hidden rounded-xl border border-border text-sm tabular-nums`}>
            {quoteTotalsRows(bill.totals).map(([key, amount]) => (
              <div key={key} className="flex justify-between gap-2 border-b border-border px-3 py-2">
                <dt className="text-muted">{key}</dt><dd className="text-right font-semibold">{amount}</dd>
              </div>
            ))}
            <div className="flex flex-wrap justify-between gap-x-2 bg-brand-dark px-3 py-2.5 font-bold text-white">
              <dt>Amount payable</dt><dd className="text-right">{payable}</dd>
            </div>
          </dl>
        </div>
      </div>
    </article>
  )
}
