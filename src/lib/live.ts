import { useEffect, useRef, useState } from 'react'
import { API_URL } from './store'

/**
 * Tiempo real con el WebSocket de la API (/ws).
 *
 * Hay UNA sola conexión por pestaña, compartida por todas las pantallas. El servidor
 * manda avisos ("changed", "catalog", "team") y cada pantalla vuelve a pedir lo suyo a la API;
 * la cuenta del cliente ("cuenta") llega con los datos adentro (sellos, premio, promos). Si se corta, se reconecta sola (con espera creciente) y mientras
 * tanto las pantallas consultan cada pocos segundos.
 */
export type LiveEvent = 'changed' | 'catalog' | 'team' | 'promos' | 'customers' | 'cuenta' | 'grupo'
const EVENTS = new Set<string>(['changed', 'catalog', 'team', 'promos', 'customers', 'cuenta', 'grupo'])

/** ws(s)://… de la API. Con `/api` relativo, usa el mismo dominio de la página (sirve por túnel). */
const WS_URL = API_URL.startsWith('/')
  ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${API_URL}/ws`
  : `${API_URL.replace(/^http/, 'ws')}/ws`

type Listener = (type: LiveEvent | 'reconnect', data?: Record<string, unknown>) => void
const listeners = new Set<Listener>()
const statusListeners = new Set<(up: boolean) => void>()

let ws: WebSocket | null = null
let up = false
let retry = 0
let timer: ReturnType<typeof setTimeout> | undefined

function setUp(v: boolean) {
  up = v
  statusListeners.forEach((l) => l(v))
}

function connect() {
  clearTimeout(timer)
  if (ws || !listeners.size) return
  const sock = new WebSocket(WS_URL)
  ws = sock
  sock.onopen = () => {
    retry = 0
    setUp(true)
    // Al (re)conectar pudimos perdernos algún aviso: que todos recarguen una vez.
    listeners.forEach((l) => l('reconnect'))
  }
  sock.onmessage = (e) => {
    try {
      const { type, ...data } = JSON.parse(String(e.data)) as { type: string } & Record<string, unknown>
      if (EVENTS.has(type)) listeners.forEach((l) => l(type as LiveEvent, data))
    } catch { /* mensaje raro: se ignora */ }
  }
  sock.onclose = () => {
    ws = null
    setUp(false)
    if (!listeners.size) return
    // 1 s, 2 s, 4 s… hasta 30 s.
    timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry++))
  }
  sock.onerror = () => sock.close()
}

function disconnectIfIdle() {
  if (listeners.size) return
  clearTimeout(timer)
  ws?.close()
  ws = null
}

// Al volver a la pestaña (celular que se bloqueó), reconectamos ya.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !ws && listeners.size) { retry = 0; connect() }
  })
}

/**
 * Reconecta ya (por ejemplo al entrar o salir de la cuenta del cliente: el servidor tiene que
 * saber de quién es esta pantalla para mandarle los avisos de su cuenta).
 */
export function reconnectLive() {
  clearTimeout(timer)
  const old = ws
  ws = null
  if (old) { old.onclose = null; old.close() }
  setUp(false)
  retry = 0
  connect()
}

/**
 * Como `useLive`, pero fuera de React (para datos compartidos por varias pantallas). Devuelve cómo dejar de escuchar.
 * `cb` recibe el tipo de aviso y los datos que vinieron con él (por ejemplo la cuenta en "cuenta").
 */
export function onLive(events: LiveEvent[], cb: (type: LiveEvent | 'reconnect', data?: Record<string, unknown>) => void) {
  const wanted = new Set(events)
  let debounce: ReturnType<typeof setTimeout> | undefined
  const listener: Listener = (type, data) => {
    if (type !== 'reconnect' && !wanted.has(type)) return
    clearTimeout(debounce)
    debounce = setTimeout(() => cb(type, data), 120)
  }
  listeners.add(listener)
  connect()
  return () => {
    clearTimeout(debounce)
    listeners.delete(listener)
    disconnectIfIdle()
  }
}

/**
 * Llama a `onChange` cuando llega un aviso de los que le importan a esta pantalla
 * (por defecto, todos). Devuelve `true` mientras hay conexión.
 */
export function useLive(onChange: () => void, events?: LiveEvent[], enabled = true): boolean {
  const [connected, setConnected] = useState(up)
  const cb = useRef(onChange)
  cb.current = onChange
  const eventsKey = events?.join(',') ?? ''

  useEffect(() => {
    if (!enabled) return
    const wanted = eventsKey ? new Set(eventsKey.split(',')) : null
    let debounce: ReturnType<typeof setTimeout> | undefined
    // Si llegan varios avisos juntos, una sola recarga.
    const listener: Listener = (type) => {
      if (type !== 'reconnect' && wanted && !wanted.has(type)) return
      clearTimeout(debounce)
      debounce = setTimeout(() => cb.current(), 120)
    }
    listeners.add(listener)
    statusListeners.add(setConnected)
    setConnected(up)
    connect()
    return () => {
      clearTimeout(debounce)
      listeners.delete(listener)
      statusListeners.delete(setConnected)
      disconnectIfIdle()
    }
  }, [eventsKey, enabled])

  return connected
}

/**
 * Intervalo de consulta: con el WebSocket conectado, ninguno (todo llega por ahí y al
 * reconectar se recarga una vez); si se corta, cada 4 segundos hasta que vuelve.
 */
export const pollMs = (live: boolean) => (live ? 0 : 4_000)
