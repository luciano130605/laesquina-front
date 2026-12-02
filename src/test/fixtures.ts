import type { Catalog, Order } from '../lib/types'

/** Un menú chico, como el de la carta, para las pruebas. */
export const catalog = {
  shop: { name: 'La Esquina', address: 'Av. Belgrano 1500', basePrice: 0 },
  groups: [
    { id: 'g-pan', name: 'Pan', minSelect: 1, maxSelect: 1, position: 0 },
    { id: 'g-fiambre', name: 'Fiambre', minSelect: 1, maxSelect: 1, position: 1 },
    { id: 'g-top', name: 'Toppings', minSelect: 0, maxSelect: 2, position: 2 },
  ],
  options: [
    { id: 'pebete', groupId: 'g-pan', name: 'Pebete', price: 0, available: true, position: 0 },
    { id: 'jamon', groupId: 'g-fiambre', name: 'Jamón cocido', price: 6500, available: true, position: 0 },
    { id: 'crudo', groupId: 'g-fiambre', name: 'Jamón crudo', price: 8000, available: true, position: 1 },
    { id: 'lechuga', groupId: 'g-top', name: 'Lechuga', price: 0, available: true, position: 0 },
    { id: 'tomate', groupId: 'g-top', name: 'Tomate', price: 0, available: true, position: 1 },
    { id: 'huevo', groupId: 'g-top', name: 'Huevo', price: 500, available: false, position: 2 },
  ],
  presets: [{ id: 'jyq', name: 'Jamón y queso', description: '', optionIds: ['pebete', 'jamon'], available: true, position: 0 }],
  products: [{ id: 'gaseosa', name: 'Gaseosa 500 ml', price: 2500, available: true, position: 0 }],
  combos: [{ id: 'clasico', name: 'Clásico + bebida', description: '', presetId: 'jyq', productIds: ['gaseosa'], price: 8500, available: true, position: 0 }],
} as unknown as Catalog

/** Un pedido cobrado, para el comprobante. */
export const order = {
  id: 'o1', number: 7, customerName: 'Luciano', note: 'Bien tostado', status: 'delivered',
  createdAt: '2026-12-02T18:30:00.000Z', paidAt: '2026-12-02T18:31:00.000Z', paidVia: 'caja', payMethod: 'debito',
  lines: [
    { type: 'sandwich', preset: 'Jamón y queso', options: [{ group: 'Pan', name: 'Pebete', price: 0 }, { group: 'Fiambre', name: 'Jamón cocido', price: 6500 }], qty: 1, price: 6500 },
    { type: 'product', name: 'Gaseosa 500 ml', qty: 2, price: 5000 },
  ],
  total: 11500,
  shop: { name: 'La Esquina', address: 'Av. Belgrano 1500' },
} as unknown as Order & { shop: { name: string; address: string } }
