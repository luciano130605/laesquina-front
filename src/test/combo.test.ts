import { describe, expect, it } from 'vitest'
import { autoCombos, sandwichToCombo } from '../lib/combo'
import { cartTotal } from '../lib/pricing'
import type { CartLine, Catalog } from '../lib/types'
import { catalog as base } from './fixtures'

// El menú de las pruebas, con agua (más barata que la gaseosa, puede ir en el combo).
const catalog = {
  ...base,
  products: [...base.products, { id: 'agua', name: 'Agua 500 ml', price: 2000, available: true, position: 1 }],
} as unknown as Catalog
const combo = catalog.combos[0]
const sandwich = (key: string, who?: string): Extract<CartLine, { type: 'sandwich' }> =>
  ({ type: 'sandwich', key, presetId: 'jyq', optionIds: ['pebete', 'jamon'], ...(who ? { who } : {}) })

describe('pasar a combo con la bebida del carrito', () => {
  it('usa la gaseosa suelta en vez de sumar otra', () => {
    const cart: CartLine[] = [sandwich('s'), { type: 'product', key: 'g', productId: 'gaseosa', qty: 1 }]
    const out = sandwichToCombo(catalog, cart, sandwich('s'), combo)
    expect(out).toEqual([{ type: 'combo', key: 's', comboId: 'clasico', presetId: 'jyq', optionIds: ['pebete', 'jamon'], productIds: ['gaseosa'] }])
    expect(cartTotal(catalog, out)).toBe(8500)
  })

  it('si hay varias, descuenta una sola', () => {
    const cart: CartLine[] = [sandwich('s'), { type: 'product', key: 'g', productId: 'gaseosa', qty: 3 }]
    const out = sandwichToCombo(catalog, cart, sandwich('s'), combo)
    expect(out[1]).toEqual({ type: 'product', key: 'g', productId: 'gaseosa', qty: 2 })
  })

  it('usa el agua si es la bebida que hay', () => {
    const cart: CartLine[] = [sandwich('s'), { type: 'product', key: 'a', productId: 'agua', qty: 1 }]
    const out = sandwichToCombo(catalog, cart, sandwich('s'), combo)
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ type: 'combo', productIds: ['agua'] })
  })

  it('sin bebida suelta, el combo suma la suya como antes', () => {
    const out = sandwichToCombo(catalog, [sandwich('s')], sandwich('s'), combo)
    expect(out).toEqual([{ type: 'combo', key: 's', comboId: 'clasico', presetId: 'jyq', optionIds: ['pebete', 'jamon'] }])
  })

  it('dos sánguches y una gaseosa: el primero usa la gaseosa, el segundo suma otra', () => {
    let cart: CartLine[] = [sandwich('s1'), sandwich('s2'), { type: 'product', key: 'g', productId: 'gaseosa', qty: 1 }]
    cart = sandwichToCombo(catalog, cart, sandwich('s1'), combo)
    cart = sandwichToCombo(catalog, cart, sandwich('s2'), combo)
    expect(cart.filter((l) => l.type === 'product')).toHaveLength(0)
    expect(cartTotal(catalog, cart)).toBe(2 * 8500)
  })

  it('en un pedido de grupo no usa la bebida de otra persona', () => {
    const cart: CartLine[] = [sandwich('s', 'Ana'), { type: 'product', key: 'g', productId: 'gaseosa', qty: 1, who: 'Beto' }]
    const out = sandwichToCombo(catalog, cart, sandwich('s', 'Ana'), combo)
    expect(out[1]).toEqual({ type: 'product', key: 'g', productId: 'gaseosa', qty: 1, who: 'Beto' })
  })
})

describe('el combo se arma solo', () => {
  it('sánguche + gaseosa suelta pasan a combo', () => {
    const cart: CartLine[] = [sandwich('s'), { type: 'product', key: 'g', productId: 'gaseosa', qty: 1 }]
    const { cart: out, saved } = autoCombos(catalog, cart)
    expect(out).toEqual([{ type: 'combo', key: 's', comboId: 'clasico', presetId: 'jyq', optionIds: ['pebete', 'jamon'], productIds: ['gaseosa'] }])
    expect(saved).toBe(500)
  })

  it('sin bebida no cambia nada (misma referencia)', () => {
    const cart: CartLine[] = [sandwich('s')]
    expect(autoCombos(catalog, cart).cart).toBe(cart)
  })

  it('con agua no conviene (vale lo mismo), así que queda como está', () => {
    const cart: CartLine[] = [sandwich('s'), { type: 'product', key: 'a', productId: 'agua', qty: 1 }]
    expect(autoCombos(catalog, cart).cart).toBe(cart)
  })

  it('dos sánguches y una gaseosa: arma un solo combo y el otro sánguche queda suelto', () => {
    const cart: CartLine[] = [sandwich('s1'), sandwich('s2'), { type: 'product', key: 'g', productId: 'gaseosa', qty: 1 }]
    const { cart: out } = autoCombos(catalog, cart)
    expect(out.map((l) => l.type)).toEqual(['combo', 'sandwich'])
  })

  it('dos sánguches y dos gaseosas: dos combos', () => {
    const cart: CartLine[] = [sandwich('s1'), sandwich('s2'), { type: 'product', key: 'g', productId: 'gaseosa', qty: 2 }]
    const { cart: out, saved } = autoCombos(catalog, cart)
    expect(out.map((l) => l.type)).toEqual(['combo', 'combo'])
    expect(saved).toBe(1000)
  })

  it('un sánguche que no entra en ningún combo queda solo', () => {
    const premium: CartLine = { type: 'sandwich', key: 'p', presetId: null, optionIds: ['pebete', 'crudo'] }
    const cart: CartLine[] = [premium, { type: 'product', key: 'g', productId: 'gaseosa', qty: 1 }]
    expect(autoCombos(catalog, cart).cart).toBe(cart)
  })

  it('en un grupo no junta el sánguche de una persona con la bebida de otra', () => {
    const cart: CartLine[] = [sandwich('s', 'Ana'), { type: 'product', key: 'g', productId: 'gaseosa', qty: 1, who: 'Beto' }]
    expect(autoCombos(catalog, cart).cart).toBe(cart)
  })
})
