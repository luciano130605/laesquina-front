import type {
  Board, CajaMethod, Catalog, CatalogTable, CartLine, Combo, Cook, Group, GroupOrder, Option, Order, OrderStatus, Preset, Product,
  PinArea, PublicOrder, PushSubscriptionJSON, RatingInput, Session, Shop, SlotsAnswer, Stats,
} from './types'

/**
 * Cliente de la API (laesquina-back). La sesión del panel viaja en una cookie
 * httpOnly que pone el servidor: el front nunca ve ni guarda el token.
 */

/** `/api` en desarrollo (proxy de Vite) o la URL completa de la API en producción. */
export const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')

/** Las imágenes que sirve la API (el logo) vienen con ruta relativa. */
export const apiAsset = (url: string | null | undefined) => (url && url.startsWith('/') ? `${API_URL}${url}` : url ?? null)

export class ApiError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

/** Se dispara cuando la cuenta de prueba intenta cambiar algo: abre "Creá tu cuenta". */
export const DEMO_EVENT = 'laesquina:modo-prueba'

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'include',
      cache: 'no-store',
    })
  } catch {
    throw new ApiError(0, 'No hay conexión. Revisá internet y probá de nuevo.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const { error, code } = (data ?? {}) as { error?: string; code?: string }
    if (code === 'demo') window.dispatchEvent(new Event(DEMO_EVENT))
    throw new ApiError(res.status, error ?? 'Algo salió mal. Probá de nuevo.', code)
  }
  return data as T
}

const enc = encodeURIComponent
type Row = { id: string; position: number }

/** Saca `id` (va en la URL) antes de mandar un ítem del catálogo. */
const body = <T extends { id: string }>({ id: _id, ...rest }: T) => rest

const saveItem = (table: CatalogTable) => async (item: { id: string }) => {
  await api('PUT', `/admin/catalog/${table}/${enc(item.id)}`, body(item))
}
const deleteItem = (table: CatalogTable) => async (id: string) => {
  await api('DELETE', `/admin/catalog/${table}/${enc(id)}`)
}

export const store = {
  // ---------- Sesión ----------
  getSession: () => api<Session | null>('GET', '/auth/me'),
  signIn: (email: string, password: string) => api<Session>('POST', '/auth/login', { email, password }),
  /** Cuenta de prueba → cuenta real (o cambiar correo y contraseña). Cierra la sesión. */
  createAccount: (body: { email: string; password: string; currentPassword?: string; adminPin?: string; cajaPin?: string }) =>
    api<{ email: string }>('POST', '/auth/credentials', body),
  /** PIN del panel o de la caja. Tira error si es incorrecto. */
  async checkPin(area: PinArea, pin: string) { await api('POST', '/auth/pin', { area, pin }) },
  async setPins(pins: Partial<Record<PinArea, string>>) { await api('PUT', '/admin/pins', pins) },
  async signOut() { await api('POST', '/auth/logout') },

  // ---------- Local y catálogo ----------
  getPublicCatalog: () => api<Catalog>('GET', '/public/catalog'),
  getCatalog: () => api<Catalog>('GET', '/admin/catalog'),
  async updateShop(patch: Partial<Shop>) { await api<Shop>('PATCH', '/admin/shop', patch) },
  /** Vaciar para entregar: borra pedidos y cuentas y deja la cuenta temporal. Cierra la sesión. */
  resetForDelivery: (body: { password: string; confirm: string; team: boolean; menu: boolean }) => api<{ email: string }>('POST', '/admin/reset', body),

  saveGroup: saveItem('groups') as (g: Group) => Promise<void>,
  deleteGroup: deleteItem('groups'),
  saveOption: saveItem('options') as (o: Option) => Promise<void>,
  deleteOption: deleteItem('options'),
  savePreset: saveItem('presets') as (p: Preset) => Promise<void>,
  deletePreset: deleteItem('presets'),
  saveProduct: saveItem('products') as (p: Product) => Promise<void>,
  deleteProduct: deleteItem('products'),
  saveCombo: saveItem('combos') as (c: Combo) => Promise<void>,
  deleteCombo: deleteItem('combos'),
  async savePositions(table: CatalogTable, rows: Row[]) { await api('POST', '/admin/catalog/positions', { table, rows }) },

  // ---------- Pedidos (cliente) ----------
  getSlots: (day?: string) => api<SlotsAnswer>('GET', `/public/slots${day ? `?day=${day}` : ''}`),
  async createOrder(input: { customerName: string; note: string; lines: CartLine[]; pickupAt?: string | null }) {
    return (await api<{ id: string }>('POST', '/public/orders', input)).id
  },
  getOrder: (id: string) => api<PublicOrder | null>('GET', `/public/orders/${enc(id)}`),
  async cancelOrder(id: string) { await api('POST', `/public/orders/${enc(id)}/cancel`) },
  async confirmPickup(id: string) { await api('POST', `/public/orders/${enc(id)}/pickup`) },
  async rateOrder(id: string, input: RatingInput) { await api('POST', `/public/orders/${enc(id)}/rate`, input) },
  async getPushKey() { return (await api<{ publicKey: string | null }>('GET', '/public/push/key')).publicKey },
  async savePushSubscription(id: string, subscription: PushSubscriptionJSON) { await api('POST', `/public/orders/${enc(id)}/push`, { subscription }) },
  startMpCheckout: (id: string) => api<{ url: string }>('POST', `/public/orders/${enc(id)}/mercadopago`),
  async simulateMp(id: string, result: 'approved' | 'rejected') { await api('POST', `/public/orders/${enc(id)}/mercadopago/simulate`, { result }) },
  async confirmMpReturn(id: string, paymentId: string) { await api('POST', `/public/orders/${enc(id)}/mercadopago/confirm`, { paymentId }) },
  getBoard: () => api<Board>('GET', '/public/board'),

  // ---------- Pedidos de grupo ----------
  createGroup: (hostName: string) => api<{ id: string; hostToken: string }>('POST', '/public/groups', { hostName }),
  getGroup: (id: string) => api<GroupOrder | null>('GET', `/public/groups/${enc(id)}`),
  async addToGroup(id: string, input: { memberId: string; who: string; lines: CartLine[] }) { await api('POST', `/public/groups/${enc(id)}/items`, input) },
  async removeFromGroup(id: string, itemId: string, { memberId, hostToken }: { memberId: string; hostToken?: string }) {
    const q = new URLSearchParams({ member: memberId, ...(hostToken ? { host: hostToken } : {}) })
    await api('DELETE', `/public/groups/${enc(id)}/items/${enc(itemId)}?${q}`)
  },
  async sendGroup(id: string, hostToken: string, note: string, pickupAt: string | null = null) {
    return (await api<{ orderId: string }>('POST', `/public/groups/${enc(id)}/send`, { hostToken, note, pickupAt })).orderId
  },
  async cancelGroup(id: string, hostToken: string) { await api('POST', `/public/groups/${enc(id)}/cancel`, { hostToken }) },

  // ---------- Caja y cocina ----------
  listTodayOrders: () => api<Order[]>('GET', '/admin/orders/today'),
  listOrdersRange: (from: string, to: string) => api<Order[]>('GET', `/admin/orders?from=${from}&to=${to}`),
  async setOrderStatus(id: string, status: OrderStatus, method?: CajaMethod) { await api('POST', `/admin/orders/${enc(id)}/status`, method ? { status, method } : { status }) },
  async assignOrder(id: string, cookId: string | null) { await api('POST', `/admin/orders/${enc(id)}/assign`, { cookId }) },
  listRatings: () => api<Order[]>('GET', '/admin/ratings'),

  // ---------- Equipo ----------
  listCooks: () => api<Cook[]>('GET', '/admin/cooks'),
  createCook: (name: string) => api<Cook>('POST', '/admin/cooks', { name }),
  async updateCook(id: string, patch: Partial<Pick<Cook, 'name' | 'active' | 'position' | 'shifts'>>) { await api('PATCH', `/admin/cooks/${enc(id)}`, patch) },
  async archiveCook(id: string) { await api('DELETE', `/admin/cooks/${enc(id)}`) },
  getStats: (from: string, to: string) => api<Stats>('GET', `/admin/stats?from=${from}&to=${to}`),
}

export type Store = typeof store
