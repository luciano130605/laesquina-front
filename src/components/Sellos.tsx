import { STAMPS_FOR_REWARD } from '../lib/loyalty'
import { useShop } from '../lib/useShop'

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })

/** Inclinación de cada sello, como si lo hubieran puesto a mano. */
const TILT = [-9, 6, -4, 11, -7]
/** La tinta del sello de goma. */
const INK = '#8b2a1a'

/** Las iniciales del local para el sello: "La Esquina" → LA / ESQ. */
function initials(name: string | undefined) {
  const words = (name || 'Sello').toUpperCase().split(/\s+/).filter(Boolean)
  return [words[0].slice(0, 3), (words[1] ?? '').slice(0, 3)]
}

/**
 * La tarjeta de sellos, como un cartón del local: cada sánguche pagado es un sello de goma
 * y, con 5, cae el sello grande de "Clásico gratis". `added`: los que sumó este pedido,
 * resaltados con una animación. `title` reemplaza el nombre del local arriba y `hint`
 * el texto de abajo.
 */
export default function Sellos({ stamps, rewards, nextExpiry, added = 0, compact = false, title, hint }: {
  stamps: number
  rewards: number
  nextExpiry?: string | null
  added?: number
  compact?: boolean
  title?: string
  hint?: string
}) {
  const shop = useShop()
  // Los sellos hacia el próximo premio (los que ya completaron un premio no se dibujan).
  const current = rewards > 0 && stamps % STAMPS_FOR_REWARD === 0 ? STAMPS_FOR_REWARD : stamps % STAMPS_FOR_REWARD
  const missing = STAMPS_FOR_REWARD - current
  const fresh = Math.min(added, current)
  const full = rewards > 0
  const [l1, l2] = initials(shop?.name)
  const sub = hint ?? (full
    ? 'Se descuenta solo en Tu pedido'
    : `Te ${missing === 1 ? 'falta 1 sánguche' : `faltan ${missing} sánguches`}`)

  return (
    <div>
      <div
        className={`relative overflow-hidden rounded-2xl bg-[var(--accent)] text-[var(--on-accent)] shadow-[0_1px_0_rgba(255,255,255,.35)_inset,0_10px_24px_-14px_rgba(0,0,0,.6)] ${compact ? 'p-3.5' : 'p-4'}`}
        aria-label={`${current} de ${STAMPS_FOR_REWARD} sellos${full ? `, tenés ${rewards > 1 ? `${rewards} clásicos gratis` : 'un clásico gratis'}` : ''}`}
      >
        {/* Brillo y fibra del cartón. */}
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_0%,rgba(255,255,255,.32),transparent_55%)]" />
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(115deg,#000_0_1px,transparent_1px_7px)] opacity-[.06]" />

        <p className="relative flex items-baseline justify-between gap-3">
          <span className={`min-w-0 truncate font-display font-extrabold uppercase ${title ? 'text-sm tracking-[0.06em]' : 'text-[0.8rem] tracking-[0.2em]'}`}>
            {title ?? shop?.name ?? 'Tus sellos'}
          </span>
          {!full && <span className="shrink-0 font-display text-sm font-extrabold tabular-nums opacity-70">{current} de {STAMPS_FOR_REWARD}</span>}
        </p>

        <div className={`relative grid grid-cols-5 ${compact ? 'mt-3 gap-2' : 'mt-3.5 gap-2.5'}`} aria-hidden>
          {Array.from({ length: STAMPS_FOR_REWARD }, (_, i) => {
            const on = i < current
            const isNew = on && i >= current - fresh
            return on ? (
              // El giro va en un contenedor aparte: la animación usa `transform` y lo pisaría.
              <span key={i} style={{ transform: `rotate(${TILT[i]}deg)` }} className="grid">
                <span
                  className={`grid aspect-square place-items-center rounded-full font-display leading-[1.05] font-black tracking-[0.04em] ${compact ? 'text-[0.55rem]' : 'text-[0.62rem]'} ${isNew ? 'animate-pop' : ''}`}
                  style={{
                    color: INK,
                    border: `3px double ${INK}`,
                    background: 'rgba(139,42,26,.07)',
                    ...(isNew ? { animationDelay: `${0.25 + (i - (current - fresh)) * 0.18}s` } : {}),
                  }}
                >
                  <span className="text-center">{l1}{l2 && <><br />{l2}</>}</span>
                </span>
              </span>
            ) : (
              <span key={i} className={`grid aspect-square place-items-center rounded-full border-2 border-dashed border-[var(--on-accent)]/25 font-display font-extrabold text-[var(--on-accent)]/35 ${compact ? 'text-sm' : 'text-base'}`}>
                {i + 1}
              </span>
            )
          })}
        </div>

        <div className={`relative flex items-center justify-between gap-3 ${compact ? 'mt-2.5' : 'mt-3'}`}>
          <span className={`text-sm font-semibold ${full ? 'max-w-[52%] leading-snug' : ''}`}>{sub}</span>
          {!full && (
            <span className="shrink-0 rounded-full border-2 border-dashed border-[var(--on-accent)]/35 px-2.5 py-0.5 font-display text-[0.68rem] font-extrabold tracking-[0.14em] uppercase opacity-70">
              6° gratis
            </span>
          )}
        </div>

        {full && (
          <span aria-hidden className={`absolute right-3 rotate-[-13deg] ${compact ? 'top-10' : 'top-11'}`}>
            <span
              className="animate-pop block rounded-[0.6rem] bg-[var(--accent)]/85 px-2.5 text-center font-display leading-none font-black"
              style={{ color: INK, border: `4px solid ${INK}`, boxShadow: '0 0 0 3px color-mix(in srgb, var(--accent) 85%, transparent)', animationDelay: '.2s' }}
            >
              <span className="block pt-1.5 text-[0.55rem] tracking-[0.22em] uppercase">{rewards > 1 ? `${rewards} clásicos` : 'Clásico'}</span>
              <span className={`block pb-1 tracking-[0.05em] ${compact ? 'text-[1.3rem]' : 'text-[1.55rem]'}`}>GRATIS</span>
            </span>
          </span>
        )}
      </div>
      {nextExpiry && !compact && <p className="mt-2 px-1 text-xs text-muted">Los sellos duran un año. El más viejo vence el {fmtDay(nextExpiry)}.</p>}
    </div>
  )
}
