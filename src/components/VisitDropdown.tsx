import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

export const visitControlClass = 'block min-h-12 w-full min-w-0 rounded-xl border border-border bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-muted/70 focus:border-brand disabled:bg-canvas disabled:text-muted'

type Option = { key: string; label: string; detail?: string; choose: () => void }

export function FieldLabel({ htmlFor, required, optional, children }: {
  htmlFor?: string; required?: boolean; optional?: boolean; children: ReactNode
}) {
  const text = <>{children}{required && <span className="text-brand" aria-hidden="true"> *</span>}{optional && <span className="font-medium text-muted"> (optional)</span>}</>
  return htmlFor
    ? <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-bold">{text}</label>
    : <p className="mb-1.5 text-sm font-bold">{text}</p>
}

export function DropdownField<T extends string>({ label, id, value, options, onChange, required }: {
  label: string; id: string; value: T | ''; options: readonly T[]; onChange: (value: T | '') => void; required?: boolean
}) {
  const choices: Option[] = options.map((option) => ({ key: option, label: option, choose: () => onChange(option) }))
  if (!required) choices.unshift({ key: '', label: 'Clear selection', choose: () => onChange('') })
  const menu = useOptionsMenu(id, choices)

  return (
    <div ref={menu.root} onBlur={menu.handleBlur} className="relative min-w-0">
      <FieldLabel htmlFor={id} required={required} optional={!required}>{label}</FieldLabel>
      <button
        id={id} type="button" role="combobox" aria-required={required} aria-expanded={menu.open}
        aria-controls={menu.open ? menu.listId : undefined} aria-activedescendant={menu.activeId}
        className={`form-choice ${visitControlClass} flex items-center justify-between gap-2 text-left`}
        onClick={menu.open ? menu.close : menu.show} onKeyDown={(event) => menu.handleKeys(event, false)}
      >
        <span className={`min-w-0 break-words ${value ? '' : 'text-muted'}`}>{value || 'Select an option'}</span>
        <Chevron open={menu.open} />
      </button>
      {menu.open && <OptionList menu={menu} options={choices} label={label} selected={value} />}
    </div>
  )
}

export function LookupField({ label, id, value, maxLength, placeholder, onChange, matches, disabled, emptyMessage }: {
  label: string; id: string; value: string; maxLength: number; placeholder: string; onChange: (value: string) => void
  matches: Option[]; disabled?: boolean; emptyMessage?: string
}) {
  const menu = useOptionsMenu(id, matches)
  const expanded = menu.open && (matches.length > 0 || Boolean(emptyMessage))

  return (
    <div ref={menu.root} onBlur={menu.handleBlur} className="relative min-w-0">
      <FieldLabel htmlFor={id} required>{label}</FieldLabel>
      <div className="relative">
        <input
          id={id} className={`form-choice ${visitControlClass} pr-10`} value={value} maxLength={maxLength} placeholder={placeholder}
          required disabled={disabled} autoComplete="off" role="combobox" aria-autocomplete="list"
          aria-expanded={expanded} aria-controls={expanded ? menu.listId : undefined} aria-activedescendant={menu.activeId}
          onFocus={menu.show} onClick={() => { if (!menu.open) menu.show() }}
          onChange={(event) => { onChange(event.target.value); menu.show() }}
          onKeyDown={(event) => menu.handleKeys(event, true)}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center"><Chevron open={expanded} /></span>
      </div>
      {expanded && <OptionList menu={menu} options={matches} label={label} selected={value} emptyMessage={emptyMessage} />}
    </div>
  )
}

function useOptionsMenu(id: string, options: Option[]) {
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(-1)
  const listId = `${id}-options`
  const activeId = open && options[index] ? `${listId}-${index}` : undefined

  useEffect(() => {
    if (!open) return
    function onOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onOutside)
    return () => document.removeEventListener('pointerdown', onOutside)
  }, [open])

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId])

  function close() {
    setOpen(false)
    setIndex(-1)
  }

  function show() {
    setIndex(-1)
    setOpen(true)
  }

  function choose(option: Option) {
    option.choose()
    close()
  }

  function handleKeys(event: KeyboardEvent<HTMLElement>, searchable: boolean) {
    if (event.key === 'Tab') {
      close()
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const forward = event.key === 'ArrowDown'
      setOpen(true)
      if (options.length) {
        setIndex((current) => !open || current < 0
          ? forward ? 0 : options.length - 1
          : (current + (forward ? 1 : -1) + options.length) % options.length)
      }
      return
    }
    if (!open) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    if (event.key === 'Enter' || (!searchable && event.key === ' ')) {
      event.preventDefault()
      if (options[index]) choose(options[index])
      else close()
    }
  }

  return {
    root, open, listId, activeId, index, close, show, choose, handleKeys,
    handleBlur: (event: React.FocusEvent<HTMLDivElement>) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close()
    },
  }
}

function OptionList({ menu, options, label, selected, emptyMessage }: {
  menu: ReturnType<typeof useOptionsMenu>; options: Option[]; label: string; selected: string; emptyMessage?: string
}) {
  return (
    <ul id={menu.listId} role="listbox" aria-label={`${label} options`}
      className="form-choice-menu absolute inset-x-0 z-20 mt-1 max-h-52 touch-pan-y overflow-y-auto overscroll-contain">
      {options.map((option, index) => (
        <li key={option.key} id={`${menu.listId}-${index}`} role="option" aria-selected={option.label === selected}
          className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm hover:bg-brand/5 ${index === menu.index || option.label === selected ? 'bg-brand/10 text-brand' : ''}`}
          onPointerDown={(event) => { if (event.pointerType === 'mouse') event.preventDefault() }} onClick={() => menu.choose(option)}
        >
          <span className="min-w-0">
            <span className="block break-words font-semibold">{option.label}</span>
            {option.detail && <span className="block break-words text-xs text-muted">{option.detail}</span>}
          </span>
          {option.label === selected && <span className="shrink-0 font-bold text-brand" aria-hidden="true">✓</span>}
        </li>
      ))}
      {options.length === 0 && <li role="option" aria-disabled="true" className="px-3 py-2.5 text-sm text-muted">{emptyMessage}</li>}
    </ul>
  )
}

function Chevron({ open }: { open: boolean }) {
  return <svg viewBox="0 0 20 20" aria-hidden="true" className={`size-4 shrink-0 text-brand ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
}
