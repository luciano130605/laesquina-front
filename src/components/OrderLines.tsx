import type { Order, OrderLine } from '../lib/types'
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

/** Agrupa los productos de cada persona, respetando el orden en que aparecen. */
export function groupOrderLines(lines: OrderLine[]) {
  const groups = new Map<string, OrderLine[]>()
  for (const line of lines) {
    const who = line.who || ''
    const items = groups.get(who) ?? []
    items.push(line)
    groups.set(who, items)
  }
  return [...groups].map(([who, items]) => ({ who, items }))
}

export function OrderLines({ lines, showPrices = true }: { lines: OrderLine[]; showPrices?: boolean }) {
  return (
    <div className="space-y-4">
      {groupOrderLines(lines).map(({ who, items }) => (
        <div key={who}>
          {who && <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--accent)]">Para {who}</p>}
          <ul className="space-y-3">
            {items.map((l, i) => (
              <li key={i} className="flex gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">
                    {l.type === 'product' && l.qty > 1 && <span className="tabular-nums">{l.qty} × </span>}
                    {lineTitle(l)}
                    {l.type !== 'product' && l.reward && (
                      <span className="ml-1.5 inline-block rounded-full bg-[var(--accent)] px-2 py-0.5 align-middle text-[0.65rem] font-extrabold tracking-wide text-[var(--on-accent)] uppercase">Premio</span>
                    )}
                  </p>
                  {l.type !== 'product' && <p className="mt-0.5 text-sm leading-snug text-muted">{ingredientsText(l)}</p>}
                </div>
                {showPrices && <span className="shrink-0 font-semibold tabular-nums">{formatPrice(l.price)}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

/** Premio y promos del pedido (si tuvo): "Subtotal", y cada descuento en negativo. */
export function Discounts({ order }: { order: Pick<Order, 'discounts' | 'subtotal'> }) {
  if (!order.discounts?.length) return null
  return (
    <div className="mt-3 space-y-1 border-t border-dashed border-line pt-3 text-sm">
      {order.subtotal != null && (
        <p className="flex justify-between text-muted"><span>Subtotal</span><span className="tabular-nums">{formatPrice(order.subtotal)}</span></p>
      )}
      {order.discounts.map((d) => (
        <p key={d.label} className="flex justify-between font-semibold text-[var(--accent)]">
          <span>{d.label}</span><span className="tabular-nums">− {formatPrice(d.amount)}</span>
        </p>
      ))}
    </div>
  )
}
