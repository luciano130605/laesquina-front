import { store } from './store'
import type { PushSubscriptionJSON } from './types'

/**
 * Aviso de "pedido listo" en el celular del cliente.
 *
 * - Notificación push: llega aunque la pantalla esté apagada o el navegador cerrado.
 *   En iPhone solo funciona si la página está agregada a la pantalla de inicio (Apple lo exige).
 * - Además, con la página abierta: sonido, vibración y el título de la pestaña titilando.
 */

export type NotifyState =
  | 'ask' // todavía no le preguntamos
  | 'on' // aceptó: le llega la notificación
  | 'denied' // la bloqueó en el navegador
  | 'ios-install' // iPhone sin agregar a inicio: no hay push
  | 'unsupported' // navegador sin notificaciones
  | 'dismissed' // dijo "No, gracias"

const flagKey = (orderId: string) => `sanguche:notify:${orderId}`

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}
function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

function supported(): 'ok' | 'ios-install' | 'unsupported' {
  const ok = 'serviceWorker' in navigator && 'Notification' in window && 'PushManager' in window && window.isSecureContext
  if (ok) return 'ok'
  return isIOS() && !isStandalone() ? 'ios-install' : 'unsupported'
}

/** Estado inicial para este pedido (sin pedir nada todavía). */
export function initialNotifyState(orderId: string): NotifyState {
  const s = supported()
  if (s !== 'ok') return localStorage.getItem(flagKey(orderId)) === 'dismissed' ? 'dismissed' : s
  const flag = localStorage.getItem(flagKey(orderId))
  if (flag === 'dismissed') return 'dismissed'
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission === 'granted') return 'on' // ya aceptó antes: lo suscribimos solo
  return 'ask'
}

export function dismissNotify(orderId: string) {
  try { localStorage.setItem(flagKey(orderId), 'dismissed') } catch { /* sin espacio */ }
}

function base64ToBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function registration() {
  await navigator.serviceWorker.register('/sw.js')
  return navigator.serviceWorker.ready
}

/**
 * Avisos de la cuenta (promos, "¿por qué dejaste de venir?"): suscribe este celular.
 * Devuelve el estado; si quedó activado, la suscripción ya está guardada en la cuenta.
 */
export async function enableAccountPush(save: (sub: PushSubscriptionJSON) => Promise<void>): Promise<NotifyState> {
  const s = supported()
  if (s !== 'ok') return s
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'ask'
  const reg = await registration()
  const key = await store.getPushKey()
  if (!key) return 'unsupported'
  const applicationServerKey = base64ToBytes(key)
  let sub = await reg.pushManager.getSubscription()
  if (sub) {
    const old = sub.options.applicationServerKey
    const same = old && new Uint8Array(old).join() === applicationServerKey.join()
    if (!same) { await sub.unsubscribe().catch(() => {}); sub = null }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })
  await save(sub.toJSON() as PushSubscriptionJSON)
  return 'on'
}

/**
 * Si este celular ya tiene los avisos activados (permiso dado y suscripción hecha), la vuelve a
 * guardar en la cuenta (por si se borró o es otra cuenta) y devuelve true. No pide nada.
 */
export async function syncAccountPush(save: (sub: PushSubscriptionJSON) => Promise<void>): Promise<boolean> {
  if (supported() !== 'ok' || Notification.permission !== 'granted') return false
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js') ?? await registration()
    let sub = await reg.pushManager.getSubscription()
    const key = await store.getPushKey()
    if (!key) return false
    // Si la clave del servidor cambió, se renueva sola.
    const applicationServerKey = base64ToBytes(key)
    const old = sub?.options.applicationServerKey
    if (sub && !(old && new Uint8Array(old).join() === applicationServerKey.join())) { await sub.unsubscribe().catch(() => {}); sub = null }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })
    await save(sub.toJSON() as PushSubscriptionJSON)
    return true
  } catch {
    return false
  }
}

/** ¿Se puede tener avisos en este celular? En iPhone hace falta agregar la página a inicio. */
export const pushSupport = supported
export { isIOS, isStandalone }

/** Suscribe este celular al aviso del pedido. Si hace falta, pide permiso (necesita un toque del usuario). */
export async function enableNotify(orderId: string): Promise<NotifyState> {
  const s = supported()
  if (s !== 'ok') return s
  unlockSound()
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'ask'
  const reg = await registration()
  const key = await store.getPushKey()
  if (key) {
    const applicationServerKey = base64ToBytes(key)
    let sub = await reg.pushManager.getSubscription()
    if (sub) {
      // Si la suscripción vieja es de otra clave, la renovamos.
      const old = sub.options.applicationServerKey
      const same = old && new Uint8Array(old).join() === applicationServerKey.join()
      if (!same) { await sub.unsubscribe().catch(() => {}); sub = null }
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })
    await store.savePushSubscription(orderId, sub.toJSON() as never)
  }
  try { localStorage.setItem(flagKey(orderId), 'on') } catch { /* sin espacio */ }
  return 'on'
}

/**
 * Notificación desde la página (sin servidor). Sirve en el modo demo y como
 * respaldo si la página está abierta pero en segundo plano.
 */
export async function localReadyNotification(title: string, body: string, url: string, tag: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return
  try {
    const reg = await registration()
    await reg.showNotification(title, {
      body, tag, icon: '/icon-192.png', badge: '/badge-96.png', requireInteraction: true, data: { url },
    } as NotificationOptions)
  } catch { /* no pasa nada: igual suena y vibra */ }
}

// ---------- sonido ----------
// Los navegadores solo dejan sonar después de un toque del usuario: "desbloqueamos" en el primer toque.

let audio: AudioContext | null = null

export function unlockSound() {
  try {
    audio ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    if (audio.state === 'suspended') audio.resume().catch(() => {})
  } catch { /* sin audio */ }
}

/** "Ding-dong" de tres notas. */
export function chime() {
  if (!audio) return
  const t0 = audio.currentTime + 0.02
  ;[880, 1175, 1568].forEach((f, i) => {
    const o = audio!.createOscillator()
    const g = audio!.createGain()
    o.type = 'sine'
    o.frequency.value = f
    const t = t0 + i * 0.18
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
    o.connect(g).connect(audio!.destination)
    o.start(t)
    o.stop(t + 0.65)
  })
}
