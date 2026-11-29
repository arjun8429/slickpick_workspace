import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { AppIcon } from './AppShell'
import { Button } from './Button'
import { visitControlClass } from './VisitDropdown'

export function VisitLocationDialog({ message, reason, onChange, onRetry, onCancel, onContinue }: {
  message: string
  reason: string
  onChange: (reason: string) => void
  onRetry: () => void
  onCancel: () => void
  onContinue: (reason: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const [invalid, setInvalid] = useState(false)
  const heading = useId()
  const description = useId()
  const reasonField = useId()
  const error = useId()

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => { element?.close() }
  }, [])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleaned = reason.trim()
    if (!cleaned) {
      setInvalid(true)
      textarea.current?.focus()
      return
    }
    onContinue(cleaned)
  }

  return (
    <dialog ref={dialog} aria-labelledby={heading} aria-describedby={description}
      onCancel={(event) => { event.preventDefault(); onCancel() }}
      className="fixed inset-x-0 bottom-0 top-auto mx-auto max-h-[calc(100dvh-1rem)] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-border bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-ink shadow-2xl backdrop:bg-brand-dark/50 sm:inset-y-0 sm:my-auto sm:w-[calc(100%-2rem)] sm:rounded-3xl sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={heading} className="text-xl font-extrabold tracking-tight">Save without location?</h2>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl bg-canvas text-brand"
          onClick={onCancel} aria-label="Close location popup"><AppIcon name="close" /></button>
      </div>
      <p id={description} className="mt-2 text-sm text-muted">{message}</p>
      <form className="mt-4 space-y-3" noValidate onSubmit={submit}>
        <div>
          <label htmlFor={reasonField} className="mb-1.5 block text-sm font-bold">Reason for no location <span className="text-brand" aria-hidden="true">*</span></label>
          <textarea ref={textarea} id={reasonField} className={`${visitControlClass} resize-y`} rows={3} required maxLength={500}
            aria-invalid={invalid || undefined} aria-describedby={invalid ? error : undefined} placeholder="Enter the reason"
            value={reason} onChange={(event) => { onChange(event.target.value); setInvalid(false) }} />
          {invalid && <p id={error} role="alert" className="mt-1.5 text-sm font-semibold text-red-800">Enter a reason to save without location.</p>}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="order-2 min-h-12 rounded-xl border border-border bg-white px-4 text-sm font-bold text-brand hover:bg-brand/5 sm:order-1"
            onClick={onRetry}>Retry GPS</button>
          <Button type="submit" className="order-1 sm:order-2">Continue without location</Button>
        </div>
      </form>
    </dialog>
  )
}
