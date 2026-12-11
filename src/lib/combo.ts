import { cartTotal, comboChoices, comboForSandwich, comboProductIds } from './pricing'
import type { CartLine, Catalog, Combo } from './types'

type ProductLine = Extract<CartLine, { type: 'product' }>

/**
 * Las bebidas sueltas del carrito que pueden ir en el combo, una por acompañamiento.
 * Solo toma las de la misma persona (en un pedido de grupo) y, entre las que van,
 * la más cara (la que más ahorra al pasar a combo). null en el lugar que no tiene ninguna.
 */
export function looseDrinksFor(catalog: Catalog, cart: CartLine[], combo: Combo, who?: string): (string | null)[] {
  const left = new Map<string, number>()
  for (const l of cart) {
    if (l.type === 'product' && l.qty > 0 && (l.who ?? '') === (who ?? '')) left.set(l.productId, (left.get(l.productId) ?? 0) + l.qty)
  }
  return combo.productIds.map((original) => {
    const fits = comboChoices(catalog, original)
      .filter((p) => p.available && (left.get(p.id) ?? 0) > 0)
      .sort((a, b) => b.price - a.price || Number(b.id === original) - Number(a.id === original))
    const id = fits[0]?.id ?? null
    if (id) left.set(id, (left.get(id) ?? 0) - 1)
    return id
  })
}

/**
 * Pasa a combo un sánguche del carrito. Si ya hay una bebida suelta que va en el combo,
 * el combo se arma con esa (y se descuenta de las sueltas) en vez de sumar otra.
 */
export function sandwichToCombo(
  catalog: Catalog,
  cart: CartLine[],
  line: Extract<CartLine, { type: 'sandwich' }>,
  combo: Combo,
): CartLine[] {
  if (!cart.some((x) => x.key === line.key)) return cart
  const who = line.who ? { who: line.who } : {}
  const loose = looseDrinksFor(catalog, cart, combo, line.who)
  const used = loose.filter((id): id is string => !!id)
  const productIds = used.length
    ? comboProductIds(catalog, combo).map((id, i) => loose[i] ?? id)
    : null

  // Saca una unidad de cada bebida usada (de la línea suelta de esa persona).
  const take = new Map<string, number>()
  for (const id of used) take.set(id, (take.get(id) ?? 0) + 1)
  const out: CartLine[] = []
  for (const x of cart) {
    if (x.key === line.key) {
      out.push({
        type: 'combo', key: x.key, comboId: combo.id, presetId: line.presetId, optionIds: line.optionIds,
        ...(productIds ? { productIds } : {}), ...who,
      })
      continue
    }
    const n = x.type === 'product' && (x.who ?? '') === (line.who ?? '') ? take.get(x.productId) ?? 0 : 0
    if (n > 0) {
      const p = x as ProductLine
      const rest = p.qty - Math.min(n, p.qty)
      take.set(p.productId, n - Math.min(n, p.qty))
      if (rest > 0) out.push({ ...p, qty: rest })
      continue
    }
    out.push(x)
  }
  return out
}

/**
 * Arma solos los combos que convienen: cada sánguche que entra en un combo y tiene, en el carrito,
 * la bebida suelta de ese combo (de la misma persona) pasa a combo con esa bebida, si sale más barato.
 * Devuelve el mismo carrito (misma referencia) si no hay nada que armar, y cuánto se ahorra.
 */
export function autoCombos(catalog: Catalog, cart: CartLine[]): { cart: CartLine[]; saved: number } {
  let out = cart
  let saved = 0
  for (const l of cart) {
    if (l.type !== 'sandwich' || l.reward) continue
    const combo = comboForSandwich(catalog, l.optionIds)
    if (!combo) continue
    // Solo si la bebida (todas, si el combo lleva más de una) ya está: no se suma nada que no pidió.
    if (!looseDrinksFor(catalog, out, combo, l.who).every(Boolean)) continue
    const next = sandwichToCombo(catalog, out, l, combo)
    const diff = cartTotal(catalog, out) - cartTotal(catalog, next)
    if (diff <= 0) continue
    out = next
    saved += diff
  }
  return { cart: out, saved }
}
