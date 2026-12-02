export const formatPrice = (n: number) =>
  '$ ' + n.toLocaleString('es-AR', { maximumFractionDigits: 2 })

/** "+$800" para los extras; vacío si no suma. */
export const formatDelta = (n: number) => (n > 0 ? '+' + formatPrice(n) : '')

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)

export const isValidSlug = (s: string) => /^[a-z0-9-]{3,40}$/.test(s)

export const parseMoney = (s: string) => Number(s.replace(/\./g, '').replace(',', '.')) || 0

/** Formatea mientras se escribe: "12500" → "12.500". */
export function maskMoney(value: string) {
  const raw = value.replace(/[^\d,]/g, '')
  const [ent, dec] = raw.split(',')
  const withDots = ent ? Number(ent).toLocaleString('es-AR') : ''
  return dec !== undefined ? `${withDots},${dec.slice(0, 2)}` : withDots
}

export const showMoney = (n: number) => (n ? n.toLocaleString('es-AR', { maximumFractionDigits: 2 }) : '')

/** Inicio del día de hoy en Buenos Aires, en ISO. */
export function startOfTodayAR() {
  const now = new Date()
  const ar = new Date(now.toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' }))
  const offset = now.getTime() - ar.getTime()
  ar.setHours(0, 0, 0, 0)
  return new Date(ar.getTime() + offset).toISOString()
}

/** "2026-12-02": el día de hoy en Argentina (como `day` de los pedidos). */
export const dayKeyAR = (now = Date.now()) => new Date(now - 3 * 3600_000).toISOString().slice(0, 10)

/** "13:30" de una fecha ISO. */
export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** "13:30" si es hoy; "mañana 12:00" o "jue 12:00" si es otro día. */
export function pickupShort(iso: string, now = Date.now()) {
  const d = Date.parse(iso)
  const day = dayKeyAR(d)
  if (day === dayKeyAR(now)) return hhmm(iso)
  if (day === dayKeyAR(now + 86400_000)) return `mañana ${hhmm(iso)}`
  return `${new Date(iso).toLocaleDateString('es-AR', { weekday: 'short' })} ${hhmm(iso)}`
}

/** "hoy a las 13:30", "mañana a las 12:00", "el sábado 5/12 a las 12:00". */
export function pickupLong(iso: string, now = Date.now()) {
  const d = Date.parse(iso)
  const day = dayKeyAR(d)
  const when = day === dayKeyAR(now) ? 'hoy' : day === dayKeyAR(now + 86400_000) ? 'mañana'
    : `el ${new Date(iso).toLocaleDateString('es-AR', { weekday: 'long', timeZone: 'America/Argentina/Buenos_Aires' })} ${Number(day.slice(8))}/${Number(day.slice(5, 7))}`
  return `${when} a las ${hhmm(iso)}`
}
