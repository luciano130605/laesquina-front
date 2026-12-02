import type { OrderLine } from '../lib/types'
import { formatPrice } from '../lib/format'

export const lineTitle = (l: OrderLine) =>
  l.type === 'product' ? l.name : l.type === 'combo' ? l.name : l.preset ?? 'Sánguche armado'

/** Ingredientes en una línea: "Francés · Jamón cocido · Tybo". */
export const ingredientsText = (l: OrderLine) =>
  l.type === 'sandwich'
    ? l.options.map((o) => o.name).join(' · ')
    : l.type === 'combo'
      ? [`${l.preset}: ${l.options.map((o) => o.name).join(' · ')}`, ...l.products].join(' + ')
      : ''

export function OrderLines({ lines, showPrices = true }: { lines: OrderLine[]; showPrices?: boolean }) {
  return (
    <ul className="space-y-3">
      {lines.map((l, i) => (
        <li key={i} className="flex gap-3">
          <div className="min-w-0 flex-1">
            {l.who && <p className="text-xs font-bold uppercase tracking-wide text-[var(--accent)]">Para {l.who}</p>}
            <p className="font-semibold leading-snug">
              {l.type === 'product' && l.qty > 1 && <span className="tabular-nums">{l.qty} × </span>}
              {lineTitle(l)}
            </p>
            {l.type !== 'product' && <p className="mt-0.5 text-sm leading-snug text-muted">{ingredientsText(l)}</p>}
          </div>
          {showPrices && <span className="shrink-0 font-semibold tabular-nums">{formatPrice(l.price)}</span>}
        </li>
      ))}
    </ul>
  )
}
