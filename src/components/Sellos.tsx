import { STAMPS_FOR_REWARD } from '../lib/loyalty'

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })

/**
 * La tarjeta de sellos: 5 casilleros y el 6° (gratis). `added`: los que sumó este pedido,
 * resaltados con una animación.
 */
export default function Sellos({ stamps, rewards, nextExpiry, added = 0, compact = false }: {
  stamps: number
  rewards: number
  nextExpiry?: string | null
  added?: number
  compact?: boolean
}) {
  // Los sellos hacia el próximo premio (los que ya completaron un premio no se dibujan).
  const current = rewards > 0 && stamps % STAMPS_FOR_REWARD === 0 ? STAMPS_FOR_REWARD : stamps % STAMPS_FOR_REWARD
  const missing = STAMPS_FOR_REWARD - current
  const fresh = Math.min(added, current)
  return (
    <div>
      <div className="flex items-center gap-1.5" aria-label={`${current} de ${STAMPS_FOR_REWARD} sellos`}>
        {Array.from({ length: STAMPS_FOR_REWARD }, (_, i) => {
          const on = i < current
          const isNew = on && i >= current - fresh
          return (
            <span
              key={i}
              className={`grid aspect-square flex-1 place-items-center rounded-full font-display font-extrabold tabular-nums transition ${compact ? 'max-w-9 text-xs' : 'max-w-12 text-sm'} ${
                on ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'border-2 border-dashed border-line text-muted'
              } ${isNew ? 'animate-pop' : ''}`}
              style={isNew ? { animationDelay: `${0.25 + (i - (current - fresh)) * 0.18}s` } : undefined}
            >
              {i + 1}
            </span>
          )
        })}
        <span
          className={`grid aspect-square flex-1 place-items-center rounded-full text-center font-display font-extrabold leading-none uppercase ${compact ? 'max-w-9 text-[0.5rem]' : 'max-w-12 text-[0.6rem]'} ${
            rewards > 0 ? 'bg-ink text-[var(--accent)] ring-2 ring-[var(--accent)]' : 'bg-ink/[.06] text-muted'
          }`}
        >
          Gratis
        </span>
      </div>
      {!compact && (
        <p className="mt-3 text-sm">
          {rewards > 0
            ? <><strong>¡Tenés {rewards > 1 ? `${rewards} clásicos gratis` : 'un clásico gratis'}!</strong> Usalo en tu próximo pedido.</>
            : <>Te {missing === 1 ? 'falta 1 sánguche' : `faltan ${missing} sánguches`} para tu <strong>clásico gratis</strong>.</>}
          {nextExpiry && <span className="block text-xs text-muted">Los sellos duran un año. El más viejo vence el {fmtDay(nextExpiry)}.</span>}
        </p>
      )}
    </div>
  )
}
