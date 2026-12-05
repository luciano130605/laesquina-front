import type {
  Board, CajaMethod, Catalog, CatalogTable, CartLine, Combo, Cook, Group, GroupOrder, GroupPayMode, Option, Order, OrderStatus, Preset, Product,
  PinArea, PublicOrder, PushSubscriptionJSON, RatingInput, Session, Shop, SlotsAnswer, Stats,
} from './types'
import type { CustomerMe, CustomerRow, MailLog, OrderHistory, Promo, WinbackAnswer } from '../shared/loyalty'
import type { GroupMe } from './keys'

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
  /** Feriados de un año (los trae el servidor de ArgentinaDatos). */
  getHolidays: (year: number) => api<{ date: string; name: string; type: string }[]>('GET', `/admin/holidays?year=${year}`),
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
  async createOrder(input: { customerName: string; note: string; lines: CartLine[]; pickupAt?: string | null; remote?: boolean }) {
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
  createGroup: (input: { hostName: string; pickupAt: string; payMode: GroupPayMode }) =>
    api<{ id: string; memberId: string; key: string }>('POST', '/public/groups', input),
  getGroup: (id: string) => api<GroupOrder | null>('GET', `/public/groups/${enc(id)}`),
  joinGroup: (id: string, input: { name: string; memberId?: string; key?: string }) =>
    api<{ memberId: string; key: string }>('POST', `/public/groups/${enc(id)}/join`, input),
  async addToGroup(id: string, me: GroupMe, lines: CartLine[]) { await api('POST', `/public/groups/${enc(id)}/items`, { ...me, lines }) },
  async removeFromGroup(id: string, itemId: string, me: GroupMe) {
    await api('DELETE', `/public/groups/${enc(id)}/items/${enc(itemId)}?${new URLSearchParams({ member: me.memberId, key: me.key })}`)
  },
  async setGroupPicker(id: string, me: GroupMe, pickerId: string, send = false, note = '') {
    await api('POST', `/public/groups/${enc(id)}/picker`, { ...me, pickerId, send, note })
  },
  startGroupPay: (id: string, me: GroupMe) => api<{ url: string }>('POST', `/public/groups/${enc(id)}/pay`, me),
  async simulateGroupPay(id: string, me: GroupMe, result: 'approved' | 'rejected') { await api('POST', `/public/groups/${enc(id)}/pay/simulate`, { ...me, result }) },
  async saveGroupPush(id: string, me: GroupMe, subscription: PushSubscriptionJSON) { await api('POST', `/public/groups/${enc(id)}/push`, { ...me, subscription }) },
  async linkGroup(id: string, me: GroupMe) { await api('POST', `/cliente/groups/${enc(id)}/link`, me) },
  async cancelGroup(id: string, me: GroupMe) { await api('POST', `/public/groups/${enc(id)}/cancel`, me) },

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

  // ---------- Cuenta del cliente ----------
  getMe: () => api<CustomerMe | null>('GET', '/cliente/me'),
  myOrders: (month?: string) => api<OrderHistory>('GET', `/cliente/orders${month ? `?month=${enc(month)}` : ''}`),
  /** Manda el código al mail. `test`: en localhost (sin mails) se entra con 1234. */
  requestCode: (email: string) => api<{ ok: true; test?: boolean }>('POST', '/cliente/code', { email }),
  verifyCode: (body: { email: string; code: string; name?: string; promos?: boolean; orderId?: string }) =>
    api<{ created: boolean; me: CustomerMe }>('POST', '/cliente/verify', body),
  updateMe: (patch: { name?: string; promos?: boolean }) => api<CustomerMe>('PATCH', '/cliente/me', patch),
  async linkOrder(orderId: string) { await api('POST', `/cliente/orders/${enc(orderId)}/link`) },
  async saveCustomerPush(subscription: PushSubscriptionJSON) { await api('POST', '/cliente/push', { subscription }) },
  async removeCustomerPush(endpoint: string) { await api('DELETE', `/cliente/push?endpoint=${enc(endpoint)}`) },
  async customerLogout() { await api('POST', '/cliente/logout') },
  async deleteMe() { await api('DELETE', '/cliente/me') },
  getWinback: (token: string) => api<{ name: string }>('GET', `/public/volve/${enc(token)}`),
  async answerWinback(token: string, reason: string, comment: string) { await api('POST', `/public/volve/${enc(token)}`, { reason, comment }) },

  // ---------- Clientes (panel) ----------
  listCustomers: () => api<CustomerRow[]>('GET', '/admin/customers'),
  async adjustStamps(id: string, action: 'add' | 'remove' | 'redeem') { await api('POST', `/admin/customers/${enc(id)}/stamps`, { action }) },
  sendWinback: (id: string) => api<{ via: 'push' | 'mail' }>('POST', `/admin/customers/${enc(id)}/winback`),
  listWinback: () => api<WinbackAnswer[]>('GET', '/admin/winback'),
  listMails: () => api<MailLog[]>('GET', '/admin/mails'),
  listPromos: () => api<Promo[]>('GET', '/admin/promos'),
  createPromo: (p: PromoInput) => api<{ id: string }>('POST', '/admin/promos', p),
  async updatePromo(id: string, p: PromoInput) { await api('PUT', `/admin/promos/${enc(id)}`, p) },
  async deletePromo(id: string) { await api('DELETE', `/admin/promos/${enc(id)}`) },
  sendPromo: (id: string, via: { push: boolean; mail: boolean }) => api<{ count: number }>('POST', `/admin/promos/${enc(id)}/send`, via),
}

export type PromoInput = { title: string; body: string; percent: number; startsAt: string; endsAt: string | null }

export type Store = typeof store
