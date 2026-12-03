import { accentVars } from '../lib/theme'
import { useEffect, useRef, useState } from 'react'

import QRCode from 'qrcode'
import { store } from '../lib/store'
import type { Board } from '../lib/types'
import type { Promo } from '../lib/pricing'
import { formatPrice } from '../lib/format'
import { useNow, usePolling, useTitle } from '../lib/hooks'
import { pollMs, useLive } from '../lib/live'
import { chime, unlockSound } from '../lib/notify'
import { Icon } from '../components/ui'
import Brand from '../components/Brand'
import { tvOf } from '../lib/tv'

type Called = { number: number; customerName: string }

const PROMO_MS = 8000 // cada cuánto cambia el combo del carrusel

/** Para una tele en el local: quién está en preparación y quién tiene que retirar. */
export default function Llamador() {
  const [board, setBoard] = useState<Board | null | undefined>(undefined)
  const seen = useRef<Set<number> | null>(null)
  const [queue, setQueue] = useState<Called[]>([]) // los que acaban de pasar a listo
  const [soundOn, setSoundOn] = useState(false)
  const [qr, setQr] = useState<string | null>(null)
  const idle = useIdleCursor()
  const portrait = usePortrait()
  const tv = board ? tvOf(board.shop) : null
  const vertical = tv ? (tv.orientation === 'auto' ? portrait : tv.orientation === 'vertical') : portrait

  const load = async () => setBoard(await store.getBoard())
  const live = useLive(() => { load().catch(() => {}) })
  usePolling(load, pollMs(live), [])
  useTitle(board ? `Llamador · ${board.shop.name}` : 'Llamador')

  // QR para pedir, que se muestra cuando no hay pedidos.
  useEffect(() => {
    QRCode.toDataURL(`${location.origin}/`, { margin: 1, width: 720, errorCorrectionLevel: 'M', color: { dark: '#141210', light: '#ffffff' } })
      .then(setQr)
      .catch(() => setQr(null))
  }, [])

  // Detectamos los que pasaron a "listo" desde la última vez.
  useEffect(() => {
    if (!board) return
    const now = new Set(board.ready.map((r) => r.number))
    if (seen.current) {
      const nuevos = board.ready.filter((r) => !seen.current!.has(r.number)).reverse()
      if (nuevos.length) setQueue((q) => [...q, ...nuevos])
    }
    seen.current = now
  }, [board])

  // Cartel grande: uno por vez, con sonido.
  const spot = queue[0] ?? null
  const spotMs = (tv?.spotSeconds ?? 5) * 1000
  const soundEnabled = (tv?.sound ?? true) && !board?.shop.muted
  useEffect(() => {
    if (!spot) return
    if (soundEnabled) chime()
    const t = setTimeout(() => setQueue((q) => q.slice(1)), spotMs)
    return () => clearTimeout(t)
  }, [spot, spotMs, soundEnabled])

  function activate() {
    unlockSound()
    setSoundOn(true)
    if (soundEnabled) chime()
    document.documentElement.requestFullscreen?.().catch(() => {})
  }

  if (board === undefined) return <div className="min-h-dvh bg-kitchen" />
  if (board === null) return <div className="grid min-h-dvh place-items-center bg-kitchen text-white/60">No existe el local</div>

  const empty = board.preparing.length === 0 && board.ready.length === 0

  return (
    <div
      style={accentVars(board.shop.accent, { '--u': vertical ? '1vh' : '1vw' })}
      className={`relative flex h-dvh flex-col overflow-hidden bg-kitchen text-white select-none ${idle ? 'cursor-none' : ''}`}
      onPointerDown={() => unlockSound()}
    >
      <Header name={board.shop.name} logo={board.shop.logoUrl} clock={tv!.clock} vertical={vertical} />

      {empty ? (
        <PromoCarousel promos={tv!.carousel ? board.promos ?? [] : []} qr={qr} vertical={vertical} mp={!!board.shop.mercadoPago} />
      ) : (
        <div className={`grid min-h-0 flex-1 gap-[calc(2.5*var(--u))] px-[calc(3.5*var(--u))] pt-[2vh] pb-[4vh] ${vertical ? 'grid-rows-[1fr_auto]' : 'grid-cols-[1fr_2fr]'}`}>
          <section className={`min-h-0 ${vertical ? 'order-2' : ''}`}>
            <h2 className="text-[calc(1.7*var(--u))] font-semibold uppercase tracking-[.2em] text-white/50">Preparando</h2>
            <ul className={`mt-[2.5vh] grid gap-x-[calc(1.5*var(--u))] gap-y-[2vh] ${vertical ? 'grid-cols-5' : 'grid-cols-3'}`}>
              {board.preparing.slice(0, 15).map((o) => (
                <li key={o.number} className="font-display text-[calc(5*var(--u))] leading-none font-bold tabular-nums text-white/75">{o.number}</li>
              ))}
            </ul>
            {board.preparing.length > 15 && <p className="mt-[2vh] text-[calc(1.6*var(--u))] text-white/40">y {board.preparing.length - 15} más</p>}
          </section>

          <section className={`flex min-h-0 flex-col rounded-[calc(2*var(--u))] bg-[var(--accent)] p-[calc(2.5*var(--u))] text-[var(--on-accent)] shadow-2xl ${vertical ? 'order-1' : ''}`}>
            <h2 className="text-[calc(2*var(--u))] font-bold uppercase tracking-[.18em]">Retirá tu pedido</h2>
            {board.ready.length === 0 ? (
              <div className="flex-1" aria-hidden />
            ) : (
              <ul className={`mt-[3vh] grid content-start gap-x-[calc(3*var(--u))] gap-y-[3.5vh] ${vertical ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {board.ready.slice(0, vertical ? 4 : 6).map((o, i, list) => (
                  <li key={o.number} className={`flex min-w-0 items-baseline gap-[calc(1.4*var(--u))] ${i === 0 ? 'animate-pop' : ''}`}>
                    <span className={`font-display leading-[.85] font-extrabold tabular-nums ${list.length <= 2 ? 'text-[calc(12*var(--u))]' : list.length <= 4 ? 'text-[calc(10*var(--u))]' : 'text-[calc(8.5*var(--u))]'}`}>{o.number}</span>
                    <span className={`min-w-0 truncate font-semibold ${list.length <= 2 ? 'text-[calc(3.4*var(--u))]' : 'text-[calc(2.8*var(--u))]'}`}>{o.customerName}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {spot && <Spotlight key={`${spot.number}-${queue.length}`} called={spot} />}

      {!soundOn && (
        <button
          onClick={activate}
          className="absolute right-[calc(2*var(--u))] bottom-[2vh] z-30 flex items-center gap-2 rounded-full bg-white/10 px-5 py-3 text-base font-semibold text-white/80 backdrop-blur hover:bg-white/20"
        >
          <Icon name="fullscreen" className="size-5" /> {soundEnabled ? 'Activar sonido y pantalla completa' : 'Pantalla completa'}
        </button>
      )}
    </div>
  )
}

function Header({ name, logo, clock, vertical }: { name: string; logo?: string | null; clock: boolean; vertical: boolean }) {
  const now = useNow(15_000)
  const time = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires' }).format(now)
  return (
    <header className="flex items-center justify-between gap-[calc(2*var(--u))] px-[calc(3.5*var(--u))] pt-[3vh]">
      <div className="min-w-0">
        <Brand name={name} logoUrl={logo} light sub className="text-[calc(3.4*var(--u))]" />
      </div>
      <div className="flex shrink-0 items-center gap-[calc(2*var(--u))] text-white/50">
        {!vertical && <p className="text-[calc(1.4*var(--u))]">Mirá tu número en el comprobante</p>}
        {clock && <p className="font-display text-[calc(2.6*var(--u))] font-bold tabular-nums text-white/80">{time}</p>}
      </div>
    </header>
  )
}

/** Cartel a pantalla completa cuando un pedido pasa a "listo". */
function Spotlight({ called }: { called: Called }) {
  return (
    <div className="absolute inset-0 z-20 grid place-items-center overflow-hidden bg-[var(--accent)] text-[var(--on-accent)] animate-spot-in" role="status" aria-live="assertive">
      <span className="absolute size-[calc(40*var(--u))] rounded-full border-[calc(0.6*var(--u))] border-current/30 animate-ring" />
      <span className="absolute size-[calc(40*var(--u))] rounded-full border-[calc(0.6*var(--u))] border-current/20 animate-ring [animation-delay:.6s]" />
      <div className="relative text-center">
        <p className="text-[calc(3.4*var(--u))] font-bold uppercase tracking-[.3em] opacity-90">¡Listo!</p>
        <p className="font-display text-[calc(26*var(--u))] leading-[.85] font-extrabold tabular-nums animate-pop">{called.number}</p>
        <p className="mt-[2vh] text-[calc(5*var(--u))] font-bold">{called.customerName}</p>
        <p className="mt-[1vh] text-[calc(2*var(--u))] opacity-80">Acercate al mostrador a retirarlo</p>
      </div>
    </div>
  )
}

/** Sin pedidos: los combos van pasando, con el QR para pedir. */
function PromoCarousel({ promos, qr, vertical, mp }: { promos: Promo[]; qr: string | null; vertical: boolean; mp: boolean }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (promos.length < 2) return
    const t = setInterval(() => setI((x) => (x + 1) % promos.length), PROMO_MS)
    return () => clearInterval(t)
  }, [promos.length])
  const p = promos[i % Math.max(1, promos.length)]

  return (
    <div className={`grid min-h-0 flex-1 items-center gap-[calc(4*var(--u))] px-[calc(5*var(--u))] pb-[5vh] ${vertical ? 'grid-rows-[1fr_auto] content-center' : 'grid-cols-[3fr_2fr]'}`}>
      {p ? (
        <div key={i} className="animate-slide-in">
          <h2 className="titulo text-[calc(6*var(--u))]">{p.name}</h2>
          {p.description && <p className={`mt-[2vh] text-[calc(2*var(--u))] text-white/70 ${vertical ? '' : 'max-w-[calc(40*var(--u))]'}`}>{p.description}</p>}
          <ul className="mt-[3vh] flex flex-wrap gap-[calc(0.8*var(--u))]">
            {p.items.map((it, k) => (
              <li key={k} className="rounded-full bg-white/10 px-[calc(1.4*var(--u))] py-[0.8vh] text-[calc(1.7*var(--u))] font-semibold">{it}</li>
            ))}
          </ul>
          <p className="mt-[4vh] flex items-center gap-[calc(1.5*var(--u))]">
            <span className="pastilla text-[calc(6*var(--u))] leading-none">{formatPrice(p.price)}</span>
            {p.regular && <span className="text-[calc(2.6*var(--u))] font-semibold text-white/40 tabular-nums line-through">{formatPrice(p.regular)}</span>}
          </p>
          {promos.length > 1 && (
            <div className="mt-[4vh] flex gap-[calc(0.6*var(--u))]" aria-hidden>
              {promos.map((_, k) => (
                <span key={k} className={`h-[0.7vh] rounded-full transition-all ${k === i % promos.length ? 'w-[calc(3*var(--u))] bg-white' : 'w-[calc(1*var(--u))] bg-white/25'}`} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div>
          <h2 className="titulo text-[calc(6*var(--u))]">Armá tu sándwich como quieras</h2>
          <p className="mt-[3vh] text-[calc(2.4*var(--u))] text-white/70">Elegís pan, fiambre y todo lo demás desde el celular.</p>
        </div>
      )}

      <div className="flex flex-col items-center">
        {qr && <img src={qr} alt="QR para pedir" className="w-[calc(24*var(--u))] rounded-[calc(1.5*var(--u))] bg-white p-[calc(1*var(--u))] shadow-2xl" />}
        <p className="mt-[3vh] text-center font-display text-[calc(2.6*var(--u))] font-bold">Escaneá y pedí</p>
        <p className="text-center text-[calc(1.6*var(--u))] text-white/60">{mp ? 'Pagás en caja o con Mercado Pago y te avisamos acá' : 'Pagás en caja y te avisamos acá'}</p>
      </div>
    </div>
  )
}

/** Esconde el puntero del mouse si no se mueve (para que no quede en la tele). */
function useIdleCursor() {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const wake = () => { setIdle(false); clearTimeout(t); t = setTimeout(() => setIdle(true), 3000) }
    wake()
    window.addEventListener('pointermove', wake)
    return () => { clearTimeout(t); window.removeEventListener('pointermove', wake) }
  }, [])
  return idle
}

/** ¿La pantalla está parada (más alta que ancha)? */
function usePortrait() {
  const get = () => typeof window !== 'undefined' && window.innerHeight > window.innerWidth
  const [p, setP] = useState(get)
  useEffect(() => {
    const on = () => setP(get())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return p
}
