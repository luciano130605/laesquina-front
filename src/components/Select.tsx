import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './ui'

/**
 * Selector propio (reemplaza al <select> del navegador, que en cada sistema se ve distinto).
 * Se maneja con mouse, dedo y teclado (flechas, Enter, Escape, letras).
 */
export type SelectOption<T extends string | number> = {
  value: T
  label: string
  hint?: ReactNode
  disabled?: boolean
}

type Props<T extends string | number> = {
  value: T
  options: SelectOption<T>[]
  onChange: (v: T) => void
  label: string
  /** Estilo del botón: claro (panel) u oscuro (cocina). */
  tone?: 'light' | 'dark'
  size?: 'sm' | 'md'
  className?: string
  /** Texto cuando todavía no se eligió nada. */
  placeholder?: string
  /** Para listas largas (horarios): la lista se abre más alta. */
  tall?: boolean
}

export default function Select<T extends string | number>({ value, options, onChange, label, tone = 'light', size = 'md', className = '', placeholder, tall = false }: Props<T>) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean; maxH: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const id = useId()
  const current = options.find((o) => o.value === value)

  function openList() {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }

  // La lista se abre debajo del botón (o arriba si no entra) y sigue al botón si hay scroll.
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const r = btn.current!.getBoundingClientRect()
      // Alto visible de verdad (en el celu, sin la barra del navegador ni el teclado).
      const vh = window.visualViewport?.height ?? innerHeight
      const ideal = Math.min(tall ? 420 : 320, options.length * 48 + 12)
      const below = vh - r.bottom - 12
      const above = r.top - 12
      // Abajo si entra; si no, arriba si entra; si no, del lado con más lugar y achicada,
      // así la última opción siempre se puede ver y elegir.
      const up = below < ideal && (above >= ideal || above > below)
      const maxH = Math.max(120, Math.min(ideal, up ? above : below))
      setPos({ left: r.left, top: up ? r.top - maxH - 6 : r.bottom + 6, width: Math.max(r.width, 200), up, maxH })
    }
    place()
    addEventListener('resize', place)
    addEventListener('scroll', place, true)
    return () => { removeEventListener('resize', place); removeEventListener('scroll', place, true) }
  }, [open, options.length])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!list.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false)
    }
    addEventListener('pointerdown', onDown)
    return () => removeEventListener('pointerdown', onDown)
  }, [open])

  // Al abrir, la lista arranca mostrando lo elegido (en el medio); después sigue a las flechas.
  const placed = !!pos
  const centered = useRef(false)
  useEffect(() => {
    if (!open) { centered.current = false; return }
    const el = list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)
    if (!el) return
    el.scrollIntoView({ block: centered.current ? 'nearest' : 'center' })
    centered.current = true
  }, [open, active, placed])

  function pick(i: number) {
    const o = options[i]
    if (!o || o.disabled) return
    onChange(o.value)
    setOpen(false)
    btn.current?.focus()
  }

  function move(dir: 1 | -1) {
    let i = active
    for (let n = 0; n < options.length; n++) {
      i = (i + dir + options.length) % options.length
      if (!options[i].disabled) break
    }
    setActive(i)
  }

  function onKey(e: KeyboardEvent) {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openList() }
      return
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active) }
    else if (e.key === 'Escape') {
      // Cierra solo la lista, no la ventana en la que está el selector.
      e.stopPropagation()
      setOpen(false)
    } else if (e.key === 'Tab') setOpen(false)
    else if (e.key.length === 1) {
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()))
      if (i >= 0) setActive(i)
    }
  }

  const dark = tone === 'dark'
  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`${label}: ${current?.label ?? ''}`}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKey}
        className={`flex items-center justify-between gap-2 rounded-xl text-left font-semibold transition ${
          size === 'sm' ? 'px-2.5 py-1.5 text-sm' : 'px-3.5 py-2.5 text-[15px]'
        } ${dark ? 'bg-white/10 text-white ring-1 ring-white/15 hover:bg-white/15' : 'bg-card text-ink ring-1 ring-line hover:ring-muted/60'} ${open ? (dark ? 'ring-white/40' : 'ring-ink') : ''} ${className}`}
      >
        <span className={`truncate ${current ? '' : dark ? 'text-white/50' : 'text-muted'}`}>{current?.label ?? placeholder ?? '—'}</span>
        <Icon name="down" className={`size-4 shrink-0 transition ${open ? 'rotate-180' : ''} ${dark ? 'text-white/60' : 'text-muted'}`} />
      </button>
      {open && pos && createPortal(
        <ul
          ref={list}
          id={id}
          role="listbox"
          aria-label={label}
          style={{ left: Math.min(pos.left, innerWidth - pos.width - 8), top: pos.top, width: pos.width, maxHeight: pos.maxH }}
          className={`fixed z-[80] overflow-y-auto overscroll-contain rounded-2xl bg-card p-1.5 text-ink shadow-2xl ring-1 ring-line ${pos.up ? 'origin-bottom' : 'origin-top'} animate-pop-in`}
        >
          {options.map((o, i) => {
            const selected = o.value === value
            return (
              <li
                key={String(o.value)}
                data-i={i}
                role="option"
                aria-selected={selected}
                aria-disabled={o.disabled}
                onPointerEnter={() => !o.disabled && setActive(i)}
                onClick={() => pick(i)}
                className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 aria-disabled:cursor-not-allowed aria-disabled:opacity-40 ${i === active ? 'bg-ink/[.06]' : ''}`}
              >
                <span className="min-w-0 flex-1">
                  <span className={`block truncate ${selected ? 'font-bold' : 'font-medium'}`}>{o.label}</span>
                  {o.hint && <span className="block truncate text-xs text-muted">{o.hint}</span>}
                </span>
                {selected && <Icon name="check" className="size-4 shrink-0" strokeWidth={2.6} />}
              </li>
            )
          })}
        </ul>,
        document.body,
      )}
    </>
  )
}
