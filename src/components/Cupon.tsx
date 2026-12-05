import { addDays, DAY_NAMES, todayAR, weekdayOf } from '../lib/hours'
import type { Offer } from '../lib/loyalty'

/** "2026-12-25" (día de Argentina) de un instante ISO. */
const dayAR = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10)

/** Hasta cuándo dura: "Solo hoy", "Hasta mañana", "Hasta el domingo", "Hasta el 15/12". */
export function untilLabel(endsAt: string | null, now = Date.now()) {
  if (!endsAt) return null
  // Si termina justo a la medianoche, el último día es el anterior.
  let last = dayAR(endsAt)
  if (new Date(Date.parse(endsAt) - 3 * 3600_000).toISOString().slice(11, 16) === '00:00') last = addDays(last, -1)
  const today = todayAR(now)
  if (last <= today) return 'Solo hoy'
  if (last === addDays(today, 1)) return 'Hasta mañana'
  if (last < addDays(today, 7)) return `Hasta el ${DAY_NAMES[weekdayOf(last)].toLowerCase()}`
  return `Hasta el ${Number(last.slice(8))}/${Number(last.slice(5, 7))}`
}

/**
 * Una promo para el cliente con cuenta, como un cupón troquelado: el descuento en el talón
 * y, al lado, qué es y hasta cuándo dura. Sin descuento (solo un aviso), va sin talón.
 */
export default function Cupon({ o, className = '' }: { o: Offer; className?: string }) {
  const until = untilLabel(o.endsAt)
  const stub = o.percent > 0
  return (
    <div className={`relative flex overflow-hidden rounded-2xl bg-[var(--accent)] text-[var(--on-accent)] ${className}`}>
      {stub && (
        <>
          <div className="grid w-24 shrink-0 place-items-center border-r-2 border-dashed border-[var(--on-accent)]/35 px-1 py-3 text-center">
            <p className="font-display leading-none font-black">
              <span className="block text-[1.85rem] tracking-[-0.02em] tabular-nums">{o.percent}%</span>
              <span className="mt-1 block text-[0.7rem] tracking-[0.2em]">OFF</span>
            </p>
          </div>
          {/* Las muescas del troquel: del color del fondo de la pantalla. */}
          <span aria-hidden className="absolute -top-2.5 left-[5.4rem] size-[1.15rem] rounded-full bg-paper" />
          <span aria-hidden className="absolute -bottom-2.5 left-[5.4rem] size-[1.15rem] rounded-full bg-paper" />
        </>
      )}
      <div className="min-w-0 flex-1 px-3.5 py-3">
        {until && (
          <span className="mb-1.5 inline-block rounded-full bg-[var(--on-accent)] px-2 py-0.5 font-display text-[0.62rem] font-black tracking-[0.16em] text-[var(--accent)] uppercase">
            {until}
          </span>
        )}
        <p className="font-display text-[0.95rem] leading-snug font-extrabold">{o.title}</p>
        {o.body && <p className="mt-0.5 text-sm font-medium opacity-80">{o.body}</p>}
        <p className="mt-1.5 text-xs opacity-65">{stub ? 'Solo para vos · se descuenta solo en Tu pedido' : 'Solo para vos'}</p>
      </div>
    </div>
  )
}
