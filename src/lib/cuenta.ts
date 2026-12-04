import { useEffect, useState } from 'react'
import { store } from './store'
import { onLive, reconnectLive } from './live'
import type { CustomerMe } from './loyalty'

/**
 * La cuenta del cliente, compartida por todas las pantallas (se pide una sola vez).
 * `undefined` = cargando, `null` = sin cuenta.
 */
let cache: CustomerMe | null | undefined
let loading: Promise<void> | null = null
const listeners = new Set<(me: CustomerMe | null | undefined) => void>()

export function setCustomer(me: CustomerMe | null) {
  const loaded = cache !== undefined
  const before = cache?.id ?? null
  cache = me
  listeners.forEach((l) => l(me))
  // Entró o salió: el WebSocket se reconecta para que el servidor sepa de quién es esta pantalla.
  if (loaded && before !== (me?.id ?? null)) reconnectLive()
}

/**
 * En vivo por WebSocket: cuando cambian sus sellos o su premio (lo cobraron en la caja, se lo
 * sumaron a mano) o las promos, el servidor manda la cuenta entera y se actualiza al instante,
 * sin volver a pedirla. Al reconectar (o si un aviso viene sin datos) se pide una vez a la API.
 * Una sola escucha para todas las pantallas.
 */
let stopLive: (() => void) | null = null
function listenLive() {
  stopLive ??= onLive(['cuenta'], (type, data) => {
    if (type === 'cuenta' && data && 'me' in data) setCustomer((data.me as CustomerMe | null) ?? null)
    else void reloadCustomer()
  })
}

export function reloadCustomer() {
  loading = store.getMe().then(setCustomer).catch(() => setCustomer(null))
  return loading
}

export function useCustomer() {
  const [me, setMe] = useState(cache)
  useEffect(() => {
    listeners.add(setMe)
    if (cache === undefined && !loading) void reloadCustomer()
    listenLive()
    return () => {
      listeners.delete(setMe)
      if (!listeners.size) { stopLive?.(); stopLive = null }
    }
  }, [])
  return me
}

// ---------- ¿Está en el local (escaneó el QR) o pide a distancia? ----------

const QR_KEY = 'laesquina:qr'
/** Escanear el QR vale por 3 horas: después, si vuelve a entrar, es "a distancia". */
const QR_HOURS = 3

export function markQrVisit() {
  try { localStorage.setItem(QR_KEY, String(Date.now())) } catch { /* sin espacio */ }
}

export function inShop() {
  try {
    const t = Number(localStorage.getItem(QR_KEY))
    return !!t && Date.now() - t < QR_HOURS * 3600_000
  } catch {
    return false
  }
}
