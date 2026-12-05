import { useEffect, useMemo, useState } from 'react'
import { DAY_NAMES, addDays, dayInfo, ruleOf, todayAR, weekdayOf, type DayHours, type HolidayDate, type RuleKey, type Schedule, type SpecialDay } from '../lib/hours'
import { store } from '../lib/store'
import Select from './Select'

/** Horas cada 15 minutos, de 00:00 a 23:45. */
const TIMES = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`)
const timeOptions = (current: string) => (TIMES.includes(current) ? TIMES : [...TIMES, current].sort()).map((t) => ({ value: t, label: t }))
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** "jue 25/12" */
const shortDate = (d: string) => `${DAY_NAMES[weekdayOf(d)].slice(0, 3).toLowerCase()} ${Number(d.slice(8))}/${Number(d.slice(5, 7))}`
const fmt = (h: DayHours) => (h ? `${h.open} a ${h.close}` : 'Cerrado')

type Mode = 'normal' | 'closed' | 'custom'
const modeOf = (present: boolean, h: DayHours | undefined): Mode => (!present ? 'normal' : h ? 'custom' : 'closed')

const RULE_ROWS: { key: RuleKey; title: string; sub: string }[] = [
  { key: 'feriados', title: 'Feriados', sub: 'Año nuevo, Carnaval, 24 de marzo, Navidad y todos los demás' },
  { key: 'noLaborables', title: 'Días no laborables', sub: 'Los puentes turísticos' },
  { key: 'nochebuena', title: 'Nochebuena', sub: 'Todos los 24 de diciembre' },
  { key: 'finDeAnio', title: 'Fin de año', sub: 'Todos los 31 de diciembre' },
]

/** Normal / Cerrado / Otro horario, y las dos horas si es otro horario. */
function HoursPicker({ label, mode, hours, allowNormal = true, onChange }: {
  label: string
  mode: Mode
  hours: DayHours | undefined
  allowNormal?: boolean
  onChange: (m: Mode, h?: { open: string; close: string }) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Select
        size="sm"
        label={`${label}: horario`}
        value={mode}
        options={[
          ...(allowNormal ? [{ value: 'normal' as const, label: 'Horario normal' }] : []),
          { value: 'closed' as const, label: 'Cerrado' },
          { value: 'custom' as const, label: 'Otro horario' },
        ]}
        onChange={(m) => onChange(m)}
      />
      {mode === 'custom' && hours && (
        <span className="flex items-center gap-1.5">
          <Select size="sm" tall label={`${label}: abre`} value={hours.open} onChange={(open) => onChange('custom', { ...hours, open })} options={timeOptions(hours.open)} />
          <span className="text-muted">a</span>
          <Select size="sm" tall label={`${label}: cierra`} value={hours.close} onChange={(close) => onChange('custom', { ...hours, close })} options={timeOptions(hours.close)} />
          {hours.close <= hours.open && <span className="text-xs text-muted">cierra al día siguiente</span>}
        </span>
      )}
    </div>
  )
}

/**
 * Feriados, días no laborables, Nochebuena y Fin de año: una regla para cada uno (horario
 * normal, cerrado u otro horario). Los feriados vienen de ArgentinaDatos (por el servidor).
 * Abajo, las fechas que se cargan a mano (vacaciones, inventario…), que mandan sobre todo.
 */
export default function SpecialDays({ value, onChange }: { value: Schedule; onChange: (s: Schedule) => void }) {
  const today = todayAR()
  const year = Number(today.slice(0, 4))
  const [fetched, setFetched] = useState<HolidayDate[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [all, setAll] = useState(false)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    let off = false
    setError(null)
    Promise.all([store.getHolidays(year), store.getHolidays(year + 1).catch(() => [])])
      .then(([a, b]) => {
        if (off) return
        setFetched([...a, ...b].map((h): HolidayDate => ({ date: h.date, name: h.name, kind: h.type === 'puente' ? 'no laborable' : 'feriado' })))
      })
      .catch((e: Error) => { if (!off) setError(e.message) })
    return () => { off = true }
  }, [year, reload])

  // Los recién traídos o, si ArgentinaDatos no respondió, los que ya tenía guardados el local.
  const holidays = useMemo(() => fetched ?? value.holidays ?? [], [fetched, value.holidays])
  const s: Schedule = useMemo(() => ({ ...value, holidays }), [value, holidays])
  const rules = useMemo(() => value.rules ?? {}, [value.rules])
  const special = useMemo(() => value.special ?? [], [value.special])

  const setRule = (key: RuleKey, m: Mode, h?: { open: string; close: string }) => {
    const next = { ...rules }
    if (m === 'normal') delete next[key]
    else if (m === 'closed') next[key] = null
    else next[key] = h ?? rules[key] ?? { open: '09:00', close: '14:00' }
    onChange({ ...value, rules: next })
  }
  const setSpecial = (list: SpecialDay[]) => onChange({ ...value, special: [...list].sort((a, b) => a.date.localeCompare(b.date)) })

  /** La próxima fecha de cada regla, para que se entienda a qué aplica. */
  const nextOf = (key: RuleKey) => {
    if (key === 'nochebuena' || key === 'finDeAnio') {
      const md = key === 'nochebuena' ? '12-24' : '12-31'
      const d = `${year}-${md}` >= today ? `${year}-${md}` : `${year + 1}-${md}`
      return `la próxima es el ${shortDate(d)}`
    }
    const next = holidays.find((h) => h.date >= today && ruleOf(s, h.date)?.key === key)
    return next ? `el próximo: ${shortDate(next.date)}, ${next.name}` : null
  }

  // Lo que viene: las fechas con regla o cargadas a mano, de hoy a un año, y qué pasa en cada una.
  const until = addDays(today, 365)
  const upcoming = useMemo(() => {
    const dates = new Set<string>()
    for (const y of [year, year + 1]) { dates.add(`${y}-12-24`); dates.add(`${y}-12-31`) }
    for (const h of holidays) dates.add(h.date)
    for (const x of special) dates.add(x.date)
    return [...dates].filter((d) => d >= today && d <= until).sort().map((d) => ({
      date: d,
      name: special.find((x) => x.date === d)?.name ?? ruleOf(s, d)?.name ?? 'Día especial',
      ...dayInfo(s, d),
    }))
  }, [holidays, special, s, today, until, year])

  const shown = all ? upcoming : upcoming.slice(0, 6)
  const mine = special.filter((x) => x.date >= today)

  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="font-semibold">Feriados y fechas especiales</p>
      <p className="mt-0.5 text-sm text-muted">Elegí qué hace el local en cada caso. Los feriados se actualizan solos.</p>
      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}{' '}
          <button type="button" onClick={() => setReload((n) => n + 1)} className="font-semibold underline underline-offset-2">Reintentar</button>
        </p>
      )}

      <ul className="mt-2 divide-y divide-line">
        {RULE_ROWS.map((r) => {
          const next = nextOf(r.key)
          return (
            <li key={r.key} className="py-3">
              <p className="font-semibold">{r.title}</p>
              <p className="text-xs text-muted">{r.sub}{next && <> · {next}</>}</p>
              <div className="mt-2">
                <HoursPicker label={r.title} mode={modeOf(r.key in rules, rules[r.key])} hours={rules[r.key]} onChange={(m, h) => setRule(r.key, m, h)} />
              </div>
            </li>
          )
        })}
      </ul>

      {/* Fechas cargadas a mano: mandan sobre las reglas (ej. abrir un feriado puntual). */}
      <div className="mt-3 rounded-xl bg-paper p-3 ring-1 ring-line">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-semibold">Otras fechas</p>
          {!adding && <button type="button" onClick={() => setAdding(true)} className="text-sm font-semibold underline underline-offset-2">Agregar una fecha</button>}
        </div>
        {!mine.length && !adding && <p className="mt-1 text-xs text-muted">Vacaciones, inventario, un evento o un feriado puntual distinto al resto.</p>}
        <ul className="divide-y divide-line">
          {mine.map((x) => (
            <li key={x.date} className="py-2.5">
              <p className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold"><span className="tabular-nums">{shortDate(x.date)}</span> · {x.name || 'Día especial'}</span>
                <button type="button" onClick={() => setSpecial(special.filter((y) => y.date !== x.date))} className="text-xs font-semibold text-muted underline underline-offset-2 hover:text-ink">Quitar</button>
              </p>
              <div className="mt-1.5">
                <HoursPicker
                  label={x.name || shortDate(x.date)}
                  mode={x.hours ? 'custom' : 'closed'}
                  hours={x.hours}
                  allowNormal={false}
                  onChange={(m, h) => setSpecial(special.map((y) => (y.date === x.date ? { ...y, hours: m === 'closed' ? null : h ?? y.hours ?? { open: '09:00', close: '14:00' } } : y)))}
                />
              </div>
            </li>
          ))}
        </ul>
        {adding && (
          <AddDay
            today={today}
            onCancel={() => setAdding(false)}
            onAdd={(date, name) => {
              setAdding(false)
              setSpecial([...special.filter((y) => y.date !== date), { date, hours: null, name }])
            }}
          />
        )}
      </div>

      {/* Cómo queda: las próximas fechas y qué pasa en cada una. */}
      {upcoming.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-semibold">Cómo quedan las próximas fechas</p>
          <ul className="mt-1 divide-y divide-line text-sm">
            {shown.map((u) => (
              <li key={u.date} className="flex items-baseline justify-between gap-3 py-2">
                <span className="min-w-0"><span className="font-medium tabular-nums">{shortDate(u.date)}</span> <span className="text-muted">· {u.name}</span></span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${!u.reason ? 'bg-paper text-muted' : u.hours ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-800'}`}>
                  {u.reason ? fmt(u.hours) : `Normal · ${fmt(u.hours).toLowerCase()}`}
                </span>
              </li>
            ))}
          </ul>
          {upcoming.length > 6 && (
            <button type="button" onClick={() => setAll((x) => !x)} className="mt-1 text-sm font-semibold text-muted underline underline-offset-2 hover:text-ink">
              {all ? 'Ver menos' : `Ver todas (${upcoming.length})`}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Cargar una fecha a mano: día y mes; el año es el próximo que viene. */
function AddDay({ today, onAdd, onCancel }: { today: string; onAdd: (date: string, name: string) => void; onCancel: () => void }) {
  const [day, setDay] = useState(Number(today.slice(8)))
  const [month, setMonth] = useState(Number(today.slice(5, 7)))
  const [name, setName] = useState('')
  const year = Number(today.slice(0, 4))
  const pad = (n: number) => String(n).padStart(2, '0')
  let date = `${year}-${pad(month)}-${pad(day)}`
  if (date < today) date = `${year + 1}-${pad(month)}-${pad(day)}`
  const valid = new Date(`${date}T12:00:00Z`).getUTCDate() === day

  return (
    <div className="mt-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select size="sm" tall label="Día" value={day} onChange={setDay} options={Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} />
        <span className="text-muted">de</span>
        <Select size="sm" tall label="Mes" value={month} onChange={setMonth} options={MONTHS.map((m, i) => ({ value: i + 1, label: m }))} />
        <span className="text-sm text-muted tabular-nums">{valid ? `(${shortDate(date)}/${date.slice(2, 4)})` : '(esa fecha no existe)'}</span>
      </div>
      <input
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, 60))}
        placeholder="Motivo (opcional): vacaciones, inventario…"
        className="mt-2 w-full rounded-lg border border-line bg-card px-3 py-2 text-sm"
      />
      <div className="mt-2 flex gap-3">
        <button type="button" disabled={!valid} onClick={() => onAdd(date, name.trim() || 'Día especial')} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-on-primary disabled:opacity-40">
          Agregar (cerrado)
        </button>
        <button type="button" onClick={onCancel} className="text-sm font-semibold text-muted underline underline-offset-2">Cancelar</button>
      </div>
    </div>
  )
}
