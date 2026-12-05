import type { CartLine, Catalog, OrderLine } from './types'

/** Dónde "Mis pedidos" deja un pedido viejo para volver a pedirlo (lo levanta Pedir con ?repetir=1). */
export const REORDER_KEY = 'la-esquina:repetir'

/**
 * Pasa un pedido guardado (con nombres) a un carrito (con ids del menú de hoy).
 * Lo que ya no existe en el menú queda afuera; Pedir avisa qué faltó.
 */
export function orderToCart(catalog: Catalog, lines: OrderLine[]): { lines: CartLine[]; gone: string[] } {
  const out: CartLine[] = []
  const gone: string[] = []
  const optionIds = (opts: { group: string; name: string }[]) => {
    const ids: string[] = []
    for (const o of opts) {
      const g = catalog.groups.find((x) => x.name === o.group)
      const opt = catalog.options.find((x) => x.name === o.name && (!g || x.groupId === g.id))
      if (!opt) return null
      ids.push(opt.id)
    }
    return ids
  }
  for (const l of lines) {
    const key = Math.random().toString(36).slice(2)
    if (l.type === 'product') {
      const p = catalog.products.find((x) => x.name === l.name)
      if (p) out.push({ type: 'product', key, productId: p.id, qty: l.qty })
      else gone.push(l.name)
    } else if (l.type === 'combo') {
      const c = catalog.combos.find((x) => x.name === l.name)
      const ids = optionIds(l.options)
      const products = l.products.map((n) => catalog.products.find((x) => x.name === n)?.id)
      if (!c || !ids) { gone.push(l.name); continue }
      const presetId = catalog.presets.find((x) => x.name === l.preset)?.id ?? null
      out.push({
        type: 'combo', key, comboId: c.id, presetId, optionIds: ids,
        ...(products.every(Boolean) ? { productIds: products as string[] } : {}),
      })
    } else {
      const ids = optionIds(l.options)
      if (!ids) { gone.push(l.preset ?? 'un sánguche armado'); continue }
      const presetId = l.preset ? catalog.presets.find((x) => x.name === l.preset)?.id ?? null : null
      for (let i = 0; i < Math.max(1, l.qty); i++) out.push({ type: 'sandwich', key: i ? `${key}-${i}` : key, presetId, optionIds: ids })
    }
  }
  return { lines: out, gone }
}
