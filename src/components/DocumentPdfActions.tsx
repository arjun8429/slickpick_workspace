import { useEffect, useState } from 'react'
import { AppIcon } from './AppShell'
import type { BillDocumentData } from '../lib/billDocument'
import type { QuoteDocumentData } from '../lib/quoteDocument'

type PdfDocument = QuoteDocumentData | BillDocumentData
type PreparedPdf = { document: PdfDocument; file: File; url: string }

const action = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-brand/25 bg-white px-2.5 text-sm font-bold text-brand hover:bg-brand/5 disabled:opacity-50 sm:px-3'

export function DocumentPdfActions({ document }: { document: PdfDocument }) {
  const [prepared, setPrepared] = useState<PreparedPdf | null>(null)
  const [failedDocument, setFailedDocument] = useState<PdfDocument | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [sharing, setSharing] = useState(false)
  const [shareMessage, setShareMessage] = useState('')
  const pdf = prepared?.document === document ? prepared : null
  const failed = failedDocument === document
  const isBill = 'issuedAt' in document
  const downloadLabel = isBill ? 'Download bill' : 'Download PDF'
  const shareLabel = isBill ? 'Share bill' : 'Share PDF'

  useEffect(() => {
    let active = true
    let url: string | undefined

    async function prepare() {
      try {
        const file = 'issuedAt' in document
          ? await (await import('../lib/billPdf')).createBillPdf(document)
          : await (await import('../lib/quotePdf')).createQuotePdf(document)
        if (!active) return
        url = URL.createObjectURL(file)
        setPrepared({ document, file, url })
      } catch {
        if (active) setFailedDocument(document)
      }
    }

    void prepare()
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [document, attempt])

  async function share() {
    if (!pdf || sharing) return
    const files = [pdf.file]
    setSharing(true)
    setShareMessage('')
    try {
      if (navigator.share && navigator.canShare?.({ files })) {
        await navigator.share({ files, title: `${isBill ? 'Bill' : 'Quotation'} ${document.number}` })
      } else {
        setShareMessage(`This browser cannot share PDF files. Use ${downloadLabel}.`)
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShareMessage(`Could not share the file. Use ${downloadLabel}.`)
    } finally {
      setSharing(false)
    }
  }

  return (
    <div className="min-w-0">
      <div className="grid grid-cols-2 gap-2 sm:flex" aria-label="PDF actions" role="group" aria-busy={!pdf && !failed}>
        {pdf ? (
          <a className={action} download={pdf.file.name} href={pdf.url}>
            <AppIcon name="download" className="size-4 shrink-0" />{downloadLabel}
          </a>
        ) : (
          <button type="button" className={action} disabled><AppIcon name="download" className="size-4 shrink-0" />{downloadLabel}</button>
        )}
        <button type="button" className={action} disabled={!pdf || sharing} onClick={() => void share()}>
          <AppIcon name="share" className="size-4 shrink-0" />{sharing ? 'Sharing…' : shareLabel}
        </button>
      </div>
      {failed ? (
        <p role="alert" className="mt-1 text-sm text-red-900">Could not prepare the PDF.{' '}
          <button type="button" className="min-h-8 font-bold underline" onClick={() => { setFailedDocument(null); setAttempt((value) => value + 1) }}>Try again</button>
        </p>
      ) : shareMessage && <p role="status" className="mt-1 text-sm text-muted">{shareMessage}</p>}
    </div>
  )
}
