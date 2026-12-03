import Select from './Select'
import { useConfirm } from './Confirm'
import ShiftEditor from './ShiftEditor'
import { DAY_NAMES, WEEK_ORDER, closingTime, nextOpening, scheduleOf, type DayHours } from '../lib/hours'
import { useNow } from '../lib/hooks'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { store } from '../lib/store'
import type { Cook, Shop, Stats } from '../lib/types'
import { formatPrice } from '../lib/format'
import { useLive } from '../lib/live'
import { Button, Icon, Toggle, inputClass } from './ui'
import { Stars } from './RateCard'

type Props = {
  shop: Shop
  onShopChange: (patch: Partial<Shop>) => void
  onError: (e: unknown) => void
}

/** Día de hoy (Argentina) como "2026-12-02". */
const dayAR = (ms = Date.now()) => new Date(ms - 3 * 3600_000).toISOString().slice(0, 10)
const RANGES = [
  { id: 'hoy', label: 'Hoy', from: () => dayAR() },
  { id: 'semana', label: '7 días', from: () => dayAR(Date.now() - 6 * 86400_000) },
  { id: 'mes', label: '30 días', from: () => dayAR(Date.now() - 29 * 86400_000) },
] as const

/**
 * Equipo de cocina: las "casillas" de la pantalla de la cocina, cómo se reparten
 * los pedidos y cuánto hizo cada uno.
 */
export default function EquipoTab({ shop, onShopChange, onError }: Props) {
  const ask = useConfirm()
  const [shiftOf, setShiftOf] = useState<Cook | null>(null)
  const now = useNow(30_000)
  const [cooks, setCooks] = useState<Cook[] | null>(null)
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<string | null>(null)

  const load = useCallback(() => store.listCooks().then(setCooks).catch(onError), [onError])
  useEffect(() => { load() }, [load])
  useLive(() => { load() }, ['team'])

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      await store.createCook(name.trim())
      setName('')
      await load()
    } catch (err) {
      onError(err)
    }
  }

  async function patch(c: Cook, p: Partial<Pick<Cook, 'name' | 'active'>>) {
    setCooks((list) => list?.map((x) => (x.id === c.id ? { ...x, ...p } : x)) ?? null)
    try {
      await store.updateCook(c.id, p)
    } catch (err) {
      onError(err)
      await load()
    }
  }

  async function remove(c: Cook) {
    if (!(await ask({
      title: `¿Dar de baja a ${c.name}?`,
      message: 'Sus pedidos en preparación pasan a otra persona. Sus estadísticas quedan guardadas.',
      confirmLabel: 'Dar de baja',
      danger: true,
      icon: 'user',
    }))) return
    try {
      await store.archiveCook(c.id)
      await load()
      if (shop.fixedCookId === c.id) onShopChange({ assignMode: 'auto', fixedCookId: null })
    } catch (err) {
      onError(err)
    }
  }

  async function move(c: Cook, dir: -1 | 1) {
    if (!cooks) return
    const i = cooks.findIndex((x) => x.id === c.id)
    const j = i + dir
    if (j < 0 || j >= cooks.length) return
    const next = [...cooks]
    ;[next[i], next[j]] = [next[j], next[i]]
    setCooks(next.map((x, k) => ({ ...x, position: k })))
    try {
      await Promise.all(next.map((x, k) => (x.position === k ? null : store.updateCook(x.id, { position: k }))))
    } catch (err) {
      onError(err)
    }
  }

  function setMode(assignMode: Shop['assignMode'], fixedCookId: string | null) {
    onShopChange({ assignMode, fixedCookId })
    store.updateShop({ assignMode, fixedCookId }).catch(onError)
  }

  const active = cooks?.filter((c) => c.active) ?? []

  return (
    <div className="space-y-10">
      <section>
        <h2 className="font-display text-2xl font-bold">Personas en la cocina</h2>
        <p className="mt-1 text-sm text-muted">
          Cargá el <b>horario de turno</b> de cada uno y entra y sale solo; mientras está en turno, le caen pedidos. En la tablet de la cocina, cada uno toca su nombre y ve lo suyo.
        </p>

        {cooks === null ? (
          <p className="mt-4 text-muted">Cargando…</p>
        ) : (
          <ul className="mt-4 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
            {cooks.length === 0 && <li className="px-5 py-6 text-center text-sm text-muted">Todavía no cargaste a nadie. Sin personas, los pedidos quedan “sin asignar” y los toma cualquiera.</li>}
            {cooks.map((c, i) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="flex flex-col">
                  <button className="rounded p-0.5 text-muted hover:text-ink disabled:opacity-30" disabled={i === 0} onClick={() => move(c, -1)} aria-label={`Subir a ${c.name}`}><Icon name="up" className="size-4" /></button>
                  <button className="rounded p-0.5 text-muted hover:text-ink disabled:opacity-30" disabled={i === cooks.length - 1} onClick={() => move(c, 1)} aria-label={`Bajar a ${c.name}`}><Icon name="down" className="size-4" /></button>
                </div>
                {editing === c.id ? (
                  <form
                    className="flex min-w-0 flex-1 gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const v = new FormData(e.currentTarget).get('name')?.toString().trim()
                      if (v && v !== c.name) patch(c, { name: v })
                      setEditing(null)
                    }}
                  >
                    <input name="name" autoFocus defaultValue={c.name} maxLength={30} className={`${inputClass} py-2`} aria-label="Nombre" />
                    <Button type="submit">Listo</Button>
                  </form>
                ) : (
                  <button onClick={() => setEditing(c.id)} className="group flex min-w-0 flex-1 items-center gap-2 text-left" title="Cambiar el nombre">
                    <span className={`grid size-9 shrink-0 place-items-center rounded-full font-display font-bold ${c.active ? 'bg-cheese text-ink' : 'bg-line text-muted'}`}>{c.name.slice(0, 1).toUpperCase()}</span>
                    <span className="truncate font-semibold">{c.name}</span>
                    <Icon name="edit" className="size-4 text-muted opacity-0 group-hover:opacity-100" />
                    {shop.assignMode === 'fixed' && shop.fixedCookId === c.id && (
                      <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-paper">Fijo</span>
                    )}
                  </button>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    onClick={() => setShiftOf(c)}
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold ring-1 ring-line hover:ring-ink"
                    title={c.shifts ? shiftSummary(c.shifts) : 'Cargar su horario de turno'}
                  >
                    <Icon name="clock" className="size-4" /> {c.shifts ? 'Horario' : 'Cargar horario'}
                  </button>
                  {c.shifts ? (
                    <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${c.active ? 'bg-emerald-50 text-emerald-800' : 'bg-paper text-muted ring-1 ring-line'}`} title="Entra y sale solo según su horario">
                      <span className={`size-1.5 rounded-full ${c.active ? 'bg-emerald-600' : 'bg-muted/50'}`} />
                      {shiftStatus(c.shifts, c.active, now)}
                    </span>
                  ) : (
                    <>
                      <span className={`text-sm font-semibold ${c.active ? 'text-emerald-700' : 'text-muted'}`}>{c.active ? 'En turno' : 'Fuera de turno'}</span>
                      <Toggle checked={c.active} onChange={(v) => patch(c, { active: v })} label={`${c.name} en turno`} />
                    </>
                  )}
                  <button onClick={() => remove(c)} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-700" aria-label={`Dar de baja a ${c.name}`}>
                    <Icon name="trash" className="size-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={add} className="mt-3 flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Nombre (ej. Valen)" className={inputClass} aria-label="Nombre de la persona" />
          <Button type="submit" disabled={!name.trim()}><Icon name="plus" className="size-4" /> Agregar</Button>
        </form>
      </section>

      <section>
        <h2 className="font-display text-2xl font-bold">Cómo se reparten los pedidos</h2>
        <p className="mt-1 text-sm text-muted">Cuando un pedido se cobra, cae en la casilla de alguien. Desde la cocina cualquiera puede pasarlo a otra persona.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <ModeCard
            selected={shop.assignMode !== 'fixed'}
            onClick={() => setMode('auto', null)}
            title="Al que esté más libre"
            text="Le cae a quien tenga menos sánguches pendientes. Si empatan, se van turnando."
          />
          <ModeCard
            selected={shop.assignMode === 'fixed'}
            onClick={() => active[0] && setMode('fixed', shop.fixedCookId && active.some((c) => c.id === shop.fixedCookId) ? shop.fixedCookId : active[0].id)}
            disabled={!active.length}
            title="Siempre a la misma persona"
            text="Todos los pedidos van a una persona fija. Si no está en turno, se reparten como en “al más libre”."
          >
            {shop.assignMode === 'fixed' && (
              <div className="mt-3" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                <Select
                  label="Persona fija"
                  value={shop.fixedCookId ?? ''}
                  onChange={(v) => setMode('fixed', v)}
                  className="w-full"
                  options={(cooks ?? []).map((c) => ({ value: c.id, label: c.name, hint: c.active ? 'En turno' : 'Fuera de turno' }))}
                />
              </div>
            )}
          </ModeCard>
        </div>
      </section>

      {shiftOf && (
        <ShiftEditor
          key={shiftOf.id}
          cook={shiftOf}
          local={scheduleOf(shop).days}
          open
          onClose={() => setShiftOf(null)}
          onSave={async (shifts) => {
            try {
              await store.updateCook(shiftOf.id, { shifts })
              await load()
            } catch (e) {
              onError(e)
              throw e
            }
          }}
        />
      )}

      <StatsSection onError={onError} />
    </div>
  )
}

function ModeCard({ selected, onClick, title, text, disabled, children }: {
  selected: boolean; onClick: () => void; title: string; text: string; disabled?: boolean; children?: ReactNode
}) {
  return (
    <div
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled}
      tabIndex={0}
      onClick={() => !disabled && onClick()}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !disabled) { e.preventDefault(); onClick() } }}
      className={`cursor-pointer rounded-2xl p-4 ring-1 transition aria-disabled:cursor-not-allowed aria-disabled:opacity-50 ${selected ? 'bg-ink text-paper ring-ink' : 'bg-card ring-line hover:ring-muted/50'}`}
    >
      <p className="flex items-center gap-2 font-semibold">
        <span className={`grid size-5 place-items-center rounded-full ring-2 ${selected ? 'ring-cheese' : 'ring-line'}`}>
          {selected && <span className="size-2.5 rounded-full bg-cheese" />}
        </span>
        {title}
      </p>
      <p className={`mt-1 text-sm ${selected ? 'text-paper/70' : 'text-muted'}`}>{text}</p>
      {children}
    </div>
  )
}

/** Cuántos sánguches hizo cada uno, en cuánto tiempo y con qué puntaje. */
function StatsSection({ onError }: { onError: (e: unknown) => void }) {
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('hoy')
  const [stats, setStats] = useState<Stats | null>(null)

  const load = useCallback(() => {
    const r = RANGES.find((x) => x.id === range)!
    return store.getStats(r.from(), dayAR()).then(setStats).catch(onError)
  }, [range, onError])
  useEffect(() => { load() }, [load])
  useLive(() => { load() }, ['changed', 'team'])

  const max = Math.max(1, ...(stats?.cooks.map((c) => c.sandwiches) ?? [1]))

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Estadísticas</h2>
          <p className="mt-1 text-sm text-muted">Cada pedido cuenta para quien lo tenía cuando se marcó listo. La calificación del cliente suma al local y a esa persona.</p>
        </div>
        <div className="flex rounded-xl bg-card p-1 text-sm font-semibold ring-1 ring-line" role="group" aria-label="Período">
          {RANGES.map((r) => (
            <button key={r.id} onClick={() => setRange(r.id)} aria-pressed={range === r.id} className="rounded-lg px-3 py-1.5 text-muted aria-pressed:bg-ink aria-pressed:text-paper">
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {!stats ? (
        <p className="mt-4 text-muted">Cargando…</p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Kpi label="Pedidos cobrados" value={String(stats.shop.orders)} />
            <Kpi label="Sánguches" value={String(stats.shop.sandwiches)} />
            <Kpi label="Vendido" value={formatPrice(stats.shop.revenue)} />
            <Kpi
              label={`Puntaje del local${stats.shop.ratingCount ? ` (${stats.shop.ratingCount})` : ''}`}
              value={stats.shop.ratingAvg ? stats.shop.ratingAvg.toFixed(1) : '—'}
              extra={stats.shop.ratingAvg ? <Stars value={stats.shop.ratingAvg} /> : null}
            />
          </dl>
          {stats.shop.viaMp > 0 && <p className="mt-2 text-sm text-muted">{stats.shop.viaMp} pagados con Mercado Pago.</p>}

          <div className="mt-5 overflow-x-auto rounded-2xl bg-card ring-1 ring-line">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Persona</th>
                  <th className="px-4 py-3 font-semibold">Sánguches</th>
                  <th className="px-4 py-3 text-right font-semibold">Pedidos</th>
                  <th className="px-4 py-3 text-right font-semibold">Promedio</th>
                  <th className="px-4 py-3 text-right font-semibold">Puntaje</th>
                  <th className="px-4 py-3 text-right font-semibold">Pasó</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {stats.cooks.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">Sin datos en este período.</td></tr>
                )}
                {stats.cooks.map((c) => (
                  <tr key={c.cookId ?? 'sin'} className={c.sandwiches === 0 ? 'text-muted' : ''}>
                    <td className="px-4 py-3 font-semibold">
                      {c.name}
                      {c.archived && <span className="ml-1.5 text-xs font-normal text-muted">(de baja)</span>}
                      {c.sandwiches === 0 && c.cookId && <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-800">sin pedidos</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-24 overflow-hidden rounded-full bg-line/60">
                          <span className="block h-full rounded-full bg-cheese" style={{ width: `${(c.sandwiches / max) * 100}%` }} />
                        </span>
                        <span className="tabular-nums font-semibold text-ink">{c.sandwiches}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{c.orders}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{c.avgMinutes !== null ? `${c.avgMinutes} min` : '—'}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {c.ratingAvg !== null ? <span title={`${c.ratingCount} calificaciones`}>{c.ratingAvg.toFixed(1)} <span className="text-amber-500">★</span> <span className="text-xs text-muted">({c.ratingCount})</span></span> : '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{c.passed || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">“Promedio”: minutos desde que se cobró hasta que estuvo listo. “Pasó”: pedidos que le pasó a otra persona.</p>
        </>
      )}
    </section>
  )
}

function Kpi({ label, value, extra }: { label: string; value: string; extra?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-card p-4 ring-1 ring-line">
      <dt className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-extrabold tabular-nums">{value}</dd>
      {extra}
    </div>
  )
}

/** "Lun a Vie 09:00–15:00" (o por días si cambian). */
function shiftSummary(shifts: DayHours[]) {
  const parts = WEEK_ORDER.filter((d) => shifts[d]).map((d) => `${DAY_NAMES[d].slice(0, 3)} ${shifts[d]!.open}–${shifts[d]!.close}`)
  return parts.join(' · ') || 'Sin días'
}

/** "En turno · sale 15:00" / "Entra mañana a las 09:00". */
function shiftStatus(shifts: DayHours[], active: boolean, now: number) {
  const s = { auto: true, days: shifts }
  if (active) return `En turno · sale ${closingTime(s, now) ?? ''}`.trim()
  const next = nextOpening(s, now)
  return next ? `Entra ${next.replace(' a las ', ' ')}` : 'Fuera de turno'
}
