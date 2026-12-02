import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import type { Cook, Order } from '../lib/types'
import { sandwichCount } from '../lib/pricing'
import { Icon } from './ui'

/**
 * "¿A quién se lo pasás?": botones grandes, uno por persona, con cuántos
 * sánguches tiene cada uno. Un toque y listo (después se puede deshacer).
 */
export default function PassSheet({ order, cooks, loads, tablet, onPick, onClose }: {
  order: Order
  cooks: Cook[]
  /** Sánguches pendientes por persona (id → cantidad). */
  loads: Map<string, number>
  tablet: boolean
  onPick: (cookId: string | null) => void
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])

  // Primero los que están en turno; entre ellos, el más libre arriba.
  const people = [...cooks].sort((a, b) => Number(b.active) - Number(a.active) || (loads.get(a.id) ?? 0) - (loads.get(b.id) ?? 0))
  const freest = people.find((c) => c.active && c.id !== order.cookId)
  const mine = sandwichCount(order.lines)

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal aria-labelledby="pass-title">
      <div className="animate-fade absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="animate-sheet relative w-full max-w-xl rounded-t-3xl bg-paper p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-ink shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-muted">
              Pedido <span className="tabular-nums">#{order.number}</span> · {order.customerName} · {mine} {mine === 1 ? 'sánguche' : 'sánguches'}
            </p>
            <h2 id="pass-title" className={`font-display font-bold ${tablet ? 'text-3xl' : 'text-2xl'}`}>¿A quién se lo pasás?</h2>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 text-muted hover:bg-ink/5 hover:text-ink" aria-label="Cerrar">
            <Icon name="x" className="size-6" />
          </button>
        </div>

        <ul className={`mt-4 grid gap-2 ${people.length > 3 ? 'sm:grid-cols-2' : ''}`}>
          {people.map((c) => {
            const current = c.id === order.cookId
            const load = loads.get(c.id) ?? 0
            return (
              <li key={c.id}>
                <button
                  disabled={current}
                  onClick={() => onPick(c.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-4 text-left ring-1 transition active:scale-[.98] disabled:cursor-default ${tablet ? 'py-4' : 'py-3'} ${
                    current ? 'bg-ink/5 ring-line' : c.active ? 'bg-card ring-line hover:ring-ink' : 'bg-card/60 ring-line hover:ring-muted'
                  }`}
                >
                  <span className={`grid shrink-0 place-items-center rounded-full font-display font-extrabold ${tablet ? 'size-14 text-2xl' : 'size-11 text-xl'} ${c.active ? 'bg-cheese text-ink' : 'bg-line text-muted'}`}>
                    {c.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate font-bold ${tablet ? 'text-2xl' : 'text-lg'}`}>{c.name}</span>
                    <span className="block text-sm text-muted">
                      {current ? 'Lo tiene ahora' : !c.active ? 'Fuera de turno' : load === 0 ? 'Libre' : `${load} ${load === 1 ? 'sánguche pendiente' : 'sánguches pendientes'}`}
                    </span>
                  </span>
                  {freest?.id === c.id && !current && (
                    <span className="shrink-0 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white">Más libre</span>
                  )}
                  {current && <Icon name="check" className="size-5 shrink-0 text-muted" />}
                </button>
              </li>
            )
          })}
        </ul>

        {cooks.length === 0 && <p className="mt-4 text-center text-muted">No hay personas cargadas. Agregalas en Panel → Equipo.</p>}

        {order.cookId && (
          <button onClick={() => onPick(null)} className="mt-3 w-full rounded-2xl py-3 text-sm font-semibold text-muted underline-offset-4 hover:text-ink hover:underline">
            Dejarlo sin asignar (que lo tome cualquiera)
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}
