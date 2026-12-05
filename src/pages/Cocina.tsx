import { accentVars } from '../lib/theme'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { Cook, Order, OrderLine } from '../lib/types'
import { minutesSince, sandwichCount } from '../lib/pricing'
import { useNow, useTitle } from '../lib/hooks'
import { useStaff } from '../lib/useStaff'
import { closingTime, nextOpening } from '../lib/hours'
import { dayKeyAR, hhmm, pickupShort } from '../lib/format'
import { isForLater, startBy } from '../lib/types'
import { prepSummary } from '../lib/prep'
import { Icon } from '../components/ui'
import PassSheet from '../components/PassSheet'

const TABLET_KEY = 'laesquina:cocina-tablet'
const isTouch = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
/** /cocina/sin-asignar: solo los pedidos que no son de nadie. */
const UNASSIGNED = 'sin-asignar'
const ALL = 'todas'

/**
 * Pantalla oscura para la cocina. Solo pedidos ya cobrados, repartidos en una
 * casilla por persona (el más viejo primero). Cada uno puede pasar un pedido a otro.
 */
const LATER_KEY = 'le-cocina-para-despues'

export default function Cocina() {
  const { shop, orders, cooks, error, setStatus, assign, toggleCook } = useStaff()
  const now = useNow(20_000)
  // Qué muestra esta pantalla sale de la dirección: /cocina (todas) o /cocina/<persona> (su tablet).
  const { cookId } = useParams()
  const nav = useNavigate()
  // /cocina/todas = todas las casillas (la pantalla del encargado)
  const view = cookId === ALL ? '' : cookId ?? ''
  const myName = cooks.find((c) => c.id === cookId)?.name
  useTitle(myName ? `Cocina · ${myName}` : shop ? `Cocina · ${shop.name}` : 'Cocina')
  const [tablet, setTablet] = useState(() => {
    const saved = localStorage.getItem(TABLET_KEY)
    return saved === null ? isTouch() : saved === '1'
  })
  // Los pedidos para después (de grupo o de una persona) se pueden achicar a una fila chiquita.
  const [showLater, setShowLater] = useState(() => localStorage.getItem(LATER_KEY) !== 'chicos')
  const toggleLater = () => setShowLater((v) => {
    try { localStorage.setItem(LATER_KEY, v ? 'chicos' : 'grandes') } catch { /* sin espacio */ }
    return !v
  })
  const [undo, setUndo] = useState<Order | null>(null)
  const [teamOpen] = useState(false)
  const [passing, setPassing] = useState<Order | null>(null)
  const [passed, setPassed] = useState<{ order: Order; from: string | null; to: string } | null>(null)

  async function pass(o: Order, cookId: string | null) {
    setPassing(null)
    const to = cookId ? cooks.find((c) => c.id === cookId)?.name ?? 'otra persona' : 'Sin asignar'
    setUndo(null)
    setPassed({ order: o, from: o.cookId, to })
    await assign(o.id, cookId)
  }

  function toggleTablet() {
    const v = !tablet
    setTablet(v)
    try { localStorage.setItem(TABLET_KEY, v ? '1' : '0') } catch { /* sin espacio */ }
  }

  function changeView(v: string) {
    nav(`/cocina/${v || ALL}`)
  }

  /** Desde la pantalla "¿Quién está cocinando?": entra a su casilla (y lo pone en turno si no estaba). */
  function chooseCook(id: string) {
    const c = cooks.find((x) => x.id === id)
    // Los que tienen horario entran y salen solos; los demás entran al turno al elegirse.
    if (c && !c.active && !c.shifts) toggleCook(id, true)
    nav(`/cocina/${id}`)
  }

  function markReady(o: Order) {
    setPassed(null)
    setStatus(o.id, 'ready')
    setUndo(o)
  }

  // Los avisos con "Deshacer" duran unos segundos.
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 6000)
    return () => clearTimeout(t)
  }, [undo])
  useEffect(() => {
    if (!passed) return
    const t = setTimeout(() => setPassed(null), 6000)
    return () => clearTimeout(t)
  }, [passed])

  // La tablet no se apaga sola mientras está la cocina abierta.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<typeof lock> } }).wakeLock
    const get = () => { if (wl && document.visibilityState === 'visible') wl.request('screen').then((l) => { lock = l }).catch(() => { }) }
    get()
    document.addEventListener('visibilitychange', get)
    return () => { document.removeEventListener('visibilitychange', get); lock?.release().catch(() => { }) }
  }, [])

  // Si la persona elegida para esta pantalla ya no existe, mostramos todo.
  const viewValid = !view || view === UNASSIGNED || cooks.some((c) => c.id === view)

  const columns = useMemo(() => {
    const todayKey = dayKeyAR()
    // Hoy, ordenados por cuándo hay que empezarlos: los de ahora por orden de cobro y los
    // programados un rato antes de su horario. Así, si hay muchos, se organizan solos.
    const prep = shop?.scheduling?.prepMinutes ?? 20
    const cooking = orders
      .filter((o) => o.status === 'paid' && (!o.day || o.day <= todayKey))
      .sort((a, b) => startBy(a, prep).localeCompare(startBy(b, prep)))
    const known = new Set(cooks.map((c) => c.id))
    const cols: { id: string; name: string; active: boolean; orders: Order[] }[] = cooks
      .filter((c) => c.active || cooking.some((o) => o.cookId === c.id))
      .map((c) => ({ id: c.id, name: c.name, active: c.active, orders: cooking.filter((o) => o.cookId === c.id) }))
    const loose = cooking.filter((o) => !o.cookId || !known.has(o.cookId))
    if (loose.length || cols.length === 0) cols.push({ id: UNASSIGNED, name: 'Sin asignar', active: true, orders: loose })
    return cols
  }, [orders, cooks, shop?.scheduling?.prepMinutes])

  // Pagados para otro día: se ven abajo, para ir sabiendo.
  const otherDays = orders
    .filter((o) => o.status === 'paid' && o.day && o.day > dayKeyAR())
    .sort((a, b) => (a.pickupAt ?? '').localeCompare(b.pickupAt ?? ''))

  if (!shop) return <div className="grid min-h-dvh place-items-center bg-kitchen text-white/60">Cargando…</div>

  // Al abrir la cocina (por ejemplo, a la mañana): elegir quién usa la tablet.
  if (!cookId) return <WhoPicker cooks={cooks} orders={orders} onPick={chooseCook} onAll={() => changeView('')} accent={shop.accent} />

  const me = cooks.find((c) => c.id === view) ?? null
  // En la pantalla de una persona: su casilla y, si hay, los "sin asignar" para que los tome.
  const shown = !viewValid || !view ? columns
    : me ? columns.filter((c) => c.id === me.id || (c.id === UNASSIGNED && c.orders.length > 0))
      : columns.filter((c) => c.id === view)
  if (me && !shown.some((c) => c.id === me.id)) shown.unshift({ id: me.id, name: me.name, active: me.active, orders: [] })
  // Sánguches pendientes de cada persona (para elegir a quién pasarle un pedido).
  /** Si hay UNA sola persona más en turno, "Pasar" se lo da directo (con Deshacer). */
  const onlyOther = (o: Order) => {
    const others = cooks.filter((c) => c.active && c.id !== o.cookId)
    return others.length === 1 && o.cookId ? others[0] : null
  }
  const loads = new Map(columns.map((c) => [c.id, c.orders.reduce((n, o) => n + sandwichCount(o.lines), 0)]))
  const cookingCount = columns.reduce((n, c) => n + c.orders.length, 0)
  const recent = orders
    .filter((o) => o.status === 'ready' && (!me || o.cookId === me.id))
    .sort((a, b) => (b.readyAt ?? '').localeCompare(a.readyAt ?? ''))
    .slice(0, 6)
  const prepMinutes = shop.scheduling?.prepMinutes ?? 20
  const visibleColumns = shown.map((c) => ({ ...c, orders: showLater ? c.orders : c.orders.filter((o) => !isForLater(o, prepMinutes, now)) }))
  const laterCount = shown.reduce((n, c) => n + c.orders.filter((o) => isForLater(o, prepMinutes, now)).length, 0) + otherDays.length
  const shownOrders = visibleColumns.flatMap((c) => c.orders)
  // Achicados: hoy más tarde y otros días, en filas chiquitas por horario.
  const small = showLater ? [] : [
    ...shown.flatMap((c) => c.orders.filter((o) => isForLater(o, prepMinutes, now))),
    ...otherDays,
  ].sort((a, b) => (a.pickupAt ?? '').localeCompare(b.pickupAt ?? ''))

  return (
    <div style={accentVars(shop.accent)} className="flex min-h-dvh flex-col bg-kitchen text-white">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/10 px-5 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {me ? (
            <>
              <p className={`flex items-center gap-3 font-display font-bold ${tablet ? 'text-3xl' : 'text-2xl'}`}>
                <span className={`grid size-10 place-items-center rounded-full text-xl font-extrabold ${me.active ? 'bg-cheese text-ink' : 'bg-white/15 text-white/60'}`}>{me.name.slice(0, 1).toUpperCase()}</span>
                {me.name}
                <span className="text-white/40 tabular-nums">· {loads.get(me.id) ?? 0} para preparar</span>
              </p>
              {me.shifts ? (
                <span className={`flex items-center gap-2 rounded-full px-4 py-2 font-bold ${me.active ? 'bg-emerald-600' : 'ring-1 ring-white/20 text-white/60'}`}>
                  {shiftLabel(me, Date.now())}
                </span>
              ) : (
                <button
                  onClick={() => toggleCook(me.id, !me.active)}
                  aria-pressed={me.active}
                  className="flex items-center gap-2 rounded-full px-4 py-2 font-bold ring-1 ring-white/20 aria-pressed:bg-emerald-600 aria-pressed:ring-emerald-500"
                >
                  <span className={`size-2.5 rounded-full ${me.active ? 'bg-white' : 'bg-white/40'}`} />
                  {me.active ? 'En turno' : 'Fuera de turno · tocá para entrar'}
                </button>
              )}
            </>
          ) : (
            <p className={`flex items-center gap-2 font-display font-bold ${tablet ? 'text-3xl' : 'text-2xl'}`}>
              Cocina{' '}
              <span className="text-white/40 tabular-nums">· {cookingCount} en preparación</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            onClick={() => nav('/cocina')}
            className="flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-ink hover:bg-white/90"
          >
            Cambiar de persona
          </button>

          <HeaderButton onClick={toggleTablet} pressed={tablet}>
            <Icon name="tablet" className="size-5" /> <span className="hidden sm:inline">Modo tablet</span>
          </HeaderButton>
          <HeaderButton
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => { })}
          >
            <Icon name="fullscreen" className="size-5" />
          </HeaderButton>
        </div>
      </header>

      {teamOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-black/20 px-5 py-3">
          <span className="mr-1 text-sm font-semibold text-white/50">En turno:</span>
          {cooks.length === 0 && <span className="text-sm text-white/50">No hay personas cargadas. Agregalas en Panel → Equipo.</span>}
          {cooks.map((c) => (
            <button
              key={c.id}
              onClick={() => !c.shifts && toggleCook(c.id, !c.active)}
              disabled={!!c.shifts}
              title={c.shifts ? 'Tiene horario: entra y sale solo' : undefined}
              aria-pressed={c.active}
              className="flex items-center gap-2 rounded-full px-3.5 py-2 font-semibold text-white/60 ring-1 ring-white/15 aria-pressed:bg-emerald-600 aria-pressed:text-white aria-pressed:ring-emerald-500"
            >
              <span className={`size-2 rounded-full ${c.active ? 'bg-white' : 'bg-white/30'}`} />
              {c.name}
              {c.shifts && <span className="text-xs font-semibold opacity-70">· {shiftLabel(c, Date.now())}</span>}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert" className="bg-red-900/60 px-5 py-2 text-center text-sm">{error}</p>}

      <div className={`flex-1 ${tablet ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_340px]' : ''}`}>
        <main className={tablet ? 'p-4 sm:p-5' : 'p-5'}>
          {tablet && shownOrders.length > 0 && (
            <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-white/90">
              Deslizá un pedido: a la derecha, listo; a la izquierda, lo pasás
            </p>
          )}
          {laterCount > 0 && (
            <button onClick={toggleLater} aria-pressed={!showLater} className={`mb-4 rounded-xl bg-white/10 px-4 font-semibold text-white hover:bg-white/15 ${tablet ? 'py-3 text-base' : 'py-2 text-sm'}`}>
              {showLater ? 'Achicar' : 'Agrandar'} pedidos para después ({laterCount})
            </button>
          )}
          <div className={`grid items-start gap-4 ${shown.length > 1 ? (tablet ? '[grid-template-columns:repeat(auto-fit,minmax(340px,1fr))]' : '[grid-template-columns:repeat(auto-fit,minmax(290px,1fr))]') : ''}`}>
            {visibleColumns.map((col) => {
              const sandwiches = col.orders.reduce((n, o) => n + sandwichCount(o.lines), 0)
              return (
                <section key={col.id} aria-label={`Casilla de ${col.name}`} className="min-w-0 rounded-3xl bg-white/[.04] p-3 ring-1 ring-white/10">
                  <h2 className={`flex items-center justify-between gap-2 px-2 pb-3 font-display font-bold ${tablet ? 'text-2xl' : 'text-xl'}`}>
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={`size-2.5 shrink-0 rounded-full ${col.id === UNASSIGNED ? 'bg-white/40' : col.active ? 'bg-emerald-400' : 'bg-white/30'}`} />
                      <span className="truncate">{col.name}</span>
                      {!col.active && <span className="text-sm font-semibold text-white/40">fuera de turno</span>}
                    </span>
                    <span className="shrink-0 text-base text-white/50 tabular-nums">{sandwiches} {sandwiches === 1 ? 'sánguche' : 'sánguches'}</span>
                  </h2>
                  {col.orders.length === 0 ? (
                    <p className={`rounded-2xl border border-dashed border-white/15 px-4 py-8 text-center text-white/40 ${tablet ? 'text-xl' : ''}`}>
                      Nada por ahora
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {col.orders.map((o) => (
                        <li key={o.id}>
                          <SwipeToDone
                            enabled={tablet}
                            onDone={() => markReady(o)}
                            onPass={() => {
                              if (me && col.id === UNASSIGNED) return pass(o, me.id)
                              const other = onlyOther(o)
                              if (other) pass(o, other.id)
                              else setPassing(o)
                            }}
                            passLabel={me && col.id === UNASSIGNED ? 'Tomarlo' : onlyOther(o) ? `Pasar a ${onlyOther(o)!.name}` : 'Pasar a…'}
                            passLeaves={!!(me && col.id === UNASSIGNED) || !!onlyOther(o)}
                          >
                            <OrderCard
                              order={o}
                              mins={minutesSince(o.paidAt, now)}
                              tablet={tablet}
                              quickTo={onlyOther(o)?.name ?? null}
                              take={!!me && col.id === UNASSIGNED}
                              onReady={() => markReady(o)}
                              onPass={() => {
                                if (me && col.id === UNASSIGNED) return pass(o, me.id)
                                const other = onlyOther(o)
                                if (other) pass(o, other.id)
                                else setPassing(o)
                              }}
                            />
                          </SwipeToDone>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>

          {small.length > 0 && (
            <section className="mt-8">
              <h2 className="text-sm font-semibold uppercase tracking-widest text-white/40">Para después</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {small.map((o) => (
                  <li key={o.id} className={`flex items-center gap-2 rounded-xl bg-white/5 px-3 ${tablet ? 'py-2 text-lg' : 'py-1.5'}`}>
                    <span className="font-semibold text-cheese">{pickupShort(o.pickupAt!)}</span>
                    <span className="font-bold tabular-nums">#{o.number}</span>
                    <span className="text-white/60">{o.customerName} · {sandwichCount(o.lines)} {sandwichCount(o.lines) === 1 ? 'sánguche' : 'sánguches'}</span>
                    {o.groupId && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold text-white/70">Grupo</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {showLater && otherDays.length > 0 && (
            <section className="mt-10">
              <h2 className="text-sm font-semibold uppercase tracking-widest text-white/40">Para otro día</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {otherDays.map((o) => (
                  <li key={o.id} className={`flex items-center gap-2 rounded-xl bg-white/5 px-3 ${tablet ? 'py-2 text-lg' : 'py-1.5'}`}>
                    <span className="font-semibold text-cheese">{pickupShort(o.pickupAt!)}</span>
                    <span className="font-bold tabular-nums">#{o.number}</span>
                    <span className="text-white/60">{o.customerName} · {sandwichCount(o.lines)} {sandwichCount(o.lines) === 1 ? 'sánguche' : 'sánguches'}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {recent.length > 0 && (
            <section className="mt-10">
              <h2 className="text-sm font-semibold uppercase tracking-widest text-white/40">Recién terminados</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {recent.map((o) => (
                  <li key={o.id} className={`flex items-center gap-2 rounded-xl bg-white/5 pr-1.5 pl-3 ${tablet ? 'py-2 text-lg' : 'py-1.5'}`}>
                    <span className="font-bold tabular-nums">#{o.number}</span>
                    <span className="text-white/60">{o.customerName}</span>
                    {o.cookName && <span className="text-sm text-white/40">· {o.cookName}</span>}
                    <button
                      onClick={() => setStatus(o.id, 'paid')}
                      className={`flex items-center gap-1 rounded-lg font-semibold text-white/50 hover:bg-white/10 hover:text-white ${tablet ? 'px-3 py-2 text-sm' : 'px-2 py-1 text-xs'}`}
                    >
                      Deshacer
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>

        {tablet && shownOrders.length > 0 && <PrepPanel orders={shownOrders} />}
      </div>

      {passing && (
        <PassSheet
          order={passing}
          cooks={cooks}
          loads={loads}
          tablet={tablet}
          onPick={(id) => pass(passing, id)}
          onClose={() => setPassing(null)}
        />
      )}

      {passed && (
        <div className="fixed inset-x-0 bottom-5 z-20 flex justify-center px-4" role="status">
          <div className="flex items-center gap-4 rounded-2xl bg-white py-2 pr-2 pl-5 text-lg font-semibold text-ink shadow-2xl">
            <span><span className="tabular-nums">#{passed.order.number}</span> {passed.order.customerName} → <b>{passed.to}</b></span>
            <button
              onClick={() => { assign(passed.order.id, passed.from); setPassed(null) }}
              className="flex items-center gap-1.5 rounded-xl bg-ink px-4 py-3 font-bold text-paper"
            >
              Deshacer
            </button>
          </div>
        </div>
      )}

      {undo && (
        <div className="fixed inset-x-0 bottom-5 z-20 flex justify-center px-4" role="status">
          <div className="flex items-center gap-4 rounded-2xl bg-white py-2 pr-2 pl-5 text-lg font-semibold text-ink shadow-2xl">
            <span><span className="tabular-nums">#{undo.number}</span> {undo.customerName} · listo</span>
            <button
              onClick={() => { setStatus(undo.id, 'paid'); setUndo(null) }}
              className="flex items-center gap-1.5 rounded-xl bg-ink px-4 py-3 font-bold text-paper"
            >
              Deshacer
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function HeaderButton({ onClick, pressed, children }: { onClick: () => void; pressed?: boolean; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={pressed}
      className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-white/60 ring-1 ring-white/15 hover:text-white aria-pressed:bg-white aria-pressed:text-ink aria-pressed:ring-white"
    >
      {children}
    </button>
  )
}

function OrderCard({ order: o, mins, tablet, quickTo, take = false, onReady, onPass }: {
  order: Order; mins: number; tablet: boolean; quickTo: string | null
  /** En la pantalla de una persona, para los "sin asignar": "Lo tomo". */
  take?: boolean
  onReady: () => void; onPass: () => void
}) {
  // Los de ahora se ponen en rojo a los 10 min; los programados, si se pasó la hora de retiro.
  const late = o.pickupAt ? Date.now() > Date.parse(o.pickupAt) : mins >= 10
  const passes = (o.transfers ?? []).filter((t) => !t.auto).length
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-card text-ink">
      <div className={`flex items-baseline justify-between gap-3 px-4 ${tablet ? 'py-4' : 'py-3'} ${late ? 'bg-red-600 text-white' : 'bg-ink text-paper'}`}>
        <span className={`font-display leading-none font-extrabold tabular-nums ${tablet ? 'text-6xl' : 'text-4xl'}`}>#{o.number}</span>
        <span className={`min-w-0 flex-1 truncate font-semibold ${tablet ? 'text-2xl' : 'text-lg'}`}>{o.customerName}</span>
        {!o.pickupAt && <span className={`font-semibold tabular-nums opacity-80 ${tablet ? 'text-lg' : 'text-sm'}`}>{mins} min</span>}
      </div>
      {o.pickupAt && <PickupBadge at={o.pickupAt} tablet={tablet} />}
      <ul className="flex-1 divide-y divide-line px-4">
        {o.lines.map((l, i) => <KitchenLine key={i} line={l} tablet={tablet} />)}
      </ul>
      {o.note && (
        <p className={`mx-4 mb-3 flex items-start gap-2 rounded-lg bg-amber-200 px-3 py-2 font-semibold text-amber-950 ${tablet ? 'text-xl' : ''}`}>
          <Icon name="alert" className="mt-0.5 size-5 shrink-0" />{o.note}
        </p>
      )}
      <div className="m-3 mt-0 grid grid-cols-[auto_1fr] gap-2">
        <button
          onClick={onPass}
          className={`flex flex-col items-center justify-center rounded-xl bg-paper px-4 font-semibold leading-tight text-ink ring-1 ring-line hover:ring-ink active:scale-[.98] ${tablet ? 'min-w-28 text-lg' : 'min-w-20 text-sm'}`}
          aria-label={quickTo ? `Pasar el pedido #${o.number} a ${quickTo}` : `Pasar el pedido #${o.number} a otra persona`}
        >
          {take ? 'Lo tomo' : quickTo ? <>Pasar a<span className="max-w-28 truncate text-xs font-bold">{quickTo}</span></> : 'Pasar'}
          {passes > 0 && <span className="text-[11px] font-medium text-muted">pasado {passes}×</span>}
        </button>
        <button
          onClick={onReady}
          className={`flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] font-bold text-[var(--on-accent)] active:scale-[.99] ${tablet ? 'py-7 text-3xl' : 'py-4 text-lg'}`}
        >
          Listo
        </button>
      </div>
    </div>
  )
}

/**
 * Deslizar hacia la derecha para marcar listo. Detrás aparece "Listo" en verde.
 * El desplazamiento vertical sigue funcionando (para hacer scroll en la tablet).
 */
/**
 * En la tablet: deslizar a la derecha marca listo; a la izquierda, lo pasa (a la otra
 * persona, o abre a quién pasarlo si hay varias).
 */
function SwipeToDone({ enabled, onDone, onPass, passLabel, passLeaves, children }: {
  enabled: boolean
  onDone: () => void
  onPass?: () => void
  passLabel?: string
  /** El pase es directo (sale de esta casilla); si no, abre a quién pasarlo y la tarjeta vuelve. */
  passLeaves?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number; id: number; dragging: boolean } | null>(null)
  const [dx, setDx] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const width = () => ref.current?.offsetWidth ?? 300
  const THRESHOLD = 0.35

  if (!enabled) return <>{children}</>

  const progress = Math.min(1, Math.abs(dx) / (width() * THRESHOLD))

  return (
    <div className="relative h-full touch-pan-y overflow-hidden rounded-2xl select-none">
      <div
        aria-hidden
        className="absolute inset-0 flex items-center rounded-2xl bg-emerald-600 pl-8 font-display text-3xl font-extrabold text-white"
        style={{ opacity: dx > 0 ? 0.35 + 0.65 * progress : 0 }}
      >
        Listo
      </div>
      {onPass && (
        <div
          aria-hidden
          className="absolute inset-0 flex items-center justify-end rounded-2xl bg-sky-600 pr-8 text-right font-display text-3xl font-extrabold text-white"
          style={{ opacity: dx < 0 ? 0.35 + 0.65 * progress : 0 }}
        >
          {passLabel ?? 'Pasar'}
        </div>
      )}
      <div
        ref={ref}
        className="relative h-full"
        style={{
          transform: `translateX(${dx}px)`,
          transition: start.current?.dragging ? 'none' : 'transform 200ms ease',
          opacity: leaving ? 0 : 1,
        }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button') || leaving) return
          start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, dragging: false }
        }}
        onPointerMove={(e) => {
          const s = start.current
          if (!s || s.id !== e.pointerId) return
          const ddx = e.clientX - s.x
          const ddy = e.clientY - s.y
          if (!s.dragging) {
            if (Math.abs(ddy) > 12 && Math.abs(ddy) > Math.abs(ddx)) { start.current = null; return } // es scroll
            if (ddx < 10 && !(onPass && ddx < -10)) return
            s.dragging = true
            ref.current?.setPointerCapture(e.pointerId)
          }
          setDx(onPass ? ddx : Math.max(0, ddx))
        }}
        onPointerUp={() => {
          const s = start.current
          start.current = null
          if (!s?.dragging) return
          if (dx > width() * THRESHOLD) {
            setLeaving(true)
            setDx(width() * 1.1)
            setTimeout(onDone, 180)
          } else if (onPass && dx < -width() * THRESHOLD) {
            if (passLeaves) {
              setLeaving(true)
              setDx(-width() * 1.1)
              setTimeout(onPass, 180)
            } else {
              setDx(0)
              onPass()
            }
          } else {
            setDx(0)
          }
        }}
        onPointerCancel={() => { start.current = null; setDx(0) }}
      >
        {children}
      </div>
    </div>
  )
}

/** "Para preparar": todo lo que hay que hacer, sumado entre los pedidos en preparación. */
function PrepPanel({ orders }: { orders: Order[] }) {
  const s = prepSummary(orders)
  return (
    <aside className="border-t border-white/10 bg-black/20 p-5 lg:sticky lg:top-0 lg:max-h-dvh lg:overflow-y-auto lg:border-t-0 lg:border-l" aria-label="Para preparar">
      <h2 className="flex items-baseline justify-between font-display text-2xl font-bold">
        Para preparar
        <span className="text-lg text-white/50 tabular-nums">{s.sandwiches} {s.sandwiches === 1 ? 'sánguche' : 'sánguches'}</span>
      </h2>
      <div className="mt-4 space-y-5">
        {s.groups.map((g) => (
          <section key={g.name}>
            <h3 className="text-xs font-semibold uppercase tracking-widest text-white/40">{g.name}</h3>
            <ul className="mt-1.5 space-y-1">
              {g.items.map((i) => <PrepItem key={i.name} name={i.name} count={i.count} />)}
            </ul>
          </section>
        ))}
        {s.extras.length > 0 && (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-widest text-white/40">Bebidas</h3>
            <ul className="mt-1.5 space-y-1">
              {s.extras.map((i) => <PrepItem key={i.name} name={i.name} count={i.count} />)}
            </ul>
          </section>
        )}
      </div>
    </aside>
  )
}

function PrepItem({ name, count }: { name: string; count: number }) {
  return (
    <li className="flex items-center justify-between gap-3 text-xl">
      <span className="font-medium">{name}</span>
      <span className="grid min-w-11 place-items-center rounded-lg bg-white/10 px-2 py-0.5 font-display font-extrabold tabular-nums">×{count}</span>
    </li>
  )
}

function KitchenLine({ line, tablet }: { line: OrderLine; tablet: boolean }) {
  const who = line.who && (
    <p className={`mb-0.5 inline-block rounded-md bg-ink px-2 py-0.5 font-bold text-paper ${tablet ? 'text-base' : 'text-xs'}`}>Para {line.who}</p>
  )
  if (line.type === 'product')
    return (
      <li className={`py-3 font-semibold ${tablet ? 'text-2xl' : 'text-lg'}`}>
        {who && <div>{who}</div>}
        <span className="tabular-nums">{line.qty} ×</span> {line.name}
      </li>
    )
  // Agrupamos por paso: "Pan: Francés", "Salsas: Mayonesa, Alioli".
  const byGroup = new Map<string, string[]>()
  for (const o of line.options) byGroup.set(o.group, [...(byGroup.get(o.group) ?? []), o.name])
  return (
    <li className="py-3">
      {who}
      {line.type === 'combo' && (
        <p className={`font-bold uppercase tracking-wide text-[var(--accent)] ${tablet ? 'text-base' : 'text-sm'}`}>{line.name}</p>
      )}
      <p className={`font-bold ${tablet ? 'text-2xl' : 'text-lg'}`}>
        {line.qty > 1 && <span className="tabular-nums">{line.qty} × </span>}
        {line.preset ?? 'Sánguche armado'}
      </p>
      <dl className={`mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 ${tablet ? 'text-xl' : 'text-[15px]'}`}>
        {[...byGroup].map(([g, names]) => (
          <div key={g} className="contents">
            <dt className="text-muted">{g}</dt>
            <dd className="font-medium">{names.join(', ')}</dd>
          </div>
        ))}
      </dl>
      {line.type === 'combo' && line.products.length > 0 && (
        <p className={`mt-2 font-semibold ${tablet ? 'text-xl' : 'text-[15px]'}`}>+ {line.products.join(' + ')}</p>
      )}
    </li>
  )
}

/**
 * "¿Quién está cocinando?": la primera pantalla de la tablet de la cocina.
 * Cada uno toca su nombre y ve su casilla. Para cambiar de persona, "Cambiar de persona".
 */
function WhoPicker({ cooks, orders, onPick, onAll, accent }: {
  cooks: Cook[]; orders: Order[]; onPick: (id: string) => void; onAll: () => void; accent: string
}) {
  const pending = (id: string | null) =>
    orders.filter((o) => o.status === 'paid' && o.cookId === id).reduce((n, o) => n + sandwichCount(o.lines), 0)
  const loose = orders.filter((o) => o.status === 'paid' && !o.cookId).length
  return (
    <div style={accentVars(accent)} className="flex min-h-dvh flex-col bg-kitchen px-6 py-8 text-white">
      <div className="mx-auto w-full max-w-4xl flex-1">
        <p className="text-sm font-semibold uppercase tracking-[.2em] text-white/40">Cocina</p>
        <h1 className="mt-2 font-display text-5xl font-extrabold tracking-tight">¿Quién está cocinando?</h1>
        <p className="mt-2 text-lg text-white/50">Tocá tu nombre para ver tus pedidos.</p>

        {cooks.length === 0 ? (
          <p className="mt-10 rounded-3xl border border-dashed border-white/20 p-10 text-center text-xl text-white/50">
            Todavía no hay personas cargadas. Agregalas en <Link to="/admin?tab=equipo" className="font-semibold text-white underline underline-offset-4">Panel → Equipo</Link>.
          </p>
        ) : (
          <ul className="mt-8 grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))]">
            {cooks.map((c) => {
              const n = pending(c.id)
              return (
                <li key={c.id}>
                  <button
                    onClick={() => onPick(c.id)}
                    className="flex w-full flex-col items-center gap-3 rounded-3xl bg-white/[.06] px-4 py-7 ring-1 ring-white/10 transition hover:bg-white/10 hover:ring-white/30 active:scale-[.98]"
                  >
                    <span className={`grid size-24 place-items-center rounded-full font-display text-5xl font-extrabold ${c.active ? 'bg-cheese text-ink' : 'bg-white/10 text-white/60'}`}>
                      {c.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="max-w-full truncate font-display text-2xl font-bold">{c.name}</span>
                    <span className={`flex items-center gap-1.5 text-sm font-semibold ${c.active ? 'text-emerald-400' : 'text-white/40'}`}>
                      <span className={`size-2 rounded-full ${c.active ? 'bg-emerald-400' : 'bg-white/30'}`} />
                      {c.shifts ? shiftLabel(c, Date.now()) + (c.active && n ? ` · ${n} para preparar` : '') : c.active ? (n ? `En turno · ${n} para preparar` : 'En turno') : 'Fuera de turno'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="mx-auto mt-8 flex w-full max-w-4xl flex-wrap items-center justify-between gap-3">
        <button onClick={onAll} className="flex items-center gap-2 rounded-2xl px-5 py-3 font-semibold text-white/70 ring-1 ring-white/15 hover:text-white hover:ring-white/40">
          <Icon name="group" className="size-5" /> Ver todas las casillas{loose ? ` · ${loose} sin asignar` : ''}
        </button>
        <Link to="/admin" className="text-sm font-semibold text-white/40 underline underline-offset-4">Panel</Link>
      </div>
    </div>
  )
}

/** "Retira 13:30 · en 1 h 20 min": los programados muestran su horario bien grande. */
function PickupBadge({ at, tablet }: { at: string; tablet: boolean }) {
  const mins = Math.round((Date.parse(at) - Date.now()) / 60_000)
  const left = mins <= 0 ? 'ya está por venir' : mins < 60 ? `en ${mins} min` : `en ${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60} min` : ''}`
  const soon = mins <= 20
  return (
    <p className={`flex items-center gap-2 px-4 py-2 font-bold ${soon ? 'bg-cheese text-ink' : 'bg-sky-100 text-sky-900'} ${tablet ? 'text-xl' : ''}`}>
      <Icon name="clock" className="size-5 shrink-0" />
      Retira {hhmm(at)}
      <span className="font-semibold opacity-70">· {left}</span>
    </p>
  )
}

/** "En turno hasta 15:00" / "Entra mañana 09:00" para quien tiene horario. */
function shiftLabel(c: Cook, now: number) {
  if (!c.shifts) return c.active ? 'En turno' : 'Fuera de turno'
  const s = { auto: true, days: c.shifts }
  if (c.active) return `En turno hasta ${closingTime(s, now) ?? ''}`.trim()
  const next = nextOpening(s, now)
  return next ? `Entra ${next.replace(' a las ', ' ')}` : 'Fuera de turno'
}
