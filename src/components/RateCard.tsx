import { useState } from 'react'
import { store } from '../lib/store'
import { RATING_TAGS, type PublicOrder } from '../lib/types'
import { Icon } from './ui'

const LABELS = ['', 'Muy malo', 'Malo', 'Normal', 'Bueno', '¡Excelente!']

/** Calificación del pedido. Aparece cuando está listo o entregado, una sola vez. */
export default function RateCard({ order, onRated }: { order: PublicOrder; onRated: (o: PublicOrder) => void }) {
  const [rating, setRating] = useState(0)
  const [tags, setTags] = useState<string[]>([])
  const [comment, setComment] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (order.rating)
    return (
      <div className="rounded-3xl bg-card p-5 text-center ring-1 ring-line">
        <Stars value={order.rating} size="size-6" />
        <p className="mt-2 titulo text-lg">¡Gracias por tu opinión!</p>
        <p className="text-sm text-muted">Nos ayuda a mejorar cada sánguche.</p>
      </div>
    )

  const options = rating >= 4 ? RATING_TAGS.good : RATING_TAGS.bad

  async function send() {
    setSending(true)
    setError(null)
    try {
      await store.rateOrder(order.id, { rating, tags, comment })
      onRated({ ...order, rating, ratingTags: tags, ratingComment: comment, ratedAt: new Date().toISOString() })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="rounded-3xl bg-card p-5 ring-1 ring-line" aria-labelledby="calificar">
      <h2 id="calificar" className="titulo text-lg">¿Qué tal estuvo?</h2>
      <p className="text-sm text-muted">Calificá tu pedido, te lleva 5 segundos.</p>

      <div className="mt-4 flex items-center justify-between" role="radiogroup" aria-label="Estrellas">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`}
            onClick={() => { setRating(n); if ((n >= 4) !== (rating >= 4)) setTags([]) }}
            className="grid size-12 place-items-center rounded-full transition active:scale-90"
          >
            <Icon
              name="star"
              filled={n <= rating}
              strokeWidth={1.6}
              className={`size-9 transition ${n <= rating ? 'text-amber-400' : 'text-line'}`}
            />
          </button>
        ))}
      </div>
      <p className="mt-1 h-5 text-center text-sm font-semibold" aria-live="polite">{LABELS[rating]}</p>

      {rating > 0 && (
        <>
          <p className="mt-4 text-sm font-semibold">{rating >= 4 ? '¿Qué te gustó?' : '¿Qué falló?'}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {options.map((t) => {
              const on = tags.includes(t)
              return (
                <button
                  key={t}
                  aria-pressed={on}
                  onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition ${on ? 'bg-primary text-on-primary ring-primary' : 'bg-paper ring-line'}`}
                >
                  {t}
                </button>
              )
            })}
          </div>
          <label className="mt-4 block">
            <span className="sr-only">Comentario</span>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 300))}
              rows={2}
              placeholder="Contanos algo más (opcional)"
              className="w-full resize-none rounded-xl border border-line bg-paper px-3 py-2.5 text-base outline-none placeholder:text-muted/70 focus:border-ink/50 focus:bg-card focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-ink)_8%,transparent)]"
            />
          </label>
          {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
          <button
            onClick={send}
            disabled={sending}
            className="mt-3 w-full rounded-2xl bg-primary py-3.5 font-bold text-on-primary transition disabled:opacity-50"
          >
            {sending ? 'Enviando…' : 'Enviar calificación'}
          </button>
        </>
      )}
    </section>
  )
}

export function Stars({ value, size = 'size-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name="star" filled={n <= Math.round(value)} className={`${size} ${n <= Math.round(value) ? 'text-amber-400' : 'text-line'}`} />
      ))}
    </span>
  )
}
