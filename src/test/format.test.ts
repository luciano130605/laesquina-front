import { describe, expect, it } from 'vitest'
import { dayKeyAR, formatPrice, maskMoney, parseMoney } from '../lib/format'

describe('plata', () => {
  it('muestra los precios como en Argentina', () => {
    expect(formatPrice(8500)).toBe('$ 8.500')
    expect(formatPrice(10000)).toBe('$ 10.000')
  })

  it('formatea mientras se escribe y lo vuelve a número', () => {
    expect(maskMoney('12500')).toBe('12.500')
    expect(maskMoney('1500,5')).toBe('1.500,5')
    expect(parseMoney('12.500')).toBe(12500)
    expect(parseMoney('1.500,50')).toBe(1500.5)
    expect(parseMoney('')).toBe(0)
  })
})

describe('días', () => {
  it('el día cambia a la medianoche de Argentina, no de UTC', () => {
    expect(dayKeyAR(Date.parse('2026-12-03T02:30:00Z'))).toBe('2026-12-02') // 23:30 en Buenos Aires
    expect(dayKeyAR(Date.parse('2026-12-03T03:10:00Z'))).toBe('2026-12-03') // 00:10
  })
})
