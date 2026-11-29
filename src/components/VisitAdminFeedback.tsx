import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'react-router'
import { formatISTDate, formatISTTime } from '../lib/dateTime'
import { isVisitNotesSetupMissing, visitAdminNotesQuery, visitNoteKinds, visitNotesSetupMessage, type VisitReference } from '../lib/visitAdminNotes'
import { supabase, type VisitNoteKind } from '../lib/supabaseClient'
import { AppIcon } from './AppShell'
import { Button } from './Button'

type VisitTarget = VisitReference & { shop: string }
const maxNoteLength = 1000

export function AdminVisitActions({ visit }: { visit: VisitTarget }) {
  const [kind, setKind] = useState<VisitNoteKind | null>(null)
  const [sent, setSent] = useState<VisitNoteKind | null>(null)
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {(['ticket', 'follow_up'] as const).map((action) => {
          const item = visitNoteKinds[action]
          return (
            <button key={action} type="button" aria-label={`${item.action} for ${visit.shop}`} title={item.action}
              className={`relative z-10 grid size-11 place-items-center rounded-xl border ${action === 'ticket'
                ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                : 'border-brand/20 bg-brand/5 text-brand hover:bg-brand/10'}`}
              onClick={() => { setSent(null); setKind(action) }}>
              <AppIcon name={item.icon} />
            </button>
          )
        })}
      </div>
      {sent && <p role="status" className="mt-1 text-xs font-semibold text-emerald-800">{visitNoteKinds[sent].label} sent.</p>}
      {kind && <VisitNoteDialog visit={visit} kind={kind} onClose={() => setKind(null)} onSent={() => {
        setSent(kind)
        setKind(null)
      }} />}
    </div>
  )
}

function VisitNoteDialog({ visit, kind, onClose, onSent }: {
  visit: VisitTarget; kind: VisitNoteKind; onClose: () => void; onSent: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const field = useId()
  const [message, setMessage] = useState('')
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const queryClient = useQueryClient()
  const item = visitNoteKinds[kind]
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: async (note: string) => {
      if (!supabase || !navigator.onLine) throw new Error('offline')
      const { error } = await supabase.rpc('add_visit_admin_note', {
        p_id: requestId, p_source: visit.source, p_visit_id: visit.id, p_visit_user_id: visit.user_id, p_kind: kind, p_message: note,
      })
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['visit-admin-notes'] })
      void queryClient.invalidateQueries({ queryKey: ['visit-note-flags'] })
      onSent()
    },
  })

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => { element?.close() }
  }, [])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleaned = message.trim()
    if (cleaned && !mutation.isPending) mutation.mutate(cleaned)
  }

  return (
    <dialog ref={dialog} aria-labelledby={heading}
      onCancel={(event) => { event.preventDefault(); if (!mutation.isPending) onClose() }}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl border border-border bg-white p-5 text-ink shadow-xl backdrop:bg-brand-dark/50 sm:p-6">
      <h2 id={heading} className="text-xl font-extrabold">{item.action}</h2>
      <p className="mt-1 break-words text-sm text-muted">{visit.shop} · Visible to the salesperson who recorded this visit.</p>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <div>
          <label htmlFor={field} className="mb-1.5 block text-sm font-bold">{kind === 'ticket' ? 'Ticket details' : 'Follow-up instructions'}</label>
          <textarea id={field} autoFocus required rows={4} maxLength={maxNoteLength} value={message} disabled={mutation.isPending}
            className="block w-full resize-y rounded-xl border border-border px-3 py-2.5 text-base"
            onChange={(event) => {
              setMessage(event.target.value)
              if (mutation.isError) { setRequestId(crypto.randomUUID()); mutation.reset() }
            }} />
        </div>
        {mutation.isError && (
          <p role="alert" className="text-sm text-red-900">
            {isVisitNotesSetupMissing(mutation.error) ? visitNotesSetupMessage
              : 'Could not send the note. Your text is still here.'}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={mutation.isPending} onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!message.trim() || mutation.isPending}>{mutation.isPending ? 'Sending…' : `Send ${item.label.toLowerCase()}`}</Button>
        </div>
      </form>
    </dialog>
  )
}

export function VisitAdminFeedback({ viewerId, visit, admin = false }: { viewerId: string; visit: VisitReference; admin?: boolean }) {
  const notes = useQuery(visitAdminNotesQuery(viewerId, visit))
  const panel = useRef<HTMLElement>(null)
  const { hash } = useLocation()
  useEffect(() => {
    if (hash === '#admin-feedback' && notes.isSuccess) panel.current?.scrollIntoView({ block: 'start' })
  }, [hash, notes.isSuccess])
  const setupMissing = notes.isError && isVisitNotesSetupMissing(notes.error)
  if (!admin && (setupMissing || notes.isPending || (notes.data?.length === 0 && !notes.isError))) return null

  return (
    <section ref={panel} id="admin-feedback" className="mt-4 scroll-mt-24 rounded-3xl border border-border bg-white p-5 shadow-card sm:p-6" aria-label="Admin feedback">
      <h2 className="text-lg font-extrabold">Admin feedback</h2>
      {notes.isPending && <p role="status" className="mt-2 text-sm text-muted">Loading feedback…</p>}
      {notes.isError && (
        <p role="alert" className="mt-2 text-sm text-red-900">
          {setupMissing ? visitNotesSetupMessage : 'Could not load feedback.'}{' '}
          <button type="button" className="font-bold underline" onClick={() => void notes.refetch()}>Try again</button>
        </p>
      )}
      {notes.data?.length === 0 && <p className="mt-2 text-sm text-muted">No tickets or follow-up requests yet.</p>}
      {Boolean(notes.data?.length) && (
        <ul className="mt-3 space-y-2">
          {notes.data?.map((note) => {
            const item = visitNoteKinds[note.kind]
            return (
              <li key={note.id} className="rounded-2xl border border-border bg-canvas p-3">
                <p className="flex items-center gap-2 text-sm font-bold text-brand"><AppIcon name={item.icon} className="size-4" />{item.label}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm">{note.message}</p>
                <p className="mt-2 text-xs text-muted">{note.author_name} · {formatISTDate(note.created_at)} · {formatISTTime(note.created_at)} IST</p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
