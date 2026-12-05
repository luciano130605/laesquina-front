import { useConfirm } from '../components/Confirm'
import { dayKeyAR, pickupShort } from '../lib/format'
import { CAJA_METHODS, PAY_METHOD_LABEL, cancelOpen, payMethodLabel, startBy } from '../lib/types'
import { accentVars } from '../lib/theme'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Order } from '../lib/types'
import { isExpired, minutesSince } from '../lib/pricing'
import { formatPrice } from '../lib/format'
import { useNow, useTitle } from '../lib/hooks'
import { useStaff } from '../lib/useStaff'
import { isShopOpen, nextOpening, scheduleOf } from '../lib/hours'
import { lineTitle } from '../components/OrderLines'
import { Icon } from '../components/ui'
import CajaPedidos from '../components/CajaPedidos'

export default function Caja() {
  const ask = useConfirm()
  const { shop, orders, error, setStatus } = useStaff()
  const [q, setQ] = useState('')
  const [showExpired, setShowExpired] = useState(false)
  const [view, setView] = useState<'cobrar' | 'pedidos'>(() => (new URLSearchParams(location.search).get('ver') === 'pedidos' ? 'pedidos' : 'cobrar'))
  const now = useNow(20_000)
  const lead = shop?.scheduling?.leadMinutes ?? 30
  useTitle(shop ? `Caja · ${shop.name}` : 'Caja')

  const match = (o: Order) => {
    const t = q.trim().toLowerCase()
    return !t || String(o.number) === t.replace('#', '') || o.customerName.toLowerCase().includes(t)
  }

  const groups = useMemo(() => {
    const todayKey = dayKeyAR(now)
    const today = orders.filter((o) => !o.day || o.day === todayKey)
    // Los programados se pagan con Mercado Pago: no van a "Por cobrar".
    // Los de a distancia se pagan con Mercado Pago desde el celular: no se cobran en la caja.
    const pending = today.filter((o) => o.status === 'pending' && !o.pickupAt && !o.remote)
    return {
      toCharge: pending.filter((o) => !isExpired(o, now)),
      expired: pending.filter((o) => isExpired(o, now)),
      cooking: today.filter((o) => o.status === 'paid').sort((a, b) => startBy(a).localeCompare(startBy(b))),
      ready: today.filter((o) => o.status === 'ready'),
      charged: today.filter((o) => ['paid', 'ready', 'delivered'].includes(o.status)),
      // Para retirar más tarde (hoy u otro día), pagados o esperando el pago.
      later: orders
        .filter((o) => o.pickupAt && (o.status === 'paid' || (o.status === 'pending' && !isExpired(o, now))))
        .sort((a, b) => (a.pickupAt ?? '').localeCompare(b.pickupAt ?? '')),
    }
  }, [orders, now])

  const cobrado = groups.charged.reduce((s, o) => s + o.total, 0)

  if (!shop) return <div className="grid min-h-dvh place-items-center text-muted">Cargando…</div>

  const toCharge = groups.toCharge.filter(match)

  return (
    <div style={accentVars(shop.accent)} className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
          <div className="mr-auto">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">Caja · {shop.name}</p>
            <p className="text-sm text-muted">
              Cobrado hoy <strong className="text-ink tabular-nums">{formatPrice(cobrado)}</strong> en {groups.charged.length} pedidos
            </p>
          </div>
          <div className="flex rounded-xl bg-card p-1 ring-1 ring-line" role="tablist" aria-label="Vista">
            {([['cobrar', 'Cobrar'], ['pedidos', 'Pedidos y datos']] as const).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={view === id}
                onClick={() => { setView(id); history.replaceState(null, '', id === 'pedidos' ? '?ver=pedidos' : location.pathname) }}
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-muted aria-selected:bg-ink aria-selected:text-paper"
              >
                {label}
              </button>
            ))}
          </div>
          {view === 'cobrar' && (
            <label className="relative w-full sm:w-72">
              <Icon name="search" className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar número o nombre"
                inputMode="search"
                aria-label="Buscar pedido"
                className="w-full rounded-xl border border-line bg-card py-2.5 pr-4 pl-11 text-lg outline-none focus:border-ink/50 focus:bg-card focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-ink)_8%,transparent)]"
              />
            </label>
          )}
          <Link to="/admin" className="text-sm font-semibold text-muted underline underline-offset-4">Panel</Link>
        </div>
        {!isShopOpen(shop, now) && (
          <p className="bg-amber-100 px-5 py-2 text-center text-sm font-medium text-amber-900">
            {scheduleOf(shop).auto
              ? `Fuera de horario: los clientes no pueden pedir.${nextOpening(scheduleOf(shop), now) ? ` Abre ${nextOpening(scheduleOf(shop), now)}.` : ''}`
              : 'El local figura cerrado: los clientes no pueden pedir. Abrilo desde el panel.'}
          </p>
        )}
        {error && <p className="bg-red-50 px-5 py-2 text-center text-sm text-red-800">{error}</p>}
      </header>

      {view === 'pedidos' ? (
        <div className="mx-auto max-w-6xl px-5 py-6">
          <CajaPedidos todayOrders={orders} now={now} />
        </div>
      ) : (
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-6 lg:grid-cols-[1fr_340px]">
          <section aria-labelledby="cobrar">
            <h2 id="cobrar" className="font-display text-2xl font-bold">
              Por cobrar <span className="text-muted tabular-nums">{groups.toCharge.length}</span>
            </h2>

            {toCharge.length === 0 ? (
              <p className="mt-6 rounded-2xl border-2 border-dashed border-line px-6 py-12 text-center text-muted">
                {q ? 'Ningún pedido coincide con la búsqueda.' : 'No hay pedidos esperando pago.'}
              </p>
            ) : (
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {toCharge.map((o) => (
                  <li key={o.id} className="flex flex-col rounded-2xl bg-card p-4 ring-1 ring-line">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-4xl leading-none font-extrabold tabular-nums">#{o.number}</p>
                        <p className="mt-1 truncate text-lg font-semibold">{o.customerName}</p>
                      </div>
                      <p className="shrink-0 text-sm text-muted">hace {minutesSince(o.createdAt, now)} min</p>
                    </div>
                    <ul className="mt-3 space-y-0.5 text-sm text-muted">
                      {o.lines.map((l, i) => (
                        <li key={i}>
                          {l.type === 'product' && l.qty > 1 ? `${l.qty} × ` : ''}{lineTitle(l)}
                          {l.type !== 'product' && l.reward && <span className="ml-1 font-bold text-ink">· premio (gratis)</span>}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                      <p className="font-display text-3xl font-extrabold tabular-nums">{formatPrice(o.total)}</p>
                      {!!o.discounts?.length && <p className="pb-1 text-right text-xs text-muted">{o.discounts.map((d) => d.label).join(' · ')}</p>}
                    </div>
                    {/* Un toque: cobrado y con qué pagó (sale en "Pedidos y datos"). */}
                    <p className="mt-3 text-xs font-semibold tracking-widest text-muted uppercase">Cobrado con</p>
                    <div className="mt-1.5 grid grid-cols-4 gap-1.5" role="group" aria-label={`Cobrar el pedido #${o.number}`}>
                      {CAJA_METHODS.map((m) => (
                        <button
                          key={m}
                          onClick={() => setStatus(o.id, 'paid', m)}
                          className="rounded-xl bg-emerald-600 px-1 py-3 text-sm font-bold text-white hover:bg-emerald-700 active:scale-[.97]"
                        >
                          {PAY_METHOD_LABEL[m]}
                        </button>
                      ))}
                    </div>
                    {cancelOpen(o.pickupAt, lead, now) ? (
                      <button
                        onClick={async () => { if (await ask({ title: `¿Cancelar el pedido #${o.number}?`, message: `${o.customerName} · todavía no lo pagó.`, confirmLabel: 'Cancelar pedido', danger: true, icon: 'x' })) setStatus(o.id, 'cancelled') }}
                        className="mt-2 self-start rounded-lg px-1 py-1 text-sm font-semibold text-muted underline underline-offset-4 hover:text-red-700"
                      >
                        Cancelar pedido
                      </button>
                    ) : (
                      <p className="mt-2 px-1 text-sm text-muted">Ya no se puede cancelar: falta menos de {lead === 60 ? '1 hora' : `${lead} min`} para la entrega.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {groups.expired.length > 0 && (
              <div className="mt-8">
                <button onClick={() => setShowExpired(!showExpired)} className="text-sm font-semibold text-muted">
                  {showExpired ? '▾' : '▸'} Vencidos sin pagar ({groups.expired.length})
                </button>
                {showExpired && (
                  <ul className="mt-2 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
                    {groups.expired.filter(match).map((o) => (
                      <li key={o.id} className="flex items-center gap-3 px-4 py-3">
                        <span className="w-12 font-bold tabular-nums text-muted">#{o.number}</span>
                        <span className="min-w-0 flex-1 truncate">{o.customerName}</span>
                        <span className="tabular-nums text-muted">{formatPrice(o.total)}</span>
                        <span className="flex items-center gap-1" role="group" aria-label={`Cobrar igual el #${o.number}`}>
                          <span className="mr-1 text-xs text-muted">Cobrar igual:</span>
                          {CAJA_METHODS.map((m) => (
                            <button key={m} onClick={() => setStatus(o.id, 'paid', m)} className="rounded-lg px-2 py-1.5 text-xs font-semibold ring-1 ring-line hover:bg-ink/5">
                              {PAY_METHOD_LABEL[m]}
                            </button>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          <aside className="space-y-8">
            {groups.later.length > 0 && (
              <section aria-labelledby="mas-tarde">
                <h2 id="mas-tarde" className="font-display text-xl font-bold">
                  Para más tarde <span className="text-muted tabular-nums">{groups.later.length}</span>
                </h2>
                <ul className="mt-3 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
                  {groups.later.map((o) => (
                    <li key={o.id} className="flex items-center gap-3 px-4 py-3">
                      <span className="w-24 shrink-0 font-display font-extrabold tabular-nums">{pickupShort(o.pickupAt!, now)}</span>
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-bold tabular-nums">#{o.number}</span> {o.customerName}
                      </span>
                      {o.status === 'paid'
                        ? <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-bold text-sky-800">Pagado MP</span>
                        : <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">Pagando…</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="listos">
              <h2 id="listos" className="font-display text-xl font-bold">
                Listos para entregar <span className="text-muted tabular-nums">{groups.ready.length}</span>
              </h2>
              <ul className="mt-3 space-y-2">
                {groups.ready.length === 0 && <li className="text-sm text-muted">Nada por ahora.</li>}
                {groups.ready.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 rounded-2xl bg-[var(--accent)] px-4 py-3 text-[var(--on-accent)]">
                    <span className="font-display text-2xl font-extrabold tabular-nums">#{o.number}</span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{o.customerName}</span>
                    <button onClick={() => setStatus(o.id, 'delivered')} className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-ink">
                      Entregado
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="cocina">
              <h2 id="cocina" className="font-display text-xl font-bold">
                En cocina <span className="text-muted tabular-nums">{groups.cooking.length}</span>
              </h2>
              <ul className="mt-3 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
                {groups.cooking.length === 0 && <li className="px-4 py-3 text-sm text-muted">Nada en preparación.</li>}
                {groups.cooking.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="w-12 font-bold tabular-nums">#{o.number}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {o.customerName}
                      {payMethodLabel(o) && <span className={`ml-1.5 rounded px-1.5 py-0.5 text-[11px] font-bold ${o.paidVia === 'mp' ? 'bg-sky-100 text-sky-800' : 'bg-ink/5 text-muted'}`}>{o.paidVia === 'mp' ? 'MP' : payMethodLabel(o)}</span>}
                    </span>
                    {o.pickupAt && <span className="shrink-0 rounded bg-ink px-1.5 py-0.5 text-[11px] font-bold text-paper" title="Para retirar a esta hora">{pickupShort(o.pickupAt, now)}</span>}
                    <span className="truncate text-sm text-muted">{o.cookName ?? 'Sin asignar'}</span>
                    <span className="text-sm text-muted tabular-nums">{minutesSince(o.paidAt, now)} min</span>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      )}
    </div>
  )
}
