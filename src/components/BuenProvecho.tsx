import { accentVars } from '../lib/theme'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { PublicOrder } from '../lib/types'
import { formatPrice, formatTime } from '../lib/format'
import { copyReceipt, downloadReceipt } from '../lib/receipt'
import { instagramUrl } from '../lib/social'
import { OrderLines } from './OrderLines'
import RateCard from './RateCard'
import { Icon } from './ui'
import Brand from './Brand'
import Collapse from './Collapse'
import CuentaCard from './CuentaCard'
import { store } from '../lib/store'
import { Discounts } from './OrderLines'

/** Cuando el cliente ya recibió su pedido: cierre lindo, calificación, redes y el comprobante. */
export default function BuenProvecho({ order, onRated }: { order: PublicOrder; onRated: (o: PublicOrder) => void }) {
  const [showTicket, setShowTicket] = useState(false)
  const [done, setDone] = useState<null | 'copied' | 'downloaded' | 'error'>(null)
  const { shop } = order

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(null), 2200)
    return () => clearTimeout(t)
  }, [done])

  const copy = async () => setDone((await copyReceipt(order)) ? 'copied' : 'error')
  const download = async () => {
    try {
      await downloadReceipt(order, shop.accent)
      setDone('downloaded')
    } catch {
      setDone('error')
    }
  }

  const rise = (delay: number) => ({ animationDelay: `${delay}s` })

  return (
    <div style={accentVars(shop.accent)} className="relative min-h-dvh overflow-hidden bg-paper text-ink">
      <Confetti accent={shop.accent} />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex justify-center">
          <Brand name={shop.name} logoUrl={shop.logoUrl} light sub className="text-[1.9rem]" />
        </div>

        <div className="mt-6 flex justify-center" aria-hidden>
          <Sandwich />
        </div>

        <h1 className="titulo mt-4 text-center text-[2.4rem] animate-rise" style={rise(0.55)}>¡Buen provecho!</h1>
        <p className="mt-2 text-center font-display text-xs font-semibold tracking-[0.3em] text-[var(--accent)] uppercase animate-rise" style={rise(0.65)}>
          Que lo disfrutes, {order.customerName}
        </p>

        <div className="mt-8 animate-rise" style={rise(0.8)}>
          <RateCard order={order} onRated={onRated} />
        </div>

        <div className="mt-3 animate-rise" style={rise(0.85)}>
          <CuentaCard order={order} onLinked={() => store.getOrder(order.id).then((o) => o && onRated(o)).catch(() => {})} />
        </div>

        {(shop.instagram || shop.googleReviewUrl) && (
          <div className="mt-3 grid gap-2 animate-rise" style={rise(0.9)}>
            {shop.googleReviewUrl && (
              <a
                href={shop.googleReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3.5 font-semibold ring-1 ring-line transition active:scale-[.98]"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-cream text-deli"><Icon name="google" className="size-5" /></span>
                <span className="flex-1 leading-tight">
                  Dejanos una reseña en Google
                  <span className="block text-sm font-normal text-muted">Nos ayuda un montón</span>
                </span>
                <Icon name="ext" className="size-4 text-muted" />
              </a>
            )}
            {shop.instagram && (
              <a
                href={instagramUrl(shop.instagram)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3.5 font-semibold ring-1 ring-line transition active:scale-[.98]"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f9ce34] via-[#ee2a7b] to-[#6228d7] text-white">
                  <Icon name="instagram" className="size-5" />
                </span>
                <span className="flex-1 leading-tight">
                  Seguinos en Instagram
                  <span className="block text-sm font-normal text-muted">@{shop.instagram}</span>
                </span>
                <Icon name="ext" className="size-4 text-muted" />
              </a>
            )}
          </div>
        )}

        {/* El comprobante, plegado: se abre para verlo, descargarlo o copiarlo. */}
        <section className="mt-6 animate-rise" style={rise(1)}>
          <button
            onClick={() => setShowTicket(!showTicket)}
            aria-expanded={showTicket}
            aria-controls="ticket"
            className="flex w-full items-center gap-3 rounded-2xl bg-card px-4 py-3.5 text-left ring-1 ring-line"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-display text-xs font-bold tracking-[0.2em] text-[var(--accent)] uppercase">Tu comprobante</span>
              <span className="block font-semibold">
                Pedido #{order.number} · <span className="tabular-nums">{formatPrice(order.total)}</span>
              </span>
            </span>
            <span className="flex items-center gap-1 text-sm font-semibold text-muted">
              {showTicket ? 'Achicar' : 'Ver'} <Icon name="down" className="chevron size-4" />
            </span>
          </button>
          <Collapse open={showTicket} id="ticket">
            <div className="pt-3">
              <article className="ticket-edge bg-card px-5 pt-5 pb-8">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-display text-3xl font-extrabold tabular-nums">#{order.number}</p>
                  <p className="text-sm text-muted">{order.customerName} · {formatTime(order.createdAt)}</p>
                </div>
                <hr className="my-3.5 border-t-2 border-dashed border-line" />
                <OrderLines lines={order.lines} />
                <Discounts order={order} />
                {order.note && (
                  <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-sm"><span className="font-semibold">Aclaración:</span> {order.note}</p>
                )}
                <hr className="my-3.5 border-t-2 border-dashed border-line" />
                <p className="flex items-center justify-between">
                  <span className="text-lg font-bold">Total</span>
                  <span className="pastilla text-xl">{formatPrice(order.total)}</span>
                </p>
              </article>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={download} className="rounded-2xl bg-card py-3 text-sm font-bold ring-1 ring-line transition active:scale-[.98]">
                  {done === 'downloaded' ? '¡Descargado!' : 'Descargar'}
                </button>
                <button onClick={copy} className="rounded-2xl bg-card py-3 text-sm font-bold ring-1 ring-line transition active:scale-[.98]">
                  {done === 'copied' ? '¡Copiado!' : 'Copiar'}
                </button>
              </div>
              {done === 'error' && (
                <p className="mt-2 text-center text-sm text-red-700" role="alert">No se pudo. Probá sacándole una captura.</p>
              )}
            </div>
          </Collapse>
        </section>

        <Link
          to="/"
          className="mt-6 block rounded-2xl bg-primary py-4 text-center text-lg font-bold text-on-primary transition active:scale-[.99]"
        >
          Hacer otro pedido
        </Link>
      </div>
    </div>
  )
}

/** Sánguche que cae y rebota. */
function Sandwich() {
  return (
    <svg viewBox="0 0 32 32" className="size-32 drop-shadow-xl animate-drop-bounce">
      <path d="M6 13c0-4 4.5-6 10-6s10 2 10 6z" fill="#f7d9a8" />
      <circle cx="12" cy="10" r=".6" fill="#c98b4a" /><circle cx="16" cy="9" r=".6" fill="#c98b4a" /><circle cx="20" cy="10.3" r=".6" fill="#c98b4a" />
      <rect x="5" y="14.5" width="22" height="2.5" rx="1.2" fill="#7ac74f" />
      <rect x="5.5" y="18" width="21" height="2.5" rx="1.2" fill="#e8a0a0" />
      <path d="M6 22h20c0 2-1.5 3-4 3H10c-2.5 0-4-1-4-3z" fill="#f7d9a8" />
    </svg>
  )
}

/** Confetti que cae una sola vez. */
function Confetti({ accent }: { accent: string }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.8,
        duration: 2.4 + Math.random() * 1.6,
        rotate: Math.random() * 360,
        drift: (Math.random() - 0.5) * 30,
        color: [accent, '#f6f0e6', accent, '#f7d9a8', '#7ac74f'][i % 5],
        w: 6 + Math.random() * 6,
      })),
    [accent],
  )
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="absolute -top-6 block rounded-[2px] animate-confetti"
          style={{
            left: `${p.left}%`,
            width: p.w,
            height: p.w * 1.6,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            ['--r' as string]: `${p.rotate}deg`,
            ['--dx' as string]: `${p.drift}vw`,
          }}
        />
      ))}
    </div>
  )
}
