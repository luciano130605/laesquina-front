import { describe, expect, it } from 'vitest'
import { cartTotal, comboRegularPrice, freezeLines, isModified, ruleLabel, sandwichPrice, validateSandwich } from '../lib/pricing'
import { catalog } from './fixtures'

describe('precios', () => {
  it('el sánguche vale la suma de lo que lleva', () => {
    expect(sandwichPrice(catalog, ['pebete', 'jamon'])).toBe(6500)
    expect(sandwichPrice(catalog, ['pebete', 'crudo', 'lechuga'])).toBe(8000)
  })

  it('el total del carrito suma sánguches, combos y bebidas por cantidad', () => {
    const total = cartTotal(catalog, [
      { type: 'sandwich', key: 'a', presetId: null, optionIds: ['pebete', 'jamon'] },
      { type: 'combo', key: 'b', comboId: 'clasico' },
      { type: 'product', key: 'c', productId: 'gaseosa', qty: 2 },
    ])
    expect(total).toBe(6500 + 8500 + 5000)
  })

  it('el combo muestra cuánto saldría por separado', () => {
    expect(comboRegularPrice(catalog, catalog.combos[0])).toBe(6500 + 2500)
  })
})

describe('armado', () => {
  it('pide lo obligatorio y respeta el máximo', () => {
    expect(validateSandwich(catalog.groups, catalog.options, ['pebete'])).toBe('Falta elegir: Fiambre')
    expect(validateSandwich(catalog.groups, catalog.options, ['pebete', 'jamon', 'crudo'])).toBe('Demasiadas opciones en Fiambre')
    expect(validateSandwich(catalog.groups, catalog.options, ['pebete', 'jamon', 'lechuga', 'tomate'])).toBeNull()
  })

  it('no deja pedir algo agotado', () => {
    expect(validateSandwich(catalog.groups, catalog.options, ['pebete', 'jamon', 'huevo'])).toBe('Algún ingrediente se agotó')
  })

  it('explica la regla de cada paso', () => {
    expect(ruleLabel(catalog.groups[0])).toBe('Elegí 1')
    expect(ruleLabel(catalog.groups[2])).toBe('Opcional · hasta 2')
  })

  it('sabe si un "de la casa" fue modificado', () => {
    expect(isModified(['pebete', 'jamon'], ['jamon', 'pebete'])).toBe(false)
    expect(isModified(['pebete', 'jamon'], ['pebete', 'jamon', 'lechuga'])).toBe(true)
  })

  it('congela nombres y precios del pedido, y nunca confía en el precio del navegador', () => {
    const { lines, total } = freezeLines(catalog, [{ type: 'sandwich', key: 'a', presetId: 'jyq', optionIds: ['pebete', 'jamon'] }])
    expect(total).toBe(6500)
    expect(lines[0]).toMatchObject({ type: 'sandwich', preset: 'Jamón y queso', price: 6500 })
  })
})
