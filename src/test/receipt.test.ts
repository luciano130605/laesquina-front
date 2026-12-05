import { describe, expect, it } from 'vitest'
import { receiptText } from '../lib/receipt'
import { order } from './fixtures'

describe('comprobante para copiar', () => {
  it('tiene local, número, lo que lleva, total y con qué se pagó', () => {
    const t = receiptText(order as never)
    expect(t).toContain('LA ESQUINA · Av. Belgrano 1500')
    expect(t).toContain('Pedido #7 · Luciano')
    expect(t).toContain('• Jamón y queso — $ 6.500')
    expect(t).toContain('Pebete · Jamón cocido')
    expect(t).toContain('• 2 × Gaseosa 500 ml — $ 5.000')
    expect(t).toContain('Aclaración: Bien tostado')
    expect(t).toContain('Total: $ 11.500 · Pagado')
  })

  it('agrupa los productos por persona con un solo nombre', () => {
    const [sandwich, drink] = order.lines
    const t = receiptText({ ...order, lines: [
      { ...sandwich, who: 'Luciano' },
      { ...sandwich, who: 'Valen' },
      { ...drink, who: 'Luciano' },
    ] } as never)
    expect(t.match(/Para Luciano/g)).toHaveLength(1)
    expect(t.match(/Para Valen/g)).toHaveLength(1)
    expect(t.indexOf('Gaseosa')).toBeLessThan(t.indexOf('Para Valen'))
  })

})
