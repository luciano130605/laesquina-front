import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { accentVars } from '../lib/theme'
import { useShop } from '../lib/useShop'
import { useTitle } from '../lib/hooks'
import { store } from '../lib/store'
import { WINBACK_REASONS } from '../lib/loyalty'
import Brand from '../components/Brand'

/** "¿Por qué dejaste de venir?": lo abre el push o el mail. Un toque y listo. */
export default function Volve() {
  const { token = '' } = useParams()
  const shop = useShop()
  const [name, setName] = useState<string | null | undefined>(undefined)
  const [reason, setReason] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)
  useTitle(shop ? shop.name : null)

  useEffect(() => {
    store.getWinback(token).then((r) => setName(r.name)).catch(() => setName(null))
  }, [token])

  async function send() {
    if (!reason) return
    setState('sending')
    setError(null)
    try {
      await store.answerWinback(token, reason, comment)
      setState('done')
    } catch (e) {
      setError((e as Error).message)
      setState('idle')
    }
  }

  return (
    <div style={shop ? accentVars(shop.accent) : undefined} className="deli-bg min-h-dvh text-cream">
      <div className="mx-auto max-w-md px-6 pt-10 pb-10">
        {shop && <Brand name={shop.name} logoUrl={shop.logoUrl} light sub className="text-[2rem]" />}
        {name === undefined ? (
          <p className="mt-10 text-cream/70">Cargando…</p>
        ) : name === null ? (
          <>
            <p className="mt-10 titulo text-2xl">Este link ya no sirve</p>
            <p className="mt-2 text-cream/75">Puede que ya nos hayas respondido. ¡Gracias igual!</p>
            <Link to="/" className="mt-6 inline-block rounded-2xl bg-[var(--accent)] px-6 py-3.5 font-bold text-[var(--on-accent)]">Ver el menú</Link>
          </>
        ) : state === 'done' ? (
          <>
            <p className="mt-10 titulo text-[2rem] leading-tight">¡Gracias, {name}!</p>
            <p className="mt-3 text-lg text-cream/80">Lo vamos a tener en cuenta. Cuando quieras, acá estamos.</p>
            <Link to="/" className="mt-8 block rounded-2xl bg-[var(--accent)] py-4 text-center text-lg font-bold text-[var(--on-accent)]">Ver el menú</Link>
          </>
        ) : (
          <>
            <p className="mt-10 titulo text-[2rem] leading-tight">{name}, ¿por qué dejaste de venir?</p>
            <p className="mt-2 text-cream/75">Tocá una opción. Nos ayuda a mejorar.</p>
            <div className="mt-6 grid gap-2" role="radiogroup" aria-label="Motivo">
              {WINBACK_REASONS.map((r) => (
                <button
                  key={r}
                  role="radio"
                  aria-checked={reason === r}
                  onClick={() => setReason(r)}
                  className={`rounded-2xl px-4 py-3.5 text-left text-lg font-semibold ring-1 transition ${reason === r ? 'bg-[var(--accent)] text-[var(--on-accent)] ring-[var(--accent)]' : 'bg-card text-cream ring-line'}`}
                >
                  {r}
                </button>
              ))}
            </div>
            <label className="mt-4 block">
              <span className="text-sm font-semibold text-cream/80">¿Algo más? (opcional)</span>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value.slice(0, 300))}
                rows={3}
                className="mt-1 w-full rounded-2xl bg-card px-4 py-3 text-base text-cream ring-1 ring-line outline-none placeholder:text-cream/40 focus:ring-[var(--accent)]"
                placeholder="Contanos lo que quieras"
              />
            </label>
            {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{error}</p>}
            <button
              onClick={send}
              disabled={!reason || state === 'sending'}
              className="mt-5 w-full rounded-2xl bg-[var(--accent)] py-4 text-lg font-bold text-[var(--on-accent)] disabled:opacity-40"
            >
              {state === 'sending' ? 'Enviando…' : 'Enviar'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
