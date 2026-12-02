import type { Order } from './types'

export type PrepSummary = {
  sandwiches: number
  /** Por paso del armado (Pan, Fiambre…), cada ingrediente con su cantidad. */
  groups: { name: string; items: { name: string; count: number }[] }[]
  /** Papas, bebidas y acompañamientos de combos. */
  extras: { name: string; count: number }[]
}

/** Suma lo que hay que preparar entre todos los pedidos: "Francés ×3, Árabe ×1". */
export function prepSummary(orders: Order[]): PrepSummary {
  let sandwiches = 0
  const groups = new Map<string, Map<string, number>>()
  const extras = new Map<string, number>()
  const add = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n)

  for (const o of orders) {
    for (const l of o.lines) {
      if (l.type === 'product') {
        add(extras, l.name, l.qty)
        continue
      }
      sandwiches += l.qty
      for (const opt of l.options) {
        if (!groups.has(opt.group)) groups.set(opt.group, new Map())
        add(groups.get(opt.group)!, opt.name, l.qty)
      }
      if (l.type === 'combo') for (const p of l.products) add(extras, p, l.qty)
    }
  }

  const sorted = (m: Map<string, number>) =>
    [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  return {
    sandwiches,
    groups: [...groups].map(([name, m]) => ({ name, items: sorted(m) })),
    extras: sorted(extras),
  }
}
