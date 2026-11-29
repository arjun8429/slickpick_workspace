import {
  quoteCustomerLines, quoteIssuer, quoteItemLabels, quoteLine, quoteTerms, quoteTotalsRows,
  type QuoteDocumentData, type QuoteTotalsValue,
} from '../../lib/quoteDocument'
import { rupees } from '../../lib/quotePricing'

export function QuoteTotals({ totals }: { totals: QuoteTotalsValue }) {
  return (
    <dl className="space-y-2 text-sm tabular-nums">
      {quoteTotalsRows(totals).map(([label, amount]) => (
        <div key={label} className="flex justify-between gap-3">
          <dt className="text-muted">{label}</dt><dd className="text-right font-semibold [overflow-wrap:anywhere]">{amount}</dd>
        </div>
      ))}
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 border-t border-border pt-3">
        <dt className="font-bold">Quotation total</dt>
        <dd className="text-2xl font-black tracking-tight text-brand [overflow-wrap:anywhere]">{rupees(totals.total)}</dd>
      </div>
    </dl>
  )
}

export function QuoteDocument(quote: QuoteDocumentData) {
  const { number, customer, remarks, items, totals } = quote
  const terms = quoteTerms(quote)
  const billingLines = quoteCustomerLines(customer)

  return (
    <article className="quote-document overflow-hidden rounded-3xl border border-border bg-white shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-b-4 border-accent bg-brand-dark p-4 text-white sm:p-7">
        <div className="flex min-w-0 items-center gap-3">
          <img src={quoteIssuer.logo} className="size-12 shrink-0 rounded-xl object-cover" alt="" />
          <div className="min-w-0">
            <p className="text-xl font-black leading-tight">{quoteIssuer.brand}</p>
            <p className="text-sm text-white/80">{quoteIssuer.company}</p>
          </div>
        </div>
        <div className="min-w-0 sm:text-right">
          <h2 className="text-2xl font-black leading-tight tracking-tight">Quotation</h2>
          <p className="mt-0.5 text-sm font-semibold text-accent-soft [overflow-wrap:anywhere]">{number}</p>
        </div>
      </header>

      <div className="space-y-5 p-4 sm:space-y-6 sm:p-7">
        <div className="grid gap-3 sm:grid-cols-2">
          <section className="min-w-0 rounded-2xl border border-border p-3.5 text-sm leading-relaxed [overflow-wrap:anywhere] sm:p-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-brand">Billing details</h3>
            <address className="mt-1.5 not-italic">
              <p>{quoteIssuer.billingAddress}</p>
              <p>GSTIN <span className="font-semibold">{quoteIssuer.gstin}</span></p>
              <a className="font-semibold text-brand underline-offset-2 hover:underline" href={`mailto:${quoteIssuer.email}`}>{quoteIssuer.email}</a>
            </address>
          </section>
          <section className="min-w-0 rounded-2xl border border-border p-3.5 text-sm leading-relaxed [overflow-wrap:anywhere] sm:p-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-brand">Prepared for</h3>
            <p className="mt-1.5 text-base font-extrabold">{customer.name}</p>
            {billingLines.map((line, index) => <p key={index}>{line}</p>)}
          </section>
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-3 rounded-2xl bg-canvas p-3.5 text-sm sm:gap-x-5 sm:p-4 lg:grid-cols-4">
          {terms.map(([label, value]) => (
            <div key={label} className="min-w-0 [overflow-wrap:anywhere]">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-0.5 font-semibold">{value}</dd>
            </div>
          ))}
        </dl>

        <section aria-label="Quoted products">
          <h3 className="mb-2 text-sm font-extrabold">Products</h3>
          <table role="table" aria-label="Quoted products" className="quote-items block w-full text-left text-sm tabular-nums md:table">
            <thead role="rowgroup" className="hidden bg-canvas text-xs text-muted md:table-header-group">
              <tr role="row" className="md:table-row">
                {['Product', ...quoteItemLabels].map((label) => (
                  <th key={label} role="columnheader" scope="col" className="px-2 py-2.5 first:rounded-l-lg first:pl-3 not-first:text-right last:rounded-r-lg last:pr-3">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup" className="grid gap-2 md:table-row-group">
              {items.map((item) => {
                const line = quoteLine(item)
                return (
                  <tr key={item.product_id} role="row"
                    className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-border p-3 md:table-row md:rounded-none md:border-x-0 md:border-t-0 md:p-0">
                    <th role="rowheader" scope="row" className="col-span-2 min-w-0 text-left align-top [overflow-wrap:anywhere] md:py-3 md:pl-3 md:pr-2">
                      {item.name}<span className="block text-xs font-normal text-muted">{line.description}</span>
                    </th>
                    {line.values.map((value, index) => (
                      <td key={quoteItemLabels[index]} role="cell"
                        className="min-w-0 align-top [overflow-wrap:anywhere] last:col-span-2 last:flex last:justify-between last:gap-2 last:border-t last:border-border last:pt-2 last:font-extrabold last:text-brand md:px-2 md:py-3 md:text-right md:last:table-cell md:last:border-0 md:last:pr-3 md:last:pt-3">
                        <span className="block text-xs font-normal text-muted md:hidden">{quoteItemLabels[index]}</span>
                        <span>{value}</span>
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>

        <div className="quote-totals grid gap-4 sm:grid-cols-2 sm:items-start">
          {remarks && (
            <section className="min-w-0">
              <h3 className="mb-1 text-sm font-bold">Remarks</h3>
              <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{remarks}</p>
            </section>
          )}
          <div className="min-w-0 rounded-2xl bg-canvas p-3.5 sm:col-start-2 sm:p-4">
            <QuoteTotals totals={totals} />
          </div>
        </div>
      </div>
    </article>
  )
}
