import { useEffect, useMemo, useState } from 'react'
import type { Catalog, Order, OrderLine } from '../lib/types'
import { payMethodLabel } from '../lib/types'
import { isExpired, sandwichCount } from '../lib/pricing'
import { formatPrice } from '../lib/format'
import { store } from '../lib/store'
import { ingredientsText, lineTitle } from './OrderLines'

/** Pestaña "Pedidos" de la caja: todos los pedidos con todos sus datos, resumen y descarga para Excel. */

type Preset = 'hoy' | 'ayer' | '7' | 'mes' | 'fecha'
type Filter = 'todos' | 'cobrados' | 'sinpagar' | 'cancelados'

const AR = 3 * 3600_000
const dayAR = (t = Date.now()) => new Date(t - AR).toISOString().slice(0, 10)
const addDays = (d: string, n: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * 86400_000).toISOString().slice(0, 10)
const time = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso)) : ''
const dateShort = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso))
const mins = (a: string | null | undefined, b: string | null | undefined) =>
  a && b ? Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000)) : null

const charged = (o: Order) => ['paid', 'ready', 'delivered'].includes(o.status)

function statusOf(o: Order, now: number): { label: string; cls: string } {
  switch (o.status) {
    case 'pending': return isExpired(o, now) ? { label: 'Vencido', cls: 'bg-ink/10 text-muted' } : { label: 'Sin pagar', cls: 'bg-amber-100 text-amber-900' }
    case 'paid': return { label: 'En cocina', cls: 'bg-sky-100 text-sky-900' }
    case 'ready': return { label: 'Listo', cls: 'bg-emerald-100 text-emerald-900' }
    case 'delivered': return { label: 'Entregado', cls: 'bg-emerald-600 text-white' }
    default: return { label: 'Cancelado', cls: 'bg-red-100 text-red-800' }
  }
}

const lineText = (l: OrderLine) => {
  const who = l.who ? `[${l.who}] ` : ''
  const qty = l.type === 'product' && l.qty > 1 ? `${l.qty} × ` : ''
  const ing = l.type !== 'product' ? ` (${ingredientsText(l)})` : ''
  return `${who}${qty}${lineTitle(l)}${ing}`
}

export default function CajaPedidos({ todayOrders, now }: { todayOrders: Order[]; now: number }) {
  const today = dayAR(now)
  const [preset, setPreset] = useState<Preset>('hoy')
  const [picked, setPicked] = useState(today)
  const [fetched, setFetched] = useState<Order[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('todos')
  const [q, setQ] = useState('')
  // El menú, para mostrar los ingredientes por paso en el mismo orden que el armado.
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  useEffect(() => { store.getCatalog().then(setCatalog).catch(() => {}) }, [])

  const [from, to] = useMemo((): [string, string] => {
    if (preset === 'ayer') return [addDays(today, -1), addDays(today, -1)]
    if (preset === '7') return [addDays(today, -6), today]
    if (preset === 'mes') return [`${today.slice(0, 8)}01`, today]
    if (preset === 'fecha') return [picked, picked]
    return [today, today]
  }, [preset, picked, today])

  const live = from === today && to === today
  // Si el rango incluye hoy, se vuelve a pedir cuando cambian los pedidos de hoy.
  const todayKey = todayOrders.map((o) => o.status).join()
  useEffect(() => {
    if (live) return setFetched(null)
    let alive = true
    setLoading(true)
    setError(null)
    store.listOrdersRange(from, to)
      .then((list) => alive && setFetched(list))
      .catch((e) => alive && setError((e as Error).message))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [from, to, live, to >= today ? todayKey : '']) // eslint-disable-line react-hooks/exhaustive-deps

  const all = live ? todayOrders : fetched ?? []
  const multiDay = from !== to

  const stats = useMemo(() => {
    const ok = all.filter(charged)
    const sold = ok.reduce((s, o) => s + o.total, 0)
    const cook = ok.map((o) => mins(o.paidAt, o.readyAt)).filter((m): m is number => m !== null)
    const rated = all.filter((o) => o.rating)
    const products = new Map<string, number>()
    const ingredients = new Map<string, number>()
    const hours = new Map<number, number>()
    // Ingredientes por paso (Pan, Fiambre…): nombre del paso → ingrediente → cantidad.
    const byGroup = new Map<string, Map<string, number>>()
    // Medios de pago: cuántos pedidos y cuánta plata.
    const pay = new Map<string, { n: number; amount: number }>()
    for (const o of ok) {
      const m = payMethodLabel(o) || 'Sin dato'
      const p = pay.get(m) ?? { n: 0, amount: 0 }
      pay.set(m, { n: p.n + 1, amount: p.amount + o.total })
      const h = Number(time(o.createdAt).slice(0, 2))
      hours.set(h, (hours.get(h) ?? 0) + 1)
      for (const l of o.lines) {
        products.set(lineTitle(l), (products.get(lineTitle(l)) ?? 0) + l.qty)
        if (l.type !== 'product') {
          for (const op of l.options) {
            ingredients.set(op.name, (ingredients.get(op.name) ?? 0) + l.qty)
            const g = byGroup.get(op.group) ?? new Map<string, number>()
            g.set(op.name, (g.get(op.name) ?? 0) + l.qty)
            byGroup.set(op.group, g)
          }
        }
      }
    }
    const top = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
    return {
      sold, count: ok.length, total: all.length,
      avg: ok.length ? sold / ok.length : 0,
      sandwiches: ok.reduce((s, o) => s + sandwichCount(o.lines), 0),
      cancelled: all.filter((o) => o.status === 'cancelled').length,
      unpaid: all.filter((o) => o.status === 'pending').length,
      cook: cook.length ? Math.round(cook.reduce((a, b) => a + b, 0) / cook.length) : null,
      rating: rated.length ? rated.reduce((s, o) => s + (o.rating ?? 0), 0) / rated.length : null,
      ratedCount: rated.length,
      topProducts: top(products),
      topIngredients: top(ingredients),
      byGroup,
      pay: [...pay.entries()].sort((a, b) => b[1].amount - a[1].amount),
      hours: [...hours.entries()].sort((a, b) => a[0] - b[0]),
    }
  }, [all])

  // Por cada paso del armado (en el orden del menú): lo que se usó, de más a menos.
  const groups = useMemo(() => {
    const out: { name: string; used: [string, number][] }[] = []
    const seen = new Set<string>()
    for (const g of [...(catalog?.groups ?? [])].sort((a, b) => a.position - b.position)) {
      seen.add(g.name)
      const counts = stats.byGroup.get(g.name) ?? new Map<string, number>()
      out.push({ name: g.name, used: [...counts.entries()].sort((a, b) => b[1] - a[1]) })
    }
    // Pasos que ya no están en el menú pero aparecen en pedidos viejos.
    for (const [name, counts] of stats.byGroup) {
      if (!seen.has(name)) out.push({ name, used: [...counts.entries()].sort((a, b) => b[1] - a[1]) })
    }
    return out
  }, [catalog, stats])

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase().replace('#', '')
    return all
      .filter((o) =>
        filter === 'todos' ? true
          : filter === 'cobrados' ? charged(o)
            : filter === 'sinpagar' ? o.status === 'pending'
              : o.status === 'cancelled')
      .filter((o) => !t || String(o.number) === t || o.customerName.toLowerCase().includes(t) || o.lines.some((l) => lineText(l).toLowerCase().includes(t)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [all, filter, q])

  function downloadCsv() {
    const head = ['Número', 'Fecha', 'Hora', 'Cliente', 'Estado', 'Qué se llevó', 'Aclaración', 'Sánguches', 'Total', 'Cobrado', 'Listo', 'Entregado', 'Minutos en cocina', 'Lo armó', 'Pago', 'Calificación', 'Comentario']
    const cell = (v: string | number | null | undefined) => {
      const s = v === null || v === undefined ? '' : String(v)
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const lines = rows.map((o) => [
      o.number, dayAR(new Date(o.createdAt).getTime()), time(o.createdAt), o.customerName, statusOf(o, now).label,
      o.lines.map(lineText).join(' | '), o.note, sandwichCount(o.lines), o.total,
      time(o.paidAt), time(o.readyAt), time(o.deliveredAt), mins(o.paidAt, o.readyAt), o.cookName ?? '', payMethodLabel(o), o.rating ?? '', [o.ratingTags.join(', '), o.ratingComment].filter(Boolean).join(' · '),
    ].map(cell).join(';'))
    const csv = '﻿' + [head.join(';'), ...lines].join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `pedidos-laesquina-${from}${multiDay ? `-a-${to}` : ''}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const cards: { label: string; value: string; sub?: string }[] = [
    { label: 'Vendido', value: formatPrice(stats.sold), sub: `${stats.count} ${stats.count === 1 ? 'pedido cobrado' : 'pedidos cobrados'}` },
    { label: 'Ticket promedio', value: formatPrice(Math.round(stats.avg)) },
    { label: 'Sánguches', value: String(stats.sandwiches) },
    { label: 'Pedidos', value: String(stats.total), sub: `${stats.cancelled} cancelados · ${stats.unpaid} sin pagar` },
    { label: 'Tiempo en cocina', value: stats.cook === null ? '—' : `${stats.cook} min`, sub: 'promedio, de cobrado a listo' },
    { label: 'Calificación', value: stats.rating === null ? '—' : `${stats.rating.toFixed(1)} ★`, sub: stats.ratedCount ? `${stats.ratedCount} opiniones` : 'sin opiniones' },
  ]
  const maxHour = Math.max(1, ...stats.hours.map(([, n]) => n))

  return (
    <div className="space-y-8">
      {/* Período */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap rounded-xl bg-card p-1 ring-1 ring-line" role="group" aria-label="Período">
          {([['hoy', 'Hoy'], ['ayer', 'Ayer'], ['7', 'Últimos 7 días'], ['mes', 'Este mes'], ['fecha', 'Elegir día']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={preset === id} onClick={() => setPreset(id)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted aria-pressed:bg-ink aria-pressed:text-paper">
              {label}
            </button>
          ))}
        </div>
        {preset === 'fecha' && (
          <input type="date" value={picked} max={today} onChange={(e) => e.target.value && setPicked(e.target.value)} aria-label="Día" className="rounded-xl bg-card px-3 py-2 text-sm ring-1 ring-line outline-none" />
        )}
        {loading && <span className="text-sm text-muted">Cargando…</span>}
        {live && <span className="text-sm text-muted">Se actualiza solo</span>}
      </div>
      {error && <p className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-800">{error}</p>}

      {/* Resumen */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map((c, i) => (
          <div key={c.label} className={`rounded-2xl p-4 ring-1 ${i === 0 ? 'bg-ink text-paper ring-ink' : 'bg-card ring-line'}`}>
            <p className={`text-xs font-semibold uppercase tracking-widest ${i === 0 ? 'text-paper/60' : 'text-muted'}`}>{c.label}</p>
            <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">{c.value}</p>
            {c.sub && <p className={`mt-0.5 text-xs ${i === 0 ? 'text-paper/70' : 'text-muted'}`}>{c.sub}</p>}
          </div>
        ))}
      </div>

      {/* Lo más pedido, medios de pago, horas */}
      {stats.count > 0 && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Ranking title="Lo más pedido" items={stats.topProducts} />
          <div className="rounded-2xl bg-card p-4 ring-1 ring-line">
            <h3 className="font-semibold">Medios de pago</h3>
            <ul className="mt-3 space-y-2.5">
              {stats.pay.map(([label, { n, amount }]) => (
                <li key={label} className="text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{label}</span>
                    <span className="shrink-0 tabular-nums">
                      <span className="font-semibold">{formatPrice(amount)}</span>
                      <span className="text-muted"> · {n} {n === 1 ? 'pedido' : 'pedidos'} · {Math.round((amount / Math.max(1, stats.sold)) * 100)}%</span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-line">
                    <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(amount / Math.max(1, stats.sold)) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-card p-4 ring-1 ring-line">
            <h3 className="font-semibold">Pedidos por hora</h3>
            <ul className="mt-3 space-y-1.5">
              {stats.hours.map(([h, n]) => (
                <li key={h} className="flex items-center gap-3 text-sm">
                  <span className="w-12 shrink-0 tabular-nums text-muted">{String(h).padStart(2, '0')} h</span>
                  <span className="h-2.5 rounded-full bg-[var(--accent)]" style={{ width: `${(n / maxHour) * 100}%`, minWidth: '0.5rem' }} />
                  <span className="shrink-0 font-semibold tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Ingredientes por paso, con lo que no se vende */}
      {stats.count > 0 && groups.length > 0 && (
        <section aria-labelledby="ingredientes">
          <h2 id="ingredientes" className="font-display text-2xl font-bold">Ingredientes</h2>
          <p className="mt-0.5 text-sm text-muted">Cuánto se usó cada uno en el período, separado por paso.</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {groups.map((g) => (
              <GroupCard key={g.name} name={g.name} used={g.used} />
            ))}
          </div>
        </section>
      )}

      {/* Todos los pedidos */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold">Pedidos <span className="text-muted tabular-nums">{rows.length}</span></h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar número, nombre o producto"
              aria-label="Buscar en los pedidos"
              className="w-64 rounded-xl bg-card px-3 py-2 text-sm ring-1 ring-line outline-none focus:ring-ink"
            />
            <div className="flex rounded-xl bg-card p-1 ring-1 ring-line" role="group" aria-label="Estado">
              {([['todos', 'Todos'], ['cobrados', 'Cobrados'], ['sinpagar', 'Sin pagar'], ['cancelados', 'Cancelados']] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted aria-pressed:bg-ink aria-pressed:text-paper">
                  {label}
                </button>
              ))}
            </div>
            <button type="button" onClick={downloadCsv} disabled={rows.length === 0} className="rounded-xl bg-card px-3 py-2 text-sm font-semibold ring-1 ring-line disabled:opacity-50">
              Descargar Excel
            </button>
          </div>
        </div>

        {rows.length === 0 ? (
          <p className="mt-4 rounded-2xl border-2 border-dashed border-line px-6 py-12 text-center text-muted">
            {loading ? 'Cargando…' : 'No hay pedidos en este período.'}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl bg-card ring-1 ring-line">
            <table className="w-full min-w-[960px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                  <th className="px-4 py-3 font-semibold">Pedido</th>
                  <th className="px-4 py-3 font-semibold">Cliente</th>
                  <th className="px-4 py-3 font-semibold">Qué se llevó</th>
                  <th className="px-4 py-3 font-semibold">Estado</th>
                  <th className="px-4 py-3 font-semibold">Tiempos</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line align-top">
                {rows.map((o) => {
                  const st = statusOf(o, now)
                  const cook = mins(o.paidAt, o.readyAt)
                  return (
                    <tr key={o.id} className={o.status === 'cancelled' ? 'text-muted' : ''}>
                      <td className="px-4 py-3">
                        <p className="font-display text-xl font-extrabold tabular-nums">#{o.number}</p>
                        <p className="text-xs text-muted">{multiDay ? `${dateShort(o.createdAt)} · ` : ''}{time(o.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{o.customerName}</p>
                        {o.rating && (
                          <p className="mt-1 text-xs">
                            <span className="font-semibold text-amber-600">{'★'.repeat(o.rating)}</span>
                            <span className="text-ink/20">{'★'.repeat(5 - o.rating)}</span>
                            {(o.ratingTags.length > 0 || o.ratingComment) && (
                              <span className="mt-0.5 block text-muted">{[o.ratingTags.join(', '), o.ratingComment && `“${o.ratingComment}”`].filter(Boolean).join(' · ')}</span>
                            )}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <ul className="space-y-1.5">
                          {o.lines.map((l, i) => (
                            <li key={i}>
                              <p className="font-semibold">
                                {l.who && <span className="text-[var(--accent)]">{l.who}: </span>}
                                {l.type === 'product' && l.qty > 1 && <span className="tabular-nums">{l.qty} × </span>}
                                {lineTitle(l)}
                                <span className="ml-2 font-normal text-muted tabular-nums">{formatPrice(l.price)}</span>
                              </p>
                              {l.type !== 'product' && <p className="text-xs leading-snug text-muted">{ingredientsText(l)}</p>}
                            </li>
                          ))}
                        </ul>
                        {o.note && <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900">Aclaración: {o.note}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap ${st.cls}`}>{st.label}</span>
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-muted">
                        <p>Pidió {time(o.createdAt)}</p>
                        {o.paidAt && <p>Cobrado {time(o.paidAt)}{payMethodLabel(o) && ` · ${payMethodLabel(o)}`}</p>}
                        {o.cookName && <div className='flex gap-1'>Lo armó <p className='text-[var(--accent)] font-semibold'> {o.cookName}</p></div>}
                        {o.readyAt && <p>Listo {time(o.readyAt)}{cook !== null && <span className="font-semibold text-ink"> · {cook} min</span>}</p>}
                        {o.deliveredAt && <p>Entregado {time(o.deliveredAt)}</p>}
                        {o.cancelledAt && <p>Cancelado {time(o.cancelledAt)}</p>}
                      </td>
                      <td className="px-4 py-3 text-right font-display text-lg font-extrabold whitespace-nowrap tabular-nums">{formatPrice(o.total)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function Ranking({ title, items }: { title: string; items: [string, number][] }) {
  const max = Math.max(1, ...items.map(([, n]) => n))
  return (
    <div className="rounded-2xl bg-card p-4 ring-1 ring-line">
      <h3 className="font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Sin datos.</p>
      ) : (
        <ol className="mt-3 space-y-2">
          {items.map(([name, n]) => (
            <li key={name} className="text-sm">
              <div className="flex justify-between gap-3">
                <span className="truncate">{name}</span>
                <span className="shrink-0 font-semibold tabular-nums">{n}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-line">
                <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(n / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/** Un paso del armado (Pan, Fiambre…): ranking de lo usado. */
function GroupCard({ name, used }: { name: string; used: [string, number][] }) {
  const max = Math.max(1, ...used.map(([, n]) => n))
  const total = used.reduce((s, [, n]) => s + n, 0)
  return (
    <div className="flex flex-col rounded-2xl bg-card p-4 ring-1 ring-line">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">{name}</h3>
        <span className="text-xs text-muted tabular-nums">{total} en total</span>
      </div>
      {used.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No se usó en este período.</p>
      ) : (
        <ol className="mt-3 space-y-2">
          {used.map(([item, n]) => (
            <li key={item} className="text-sm">
              <div className="flex justify-between gap-3">
                <span className="truncate">{item}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-semibold">{n}</span>
                  <span className="text-muted"> · {Math.round((n / total) * 100)}%</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-line">
                <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(n / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
