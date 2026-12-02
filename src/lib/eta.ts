import type { KitchenInfo, Order } from './types'
import { sandwichCount } from './pricing'

/**
 * Tiempo estimado ("listo en ~8 min").
 *
 * Mezcla: arranca con los minutos por sánguche que configuró el dueño y,
 * a medida que salen pedidos en el día, se va corriendo hacia el tiempo
 * real medido. Con 8 o más pedidos terminados, usa solo el real.
 */

const MIN = 60_000
const t = (iso: string) => new Date(iso).getTime()

/** Minutos que tarda la cocina en sacar un sánguche, mezclando lo configurado con lo real. */
export function minutesPerSandwich(k: KitchenInfo): number {
  const configured = k.minutesPerSandwich > 0 ? k.minutesPerSandwich : 4
  const done = k.done.filter((d) => d.paidAt && d.readyAt && d.sandwiches > 0).sort((a, b) => t(a.readyAt) - t(b.readyAt))
  if (done.length === 0) return configured

  // La cocina hace un pedido después del otro: el tiempo de trabajo de cada
  // pedido empieza cuando se pagó o cuando terminó el anterior, lo que pase después.
  let prevEnd = 0
  let minutes = 0
  let sandwiches = 0
  for (const d of done) {
    const start = Math.max(t(d.paidAt), prevEnd)
    const end = t(d.readyAt)
    if (end > start) {
      minutes += (end - start) / MIN
      sandwiches += d.sandwiches
    }
    prevEnd = Math.max(prevEnd, end)
  }
  if (!sandwiches) return configured

  const real = minutes / sandwiches
  const weight = Math.min(1, done.length / 8)
  return Math.min(30, Math.max(0.5, real * weight + configured * (1 - weight)))
}

/**
 * Minutos que faltan para que esté listo.
 * - Sin pagar: "si pagás ahora" = lo que hay en cocina + este pedido.
 * - Pagado: lo que tiene adelante + este pedido, menos lo que la cocina ya avanzó.
 * Devuelve null si no aplica (listo, entregado, cancelado).
 */
export function etaMinutes(order: Omit<Order, 'cookId' | 'transfers'>, k: KitchenInfo | undefined, now = Date.now()): number | null {
  if (!k || !['pending', 'paid'].includes(order.status)) return null
  const per = minutesPerSandwich(k)
  const mine = Math.max(1, sandwichCount(order.lines))

  const queue = k.paid
    .filter((p) => p.id !== order.id)
    .filter((p) => order.status !== 'paid' || !order.paidAt || t(p.paidAt) <= t(order.paidAt))
  const ahead = queue.reduce((n, p) => n + p.sandwiches, 0)

  // ¿Desde cuándo está trabajando la cocina en lo que tiene adelante?
  const lastReady = Math.max(0, ...k.done.map((d) => t(d.readyAt)))
  const starts = queue.map((p) => t(p.paidAt))
  if (order.status === 'paid' && order.paidAt) starts.push(t(order.paidAt))
  const working = starts.length ? Math.max(Math.min(...starts), lastReady) : now
  const elapsed = Math.max(0, (now - working) / MIN)

  return Math.max(1, Math.ceil(per * (ahead + mine) - elapsed))
}
