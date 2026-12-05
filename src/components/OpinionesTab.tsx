import { useEffect, useMemo, useState } from 'react'
import { useLive } from '../lib/live'
import { store } from '../lib/store'
import type { Order } from '../lib/types'
import { lineTitle } from './OrderLines'
import { Stars } from './RateCard'
import { Icon } from './ui'

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** Opiniones de los clientes: del local en general y de cada persona que armó el pedido. */
export default function OpinionesTab() {
  const [all, setAll] = useState<Order[] | null>(null)
  const [filter, setFilter] = useState<'all' | 'bad'>('all')
  const [cook, setCook] = useState<string>('')

  // En vivo: cuando un cliente califica, llega por WebSocket.
  const load = () => store.listRatings().then(setAll).catch(() => setAll((a) => a ?? []))
  useEffect(() => { void load() }, [])
  useLive(() => { void load() }, ['changed'])

  const people = useMemo(() => [...new Set((all ?? []).map((o) => o.cookName).filter(Boolean) as string[])].sort(), [all])
  const list = useMemo(() => (all && cook ? all.filter((o) => o.cookName === cook) : all), [all, cook])

  const stats = useMemo(() => {
    const l = list ?? []
    const avg = l.length ? l.reduce((s, o) => s + (o.rating ?? 0), 0) / l.length : 0
    const dist = [5, 4, 3, 2, 1].map((n) => ({ n, count: l.filter((o) => o.rating === n).length }))
    const tagCount = new Map<string, number>()
    for (const o of l) for (const t of o.ratingTags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1)
    const tags = [...tagCount].sort((a, b) => b[1] - a[1]).slice(0, 8)
    return { avg, dist, tags, total: l.length }
  }, [list])

  if (list === null) return <p className="text-muted">Cargando…</p>

  if (!all?.length)
    return (
      <div className="rounded-2xl border-2 border-dashed border-line px-6 py-14 text-center">
        <Icon name="star" className="mx-auto size-8 text-muted" />
        <p className="mt-3 font-display text-xl font-bold">Todavía no hay calificaciones</p>
        <p className="mt-1 text-sm text-muted">Cuando un pedido está listo, el cliente puede calificarlo desde su comprobante.</p>
      </div>
    )

  const shown = filter === 'bad' ? list.filter((o) => (o.rating ?? 5) <= 3) : list
  const max = Math.max(1, ...stats.dist.map((d) => d.count))

  return (
    <div className="space-y-8">
      {people.length > 0 && (
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1" role="group" aria-label="Ver opiniones de">
          {['', ...people].map((p) => (
            <button
              key={p || 'local'}
              onClick={() => setCook(p)}
              aria-pressed={cook === p}
              className="shrink-0 rounded-full bg-card px-3.5 py-1.5 text-sm font-semibold ring-1 ring-line aria-pressed:bg-ink aria-pressed:text-paper aria-pressed:ring-ink"
            >
              {p || 'Todo el local'}
            </button>
          ))}
        </div>
      )}
      <section className="grid gap-4 sm:grid-cols-[auto_1fr]">
        <div className="rounded-2xl bg-card p-5 text-center ring-1 ring-line sm:w-48">
          <p className="font-display text-5xl font-extrabold tabular-nums">{stats.avg.toFixed(1)}</p>
          <div className="mt-1"><Stars value={stats.avg} /></div>
          <p className="mt-1 text-sm text-muted">{stats.total} {stats.total === 1 ? 'calificación' : 'calificaciones'}</p>
        </div>
        <div className="rounded-2xl bg-card p-5 ring-1 ring-line">
          <ul className="space-y-1.5">
            {stats.dist.map((d) => (
              <li key={d.n} className="flex items-center gap-3 text-sm">
                <span className="flex w-8 items-center gap-0.5 tabular-nums">{d.n}<Icon name="star" filled className="size-3 text-amber-400" /></span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-line/60">
                  <span className="block h-full rounded-full bg-amber-400" style={{ width: `${(d.count / max) * 100}%` }} />
                </span>
                <span className="w-6 text-right tabular-nums text-muted">{d.count}</span>
              </li>
            ))}
          </ul>
          {stats.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {stats.tags.map(([t, n]) => (
                <span key={t} className="rounded-full bg-paper px-2.5 py-1 text-xs font-semibold ring-1 ring-line">
                  {t} <span className="text-muted tabular-nums">{n}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold">Últimas opiniones</h2>
          <div className="flex rounded-xl bg-card p-1 text-sm font-semibold ring-1 ring-line">
            {(['all', 'bad'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className="rounded-lg px-3 py-1.5 text-muted aria-pressed:bg-ink aria-pressed:text-paper"
              >
                {f === 'all' ? 'Todas' : '3 o menos'}
              </button>
            ))}
          </div>
        </div>
        <ul className="mt-4 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
          {shown.length === 0 && <li className="px-5 py-6 text-center text-sm text-muted">Nada por acá. ¡Bien ahí!</li>}
          {shown.map((o) => (
            <li key={o.id} className="px-5 py-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Stars value={o.rating ?? 0} />
                <span className="font-semibold">{o.customerName}</span>
                <span className="text-sm text-muted">#{o.number} · {fmtDate(o.ratedAt ?? o.createdAt)}</span>
                {o.cookName && <span className="inline-flex items-center gap-1 rounded-full bg-paper px-2 py-0.5 text-xs font-semibold ring-1 ring-line">{o.cookName}</span>}
              </div>
              {o.ratingComment && <p className="mt-2 leading-snug">“{o.ratingComment}”</p>}
              {o.ratingTags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {o.ratingTags.map((t) => (
                    <span key={t} className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${(o.rating ?? 5) >= 4 ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>{t}</span>
                  ))}
                </div>
              )}
              <p className="mt-2 text-xs text-muted">{o.lines.map(lineTitle).join(' · ')}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
