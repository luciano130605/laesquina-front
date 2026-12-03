import { accentVars } from '../lib/theme'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { store } from '../lib/store'
import type { OrderStatus, PublicOrder } from '../lib/types'
import { EXPIRE_MINUTES, isForLater, payMethodLabel } from '../lib/types'
import { isExpired } from '../lib/pricing'
import { formatPrice, formatTime, pickupLong } from '../lib/format'
import { useNow, usePolling, useTitle } from '../lib/hooks'
import { pollMs, useLive } from '../lib/live'
import { Discounts, OrderLines } from '../components/OrderLines'
import { A11yToggle, Icon, ShopLogo } from '../components/ui'
import { useA11y } from '../lib/a11y'
import BuenProvecho from '../components/BuenProvecho'
import Collapse from '../components/Collapse'
import { etaMinutes } from '../lib/eta'
import { cartKey, lastCartKey, lastOrderKey } from '../lib/keys'
import { chime, dismissNotify, enableNotify, initialNotifyState, localReadyNotification, unlockSound, type NotifyState } from '../lib/notify'

const STEPS: { label: string; done: (s: OrderStatus) => boolean }[] = [
  { label: 'Pedido', done: () => true },
  { label: 'Pagado', done: (s) => ['paid', 'ready', 'delivered'].includes(s) },
  { label: 'Listo', done: (s) => ['ready', 'delivered'].includes(s) },
]

export default function Comprobante() {
  const { id = '' } = useParams()
  const [order, setOrder] = useState<PublicOrder | null | undefined>(undefined)
  const prevStatus = useRef<OrderStatus | null>(null)
  const [showDetail, setShowDetail] = useState(false)
  const nav = useNavigate()
  const [cancelling, setCancelling] = useState<'ask' | 'busy' | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [cancelledByMe, setCancelledByMe] = useState(false)
  const [picking, setPicking] = useState(false)
  const [notify, setNotify] = useState<NotifyState>(() => initialNotifyState(id))
  const [notifyBusy, setNotifyBusy] = useState(false)
  const autoSubscribed = useRef(false)
  const [a11y, toggleA11y] = useA11y()
  // La pantalla de "¡Pagado!" se muestra una vez por pedido (en esta pestaña).
  const [seenPaid, setSeenPaid] = useState(() => paidSeen(id))

  async function askNotify() {
    setNotifyBusy(true)
    try {
      setNotify(await enableNotify(id))
    } catch {
      setNotify('unsupported')
    } finally {
      setNotifyBusy(false)
    }
  }

  async function confirmPickup() {
    if (!order) return
    setPicking(true)
    try {
      await store.confirmPickup(order.id)
      setOrder({ ...order, status: 'delivered' })
    } catch (e) {
      setCancelError((e as Error).message)
    } finally {
      setPicking(false)
    }
  }

  async function cancel(fix: boolean) {
    if (!order) return
    setCancelling('busy')
    setCancelError(null)
    try {
      await store.cancelOrder(order.id)
      if (fix) {
        // Volvemos al carrito con lo mismo que había pedido, para corregirlo.
        if (localStorage.getItem(lastOrderKey()) === order.id) {
          const saved = localStorage.getItem(lastCartKey())
          if (saved) sessionStorage.setItem(cartKey(), JSON.stringify(JSON.parse(saved).lines ?? []))
        }
        nav(`/?revisar=1`)
        return
      }
      setOrder({ ...order, status: 'cancelled' })
      setCancelledByMe(true)
      setCancelling(null)
    } catch (e) {
      setCancelError((e as Error).message)
      setCancelling(null)
      setOrder(await store.getOrder(order.id).catch(() => order))
    }
  }
  const now = useNow(15_000)

  // Vuelta de Mercado Pago: le pedimos al servidor que consulte el pago (no confiamos en la URL).
  const [params, setParams] = useSearchParams()
  const [mpReturn, setMpReturn] = useState<'checking' | 'failed' | null>(() => (params.get('mp') ? 'checking' : null))
  useEffect(() => {
    if (!params.get('mp')) return
    const paymentId = params.get('payment_id') ?? params.get('collection_id')
    const status = params.get('status') ?? params.get('collection_status')
    const done = () => setParams({}, { replace: true })
    if (!paymentId || !/^\d+$/.test(paymentId) || status === 'null') {
      setMpReturn(status === 'rejected' || status === 'null' ? 'failed' : null)
      return done()
    }
    store.confirmMpReturn(id, paymentId)
      .then(() => store.getOrder(id))
      .then((o) => { if (o) setOrder(o); setMpReturn(o?.status === 'pending' && status !== 'approved' ? 'failed' : null) })
      .catch(() => setMpReturn(null))
      .finally(done)
  }, [id, params, setParams])

  const finished = order && (['delivered', 'cancelled'].includes(order.status) || isExpired(order, now))
  const reload = async () => {
    if (finished) return
    setOrder(await store.getOrder(id))
  }
  // Escucha al local: si cambia la cola, también se actualiza el tiempo estimado.
  const live = useLive(() => { reload().catch(() => {}) })
  usePolling(reload, pollMs(live), [id, finished])

  // Los navegadores solo dejan sonar después de un toque: lo habilitamos con el primero.
  useEffect(() => {
    const on = () => unlockSound()
    window.addEventListener('pointerdown', on, { once: true })
    return () => window.removeEventListener('pointerdown', on)
  }, [])

  // Si ya había aceptado notificaciones en otro pedido, lo suscribimos solo (sin volver a preguntar).
  useEffect(() => {
    if (!order || notify !== 'on' || autoSubscribed.current) return
    if (['delivered', 'cancelled'].includes(order.status)) return
    autoSubscribed.current = true
    enableNotify(order.id).then(setNotify).catch(() => setNotify('unsupported'))
  }, [order, notify])

  // Aviso cuando pasa a "listo": sonido, vibración y, si la página está en segundo plano, notificación.
  useEffect(() => {
    if (!order) return
    if (prevStatus.current && prevStatus.current !== 'ready' && order.status === 'ready') {
      // El local elige en Ajustes si el celular del cliente suena y/o vibra.
      if (order.shop.clientVibrate !== false) navigator.vibrate?.([300, 120, 300, 120, 600])
      if (order.shop.clientSound !== false) chime()
      // Si no hay push del servidor (modo demo), la notificación sale desde acá.
      if (document.hidden && !order.pushCount) {
        localReadyNotification(
          `¡Tu pedido #${order.number} está listo!`,
          `Retiralo en el mostrador de ${order.shop.name}, ${order.customerName}.`,
          location.pathname,
          `pedido-${order.id}`,
        )
      }
    }
    prevStatus.current = order.status
  }, [order])

  useTitle(
    order === undefined ? 'Cargando…' : order === null ? 'Pedido no encontrado'
      : order.status === 'ready' ? `¡Listo! · Pedido #${order.number}` : `Pedido #${order.number} · ${order.shop.name}`,
  )

  // Pestaña en segundo plano y pedido listo: el título titila hasta que vuelve.
  const isReady = order?.status === 'ready'
  useEffect(() => {
    if (!isReady) return
    const base = document.title
    let on = false
    const t = setInterval(() => {
      if (!document.hidden) { document.title = base; return }
      on = !on
      document.title = on ? '🔔 ¡LISTO! Retirá tu pedido' : base
    }, 1000)
    return () => { clearInterval(t); document.title = base }
  }, [isReady])

  // Mantener la pantalla prendida mientras espera.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<typeof lock> } }).wakeLock
    if (!finished && wl) wl.request('screen').then((l) => { lock = l }).catch(() => {})
    return () => { lock?.release().catch(() => {}) }
  }, [finished])

  if (order === undefined) return <div className="grid min-h-dvh place-items-center text-muted">Cargando…</div>
  if (order === null)
    return (
      <div className="grid min-h-dvh place-items-center px-8 text-center">
        <div>
          <p className="font-display text-3xl font-bold">No encontramos el pedido</p>
          <Link to="/" className="mt-4 inline-block font-semibold underline underline-offset-4">Hacer un pedido</Link>
        </div>
      </div>
    )

  const expired = isExpired(order, now)
  const minsLeft = Math.max(1, EXPIRE_MINUTES - Math.floor((now - new Date(order.createdAt).getTime()) / 60_000))
  const ready = order.status === 'ready'

  const itemCount = order.lines.reduce((n, l) => n + l.qty, 0)
  const paid = ['paid', 'ready', 'delivered'].includes(order.status)

  // Ya lo recibió: pantalla de cierre.
  if (order.status === 'delivered') return <BuenProvecho order={order} onRated={(o) => setOrder({ ...order, ...o })} />

  // ¡Listo!: todo amarillo con el número gigante.
  if (ready) return <Listo order={order} picking={picking} onPickup={confirmPickup} error={cancelError} />

  // Sin pagar (para ahora): el número grande para decir en la caja; Mercado Pago como alternativa.
  if (order.status === 'pending' && !expired && !order.pickupAt)
    return (
      <PorPagar
        order={order}
        minsLeft={minsLeft}
        mpState={mpReturn}
        error={cancelError}
        cancelling={cancelling}
        onCancel={() => { setCancelling('ask'); setCancelError(null) }}
        onCancelBack={() => setCancelling(null)}
        onCancelConfirm={cancel}
      />
    )

  // Recién pagado: el tilde y el número grande (una vez); después, "Preparando".
  if (order.status === 'paid') {
    const eta = order.pickupAt && isForLater(order, 20, now) ? null : etaMinutes(order, order.kitchen, now)
    const notifyCard = (
      <NotifyCard state={notify} busy={notifyBusy} onYes={askNotify} onNo={() => { dismissNotify(order.id); setNotify('dismissed') }} />
    )
    if (!seenPaid)
      return <Pagado order={order} notify={notifyCard} onContinue={() => { markPaidSeen(order.id); setSeenPaid(true) }} />
    return <Preparando order={order} eta={eta} now={now} notify={notifyCard} notifyOn={notify === 'on'} />
  }

  return (
    <div
      style={accentVars(order.shop.accent)}
      className={`flex min-h-dvh flex-col transition-colors duration-500 ${ready ? 'sobre-amarillo bg-[var(--accent)]' : 'bg-paper'}`}
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mb-3 flex items-center justify-between gap-3">
          {order.status === 'pending' && !expired && cancelling === null ? (
            <button onClick={() => { setCancelling('ask'); setCancelError(null) }} className="text-sm font-semibold text-muted underline underline-offset-4">
              Cancelar pedido
            </button>
          ) : <span />}
          <A11yToggle on={a11y} onToggle={toggleA11y} tone="light" />
        </div>
        {order.status === 'pending' && !expired && cancelling !== null && (
          <div className="mb-4" id="cancelar">
            {(
              <div className="rounded-2xl bg-card p-4 ring-1 ring-line" role="alertdialog" aria-label="Cancelar pedido">
                <p className="font-semibold">¿Cancelás el pedido #{order.number}?</p>
                <p className="mt-0.5 text-sm text-muted">Como todavía no lo pagaste, no se preparó nada.</p>
                <div className="mt-3 grid gap-2">
                  <button
                    onClick={() => cancel(true)}
                    disabled={cancelling === 'busy'}
                    className="rounded-xl bg-primary py-3 text-sm font-bold text-on-primary disabled:opacity-50"
                  >
                    Cancelar y corregir el pedido
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => cancel(false)}
                      disabled={cancelling === 'busy'}
                      className="rounded-xl py-3 text-sm font-semibold text-red-700 ring-1 ring-red-200 disabled:opacity-50"
                    >
                      Sí, cancelar
                    </button>
                    <button onClick={() => setCancelling(null)} disabled={cancelling === 'busy'} className="rounded-xl py-3 text-sm font-semibold ring-1 ring-line">
                      No, volver
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        {cancelError && <p role="alert" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200">{cancelError}</p>}
        <Status order={order} expired={expired} minsLeft={minsLeft} eta={expired || (order.pickupAt && isForLater(order, 20, now)) ? null : etaMinutes(order, order.kitchen, now)} cancelledByMe={cancelledByMe} notifyOn={notify === 'on'} />
        {order.status === 'pending' && !expired && order.shop.mercadoPago && <PayWithMp orderId={order.id} total={order.total} state={mpReturn} />}
     

        {ready && (
          <button
            onClick={confirmPickup}
            disabled={picking}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-lg font-bold text-on-primary shadow-lg transition active:scale-[.98] disabled:opacity-60"
          >
            {picking ? 'Un segundo…' : 'Ya lo recibí'}
          </button>
        )}

        {!expired && order.status !== 'cancelled' && (
          // Los pasos como en la carta: círculos numerados unidos por una línea.
          <ol className="mt-5 grid grid-cols-3" aria-label="Estado del pedido">
            {STEPS.map((s, i) => {
              const done = s.done(order.status)
              const current = !done && STEPS[i - 1]?.done(order.status)
              return (
                <li key={s.label} className="relative flex flex-col items-center" aria-current={current ? 'step' : undefined}>
                  {i > 0 && (
                    <span
                      aria-hidden
                      className={`absolute top-4 right-1/2 h-0.5 w-full -translate-y-1/2 transition-colors duration-500 ${done ? 'bg-primary' : 'bg-line'}`}
                    />
                  )}
                  <span
                    className={`relative z-10 grid size-8 place-items-center rounded-full font-display text-sm font-extrabold transition-colors duration-500 ${
                      done ? 'bg-primary text-on-primary' : current ? 'bg-paper text-primary ring-2 ring-primary' : 'bg-paper text-muted ring-2 ring-line'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className={`mt-2 font-display text-[11px] font-bold tracking-[.16em] uppercase ${done || current ? '' : 'text-muted'}`}>
                    {s.label}
                    <span className="sr-only">{done ? ' (hecho)' : current ? ' (ahora)' : ''}</span>
                  </span>
                </li>
              )
            })}
          </ol>
        )}

        {!expired && order.status === 'pending' && (
          <NotifyCard
            state={notify}
            busy={notifyBusy}
            onYes={askNotify}
            onNo={() => { dismissNotify(order.id); setNotify('dismissed') }}
          />
        )}


        {/* El comprobante: compacto, con el detalle plegado */}
        <article className="ticket-edge mt-4 bg-card px-5 pt-5 pb-8 shadow-sm" aria-label="Comprobante">
          <header className="text-center">
            {order.shop.logoUrl && <ShopLogo url={order.shop.logoUrl} name={order.shop.name} className="mx-auto mb-2 size-12 rounded-xl" />}
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-muted">Pedido · {order.shop.name}</p>
            <p className={`font-display text-[4.5rem] leading-none font-extrabold tracking-tight tabular-nums ${expired || order.status === 'cancelled' ? 'text-muted line-through' : ''}`}>
              {order.number}
            </p>
            <p className="mt-1 text-lg font-bold">
              {order.customerName} <span className="text-sm font-medium text-muted">· {formatTime(order.createdAt)}</span>
            </p>
          </header>

          <hr className="my-3.5 border-t-2 border-dashed border-line" />

          <button
            onClick={() => setShowDetail(!showDetail)}
            aria-expanded={showDetail}
            aria-controls="detalle"
            className="flex w-full items-center justify-between gap-3 text-sm font-semibold"
          >
            <span>{itemCount} {itemCount === 1 ? 'producto' : 'productos'}</span>
            <span className="flex items-center gap-1 text-muted">
              {showDetail ? 'Ocultar' : 'Ver detalle'} <Icon name="down" className="chevron size-4" />
            </span>
          </button>
          <Collapse open={showDetail} id="detalle">
            <div className="pt-3">
              <OrderLines lines={order.lines} />
              <Discounts order={order} />
              {order.note && (
                <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-sm"><span className="font-semibold">Aclaración:</span> {order.note}</p>
              )}
            </div>
          </Collapse>

          <hr className="my-3.5 border-t-2 border-dashed border-line" />

          <div className="flex items-center justify-between">
            <span className="text-lg font-bold">Total</span>
            <span className="text-right">
              <span className="block font-display text-[1.75rem] leading-none font-extrabold tabular-nums">{formatPrice(order.total)}</span>
              {order.status === 'pending' && !expired && <span className="text-xs font-semibold text-[var(--accent)]">{order.pickupAt ? 'A pagar con Mercado Pago' : 'A pagar en caja'}</span>}
              {paid && <span className="text-xs font-semibold text-emerald-700">Pagado</span>}
            </span>
          </div>
        </article>


        <div className="mt-auto pt-4 text-center">
          <Link
            to="/"
            className={`text-sm font-semibold underline underline-offset-4 ${ready ? 'text-[var(--on-accent)]' : 'text-muted'}`}
          >
            Hacer otro pedido
          </Link>
        </div>
      </div>
    </div>
  )
}

/** "~8 min" (o "~0 min" si ya casi está). */
const etaText = (m: number) => `~${Math.max(0, m)} min`

function Eta({ minutes, label, tone }: { minutes: number; label: string; tone: 'light' | 'dark' }) {
  return (
    <p className={`mt-3 flex items-center gap-2 rounded-2xl px-3 py-2 ${tone === 'light' ? 'bg-white/15' : 'bg-paper/10'}`}>
      <Icon name="timer" className="size-5 shrink-0" />
      <span className="text-sm leading-tight">
        {label} <strong className="font-display text-lg tabular-nums">{etaText(minutes)}</strong>
      </span>
    </p>
  )
}

function Status({ order, expired, minsLeft, eta, cancelledByMe, notifyOn }: {
  order: PublicOrder; expired: boolean; minsLeft: number; eta: number | null; cancelledByMe: boolean; notifyOn: boolean
}) {
  if (expired)
    return (
      <Box title="Este pedido venció" tone="muted">
        Pasaron más de {EXPIRE_MINUTES} minutos sin pagarlo. Si todavía lo querés, hacé uno nuevo o avisá en la caja.
      </Box>
    )
  const pickup = order.pickupAt ? pickupLong(order.pickupAt) : null
  switch (order.status) {
    case 'pending':
      if (pickup)
        return (
          <Box title="Pagalo para confirmarlo" tone="accent">
            Es para retirar <strong>{pickup}</strong>. Pagás <strong className="tabular-nums">{formatPrice(order.total)}</strong> con Mercado Pago y te lo tenemos listo para esa hora. Si no lo pagás, vence en {minsLeft} min.
          </Box>
        )
      return (
        <Box title={order.shop.mercadoPago ? 'Pagá en la caja o con Mercado Pago' : 'Acercate a la caja'} tone="accent">
          En la caja decí tu número <strong className="tabular-nums">#{order.number}</strong> y abonás{' '}
          <strong className="tabular-nums">{formatPrice(order.total)}</strong>. Vence en {minsLeft} min.
          {eta !== null && <Eta minutes={eta} label="Si pagás ahora, está listo en" tone="light" />}
        </Box>
      )
    case 'paid':
      if (pickup && eta === null)
        return (
          <Box title={`¡Pagado! Retiralo ${pickup}`} tone="ink">
            Ya lo tiene la cocina y lo prepara para esa hora. Pasá directo al mostrador con tu número <strong className="tabular-nums">#{order.number}</strong>: no hace falta pasar por la caja.
          </Box>
        )
      return (
        <Box title="¡Pagado! Lo estamos preparando" tone="ink">
          {notifyOn
            ? 'Te mandamos una notificación al celular cuando esté listo.'
            : 'Dejá esta pantalla abierta: te avisamos acá cuando esté listo.'}
          {eta !== null && <Eta minutes={eta} label="Listo en" tone="dark" />}
        </Box>
      )
    case 'ready':
      return (
        <div className="animate-pop text-center text-[var(--on-accent)]" role="status" aria-live="assertive">
          <p className="font-display text-5xl font-extrabold leading-none tracking-tight">¡Listo!</p>
          <p className="mt-2 text-lg font-semibold opacity-85">Retiralo en el mostrador, {order.customerName}</p>
        </div>
      )
    case 'delivered':
      return (
        <div className="flex items-center gap-3 rounded-3xl bg-emerald-600 px-5 py-4 text-white" role="status">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-emerald-600">
            <Icon name="check" className="size-6" strokeWidth={3} />
          </span>
          <span>
            <span className="block font-display text-xl font-bold leading-tight">¡Recibido!</span>
            <span className="text-[15px] text-white/90">Que lo disfrutes, {order.customerName}.</span>
          </span>
        </div>
      )
    case 'cancelled':
      return cancelledByMe
        ? <Box title="Cancelaste el pedido" tone="muted">No se cobra ni se prepara nada. Si querés, hacé uno nuevo.</Box>
        : <Box title="Pedido cancelado" tone="muted">Si fue un error, consultá en la caja.</Box>
  }
}

function Box({ title, tone, live, children }: { title: string; tone: 'accent' | 'ink' | 'muted'; live?: boolean; children: ReactNode }) {
  const tones = {
    accent: 'bg-[var(--accent)] text-[var(--on-accent)]',
    ink: 'bg-primary text-on-primary',
    muted: 'bg-line/60 text-ink',
  }
  return (
    <div className={`rounded-3xl px-5 py-4 ${tones[tone]}`} role="status" aria-live="polite">
      <p className="flex items-center gap-2 font-display text-xl font-bold leading-tight">
        {live && (
          <span className="relative flex size-2.5 shrink-0">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60" />
            <span className="relative inline-flex size-2.5 rounded-full bg-current" />
          </span>
        )}
        {title}
      </p>
      <div className="mt-1 text-[15px] leading-snug opacity-90">{children}</div>
    </div>
  )
}

/** Le pregunta al cliente si quiere la notificación de "listo". */
function NotifyCard({ state, busy, onYes, onNo }: { state: NotifyState; busy: boolean; onYes: () => void; onNo: () => void }) {
  // iPhone sin agregar a inicio no puede recibir notificaciones: no mostramos nada.
  if (state === 'dismissed' || state === 'ios-install') return null

  if (state === 'on')
    return (
      <p className="mt-4 flex items-center gap-2.5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200" role="status">
        Te vamos a avisar con una notificación cuando esté listo.
      </p>
    )

  if (state === 'unsupported')
    return (
      <p className="mt-4 flex items-center gap-2.5 rounded-2xl bg-card px-4 py-3 text-sm text-muted ring-1 ring-line">
        <Icon name="bell" className="size-5 shrink-0" />
        Dejá esta pantalla abierta: cuando esté listo suena y vibra.
      </p>
    )

  if (state === 'denied')
    return (
      <div className="mt-4 rounded-2xl bg-card px-4 py-3 text-sm ring-1 ring-line" role="status">
        <p className="flex items-center gap-2 font-semibold"><Icon name="bell" className="size-5" /> Las notificaciones están bloqueadas</p>
        <p className="mt-1 text-muted">
          Podés activarlas desde el candado de la barra de direcciones. Si no, dejá esta pantalla abierta: cuando esté listo suena y vibra.
        </p>
      </div>
    )

  return (
    <div className="mt-4 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-line" role="dialog" aria-label="Avisarme cuando esté listo">
      <div>
        <p className="font-semibold leading-tight">¿Te avisamos cuando esté listo?</p>
        <p className="mt-0.5 text-sm text-muted">Te llega una notificación al celular, aunque tengas la pantalla apagada.</p>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        <button
          onClick={onYes}
          disabled={busy}
          className="rounded-xl bg-[var(--accent)] py-3 text-sm font-bold text-[var(--on-accent)] transition active:scale-[.98] disabled:opacity-60"
        >
          {busy ? 'Un segundo…' : 'Sí, avisame'}
        </button>
        <button onClick={onNo} disabled={busy} className="rounded-xl px-4 py-3 text-sm font-semibold text-muted ring-1 ring-line">
          No, gracias
        </button>
      </div>
    </div>
  )
}

/**
 * Pagar desde el celular con Mercado Pago. El servidor crea el link de pago con el
 * total del pedido (el navegador no manda montos) y, cuando se aprueba, el pedido
 * pasa solo a la cocina.
 */
function PayWithMp({ orderId, total, state }: { orderId: string; total: number; state: 'checking' | 'failed' | null }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function pay() {
    setBusy(true)
    setError(null)
    try {
      const { url } = await store.startMpCheckout(orderId)
      location.href = url
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  if (state === 'checking') return <p className="mt-3 rounded-2xl bg-card px-4 py-3 text-center font-semibold ring-1 ring-line">Revisando tu pago…</p>

  return (
    <div className="mt-3">
      {state === 'failed' && <p role="alert" className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200">El pago no se completó. Podés probar de nuevo o pagar en la caja.</p>}
      <button
        onClick={pay}
        disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#009ee3] px-4 py-4 text-lg font-bold text-white shadow-sm active:scale-[.99] disabled:opacity-60"
      >
        {busy ? 'Abriendo Mercado Pago…' : <>Pagar {formatPrice(total)} con Mercado Pago</>}
      </button>
      {error && <p role="alert" className="mt-2 text-center text-sm text-red-700">{error}</p>}
      <p className="mt-1.5 text-center text-xs text-muted">Cuando se apruebe, tu pedido pasa directo a la cocina.</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Pagado → Preparando → ¡Listo!

const PAID_KEY = (id: string) => `laesquina:pagado-visto:${id}`
function paidSeen(id: string) {
  try { return sessionStorage.getItem(PAID_KEY(id)) === '1' } catch { return false }
}
function markPaidSeen(id: string) {
  try { sessionStorage.setItem(PAID_KEY(id), '1') } catch { /* sin espacio */ }
}

/** Pantalla del cliente (fondo de la carta, contenido centrado y botón abajo). */
function Pantalla({ order, children, bottom, className = '' }: { order: PublicOrder; children: ReactNode; bottom: ReactNode; className?: string }) {
  return (
    <div style={accentVars(order.shop.accent)} className={`flex min-h-dvh flex-col bg-paper ${className}`}>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-4">{children}</div>
      <div className="sticky bottom-0 border-t border-line bg-paper">
        <div className="mx-auto w-full max-w-md px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{bottom}</div>
      </div>
    </div>
  )
}

function Pagado({ order, notify, onContinue }: { order: PublicOrder; notify: ReactNode; onContinue: () => void }) {
  const later = order.pickupAt ? pickupLong(order.pickupAt) : null
  return (
    <Pantalla
      order={order}
      bottom={<button onClick={onContinue} className="w-full rounded-2xl bg-[var(--accent)] py-4 text-lg font-bold text-[var(--on-accent)] active:scale-[.99]">Seguir mi pedido</button>}
    >
      <div className="flex flex-1 flex-col justify-center py-6 text-center" role="status" aria-live="polite">
        <span className="mx-auto grid size-24 place-items-center rounded-full bg-emerald-600 text-5xl font-black text-white animate-pop">✓</span>
        <p className="mt-6 titulo text-[2rem]">Pagado</p>
        <p className="mt-1 text-muted">{later ? `Lo retirás ${later}` : 'Ya está en la cocina'}</p>
        <p className="mt-6 font-display text-[7rem] leading-none font-extrabold tabular-nums text-[var(--accent)]">{order.number}</p>
        <p className="mt-1 text-sm text-muted">Tu número · {order.customerName}</p>
        <div className="text-left">{notify}</div>
      </div>
    </Pantalla>
  )
}

function Preparando({ order, eta, now, notify, notifyOn }: { order: PublicOrder; eta: number | null; now: number; notify: ReactNode; notifyOn: boolean }) {
  const [open, setOpen] = useState(false)
  const later = order.pickupAt && eta === null ? pickupLong(order.pickupAt) : null
  // Avance aproximado: lo que pasó desde que se pagó contra lo que falta.
  const since = order.paidAt ? Math.max(0, now - Date.parse(order.paidAt)) : 0
  const pct = eta === null ? 0.5 : Math.min(0.92, Math.max(0.12, since / (since + Math.max(1, eta) * 60_000)))
  const items = order.lines.reduce((n, l) => n + l.qty, 0)
  return (
    <Pantalla
      order={order}
      bottom={
        <>
          <button onClick={() => setOpen(!open)} aria-expanded={open} className="w-full rounded-2xl py-3.5 font-bold ring-1 ring-line">
            {open ? 'Ocultar comprobante' : 'Ver comprobante'}
          </button>
          <Link to="/" className="mt-2 block text-center text-sm font-semibold text-muted underline underline-offset-4">Hacer otro pedido</Link>
        </>
      }
    >
      <div className="flex items-center justify-between text-sm text-muted">
        <span>Pedido #{order.number}</span>
        <span>{order.customerName}</span>
      </div>
      <h1 className="mt-6 titulo text-[2.1rem]" role="status" aria-live="polite">{later ? 'Pagado' : 'Preparando'}</h1>
      <p className="mt-1 text-muted">
        {later ? `Lo tenemos listo ${later}.` : eta !== null ? <>Listo en <strong className="text-ink tabular-nums">~{Math.max(1, eta)} min</strong></> : 'Ya lo están armando.'}
      </p>
      <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-ink/[.08]" aria-hidden>
        <div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-700" style={{ width: `${Math.round(pct * 100)}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-xs font-semibold">
        <span className="text-[var(--accent)]">Pagado</span>
        <span className="text-[var(--accent)]">{later ? 'Programado' : 'Preparando'}</span>
        <span className="text-muted">Listo</span>
      </div>

      <div className="mt-6 rounded-2xl bg-card p-4 ring-1 ring-line">
        <p className="font-semibold">Te avisamos acá y en la tele del local</p>
        <p className="mt-0.5 text-sm text-muted">
          {notifyOn ? 'Te llega un aviso al celular cuando esté, aunque lo bloquees.' : 'Dejá esta pantalla abierta: suena y vibra cuando esté.'}
        </p>
      </div>
      {!notifyOn && notify}

      <div className="mt-3 rounded-2xl bg-card p-4 ring-1 ring-line">
        {open ? (
          <>
            <OrderLines lines={order.lines} />
            <Discounts order={order} />
            {order.note && <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-sm"><span className="font-semibold">Aclaración:</span> {order.note}</p>}
          </>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {order.lines.map((l, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{l.type === 'product' ? l.name : l.type === 'combo' ? l.name : l.preset ?? 'Sánguche armado'}</span>
                <span className="shrink-0 text-muted">x{l.qty}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-sm">
          <span className="text-muted">{items} {items === 1 ? 'producto' : 'productos'} · {payMethodLabel(order) || 'Pagado'}</span>
          <span className="font-display text-lg font-extrabold tabular-nums">{formatPrice(order.total)}</span>
        </div>
      </div>
    </Pantalla>
  )
}

function Listo({ order, picking, onPickup, error }: { order: PublicOrder; picking: boolean; onPickup: () => void; error: string | null }) {
  const stamps = order.linked ? order.stamps ?? 0 : 0
  return (
    <div style={accentVars(order.shop.accent)} className="sobre-amarillo flex min-h-dvh flex-col bg-[var(--accent)] text-[var(--on-accent)]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-8 text-center" role="status" aria-live="assertive">
        <p className="font-display text-xs font-extrabold tracking-[0.25em] uppercase">Listo para retirar</p>
        <p className="mt-2 font-display text-[9rem] leading-none font-extrabold tabular-nums animate-pop">{order.number}</p>
        <p className="mt-3 font-display text-2xl font-extrabold">{order.customerName}, ¡ya está!</p>
        <p className="mt-1 text-lg opacity-80">Retiralo en el mostrador</p>
        {stamps > 0 && (
          <p className="mx-auto mt-8 rounded-2xl bg-black/10 px-4 py-3 text-sm">
            <strong>+{stamps} {stamps === 1 ? 'sello' : 'sellos'}</strong> en tu tarjeta
          </p>
        )}
        {error && <p role="alert" className="mt-4 rounded-xl bg-white/70 px-3 py-2 text-sm font-medium">{error}</p>}
      </div>
      <div className="mx-auto w-full max-w-md px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          onClick={onPickup}
          disabled={picking}
          className="w-full rounded-2xl bg-[var(--on-accent)] py-4 text-lg font-bold text-[var(--accent)] active:scale-[.99] disabled:opacity-60"
        >
          {picking ? 'Un segundo…' : 'Ya lo retiré'}
        </button>
      </div>
    </div>
  )
}

/** Sin pagar: lo que hay que decir en la caja, enorme. Mercado Pago, abajo, como alternativa. */
function PorPagar({ order, minsLeft, mpState, error, cancelling, onCancel, onCancelBack, onCancelConfirm }: {
  order: PublicOrder; minsLeft: number; mpState: 'checking' | 'failed' | null; error: string | null
  cancelling: 'ask' | 'busy' | null; onCancel: () => void; onCancelBack: () => void; onCancelConfirm: (fix: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [mpError, setMpError] = useState<string | null>(null)
  const items = order.lines.reduce((n, l) => n + l.qty, 0)
  const names = order.lines.map((l) => (l.type === 'sandwich' ? l.preset ?? 'Sánguche armado' : l.name)).join(', ')

  async function pay() {
    setBusy(true)
    setMpError(null)
    try {
      location.href = (await store.startMpCheckout(order.id)).url
    } catch (e) {
      setMpError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Pantalla
      order={order}
      bottom={order.shop.mercadoPago ? (
        <>
          {mpState === 'failed' && <p role="alert" className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200">El pago no se completó. Probá de nuevo o pagá en la caja.</p>}
          {mpError && <p role="alert" className="mb-2 text-center text-sm text-red-700">{mpError}</p>}
          <button
            onClick={pay}
            disabled={busy || mpState === 'checking'}
            className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#009ee3] px-5 py-4 font-bold text-white active:scale-[.99] disabled:opacity-60"
          >
            <span className="whitespace-nowrap">{mpState === 'checking' ? 'Revisando tu pago…' : busy ? 'Abriendo Mercado Pago…' : 'O pagalo ya con Mercado Pago'}</span>
            <span aria-hidden>›</span>
          </button>
          <p className="mt-1.5 text-center text-xs text-muted">Con Mercado Pago pasa directo a la cocina</p>
        </>
      ) : (
        <Link to="/" className="block text-center text-sm font-semibold text-muted underline underline-offset-4">Hacer otro pedido</Link>
      )}
    >
      <div className="flex items-center justify-between text-sm text-muted">
        <button onClick={onCancel} className="font-semibold underline underline-offset-4">Cancelar pedido</button>
        <span>{order.customerName} · {formatTime(order.createdAt)}</span>
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200">{error}</p>}
      {cancelling !== null && (
        <div className="mt-3 rounded-2xl bg-card p-4 ring-1 ring-line" role="alertdialog" aria-label="Cancelar pedido">
          <p className="font-semibold">¿Cancelás el pedido #{order.number}?</p>
          <p className="mt-0.5 text-sm text-muted">Como todavía no lo pagaste, no se preparó nada.</p>
          <div className="mt-3 grid gap-2">
            <button onClick={() => onCancelConfirm(true)} disabled={cancelling === 'busy'} className="rounded-xl bg-[var(--accent)] py-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">
              Cancelar y corregir el pedido
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => onCancelConfirm(false)} disabled={cancelling === 'busy'} className="rounded-xl py-3 text-sm font-semibold text-red-400 ring-1 ring-line disabled:opacity-50">Sí, cancelar</button>
              <button onClick={onCancelBack} disabled={cancelling === 'busy'} className="rounded-xl py-3 text-sm font-semibold ring-1 ring-line">No, volver</button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-1 flex-col justify-center py-8 text-center" role="status" aria-live="polite">
        <p className="text-lg text-muted">En la caja decí tu número</p>
        <p className="mt-1 font-display text-[9rem] leading-none font-extrabold tabular-nums text-[var(--accent)]">{order.number}</p>
        <p className="mt-3 text-xl">
          y abonás <strong className="font-display text-2xl font-extrabold tabular-nums">{formatPrice(order.total)}</strong>
        </p>
        <p className="mt-1.5 text-sm text-muted">Vence en {minsLeft} min si no lo pagás</p>
      </div>

      <div className="mb-4 rounded-2xl bg-card p-4 ring-1 ring-line">
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-baseline gap-2 text-left text-sm">
          <span className="min-w-0 flex-1 truncate">
            <strong>{items} {items === 1 ? 'producto' : 'productos'}</strong>
            <span className="text-muted"> · {names}</span>
          </span>
          <span className="shrink-0 text-muted underline underline-offset-4">{open ? 'Ocultar' : 'Ver'}</span>
        </button>
        <Collapse open={open} id="detalle-pagar">
          <div className="pt-3">
            <OrderLines lines={order.lines} />
            <Discounts order={order} />
            {order.note && <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-sm"><span className="font-semibold">Aclaración:</span> {order.note}</p>}
          </div>
        </Collapse>
      </div>
    </Pantalla>
  )
}
