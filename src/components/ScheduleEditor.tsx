import { DAY_NAMES, WEEK_ORDER, closingTime, dayInfo, nextOpening, openBySchedule, todayAR, type DayHours, type Schedule } from '../lib/hours'
import { useRef } from 'react'
import { useNow } from '../lib/hooks'
import { Checkbox, Icon, Toggle } from './ui'
import Select from './Select'
import SpecialDays from './SpecialDays'

/** Horas cada 15 minutos, de 00:00 a 23:45. */
const TIMES = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`)
/** Si el horario guardado no cae justo en un cuarto de hora, igual aparece en la lista. */
const timeOptions = (current: string) =>
  (TIMES.includes(current) ? TIMES : [...TIMES, current].sort()).map((t) => ({ value: t, label: t }))

/** Los días entre dos (en el orden en que se muestran, lunes primero), los dos incluidos. */
function between(a: number, b: number) {
  const i = WEEK_ORDER.indexOf(a), j = WEEK_ORDER.indexOf(b)
  return WEEK_ORDER.slice(Math.min(i, j), Math.max(i, j) + 1)
}

/** Horario de la semana, día por día, y el interruptor de "abrir y cerrar solo". */
export default function ScheduleEditor({ value, onChange }: { value: Schedule; onChange: (s: Schedule) => void }) {
  const now = useNow(30_000)
  const setDay = (d: number, h: DayHours) => onChange({ ...value, days: value.days.map((x, i) => (i === d ? h : x)) })
  const copyToAll = (d: number) => {
    const h = value.days[d]
    if (h) onChange({ ...value, days: value.days.map((x) => (x ? { ...h } : x)) })
  }

  // El último día que tocaron: con Shift se marca desde ese hasta el que tocan ahora (como en Gmail).
  const last = useRef<number | null>(null)

  const firstOpen = WEEK_ORDER.find((d) => value.days[d])
  const open = openBySchedule(value, now)
  const info = dayInfo(value, todayAR(now))
  const todayNote = info.reason ? `Hoy es ${info.reason}: ${info.hours ? `abre de ${info.hours.open} a ${info.hours.close}` : 'cerrado'}. ` : ''
  const status = open
    ? `Según este horario, ahora está abierto (cierra ${closingTime(value, now)}).`
    : `Según este horario, ahora está cerrado${nextOpening(value, now) ? ` (abre ${nextOpening(value, now)})` : ''}.`

  return (
    <fieldset className="rounded-2xl bg-card p-4 ring-1 ring-line">
      <legend className="sr-only">Horario</legend>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 font-semibold"><Icon name="clock" className="size-4" /> Horario</p>
          <p className="mt-0.5 text-sm text-muted">
            {value.auto ? 'El local abre y cierra solo según este horario.' : 'Activalo para que el local abra y cierre solo, sin tocar el botón.'}
          </p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm font-semibold">
          <span className="hidden sm:inline">Abrir y cerrar automáticamente</span>
          <span className="sm:hidden">Automático</span>
          <Toggle checked={value.auto} onChange={(auto) => onChange({ ...value, auto })} label="Abrir y cerrar automáticamente" />
        </label>
      </div>

      <p className="mt-3 text-xs text-muted">Tip: tocá un día y después otro con <kbd className="rounded border border-line px-1 font-sans">Shift</kbd> apretado: se marcan (o desmarcan) todos los del medio.</p>
      <ul className="mt-2 divide-y divide-line">
        {WEEK_ORDER.map((d) => {
          const h = value.days[d]
          return (
            <li key={d} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
              <Checkbox
                className="w-32 font-medium"
                checked={!!h}
                onChange={(on, { shift }) => {
                  const from = last.current
                  last.current = d
                  // El horario para los que se abren: el del último día tocado, o el del primero abierto.
                  const hours = (from !== null ? value.days[from] : null) ?? (firstOpen !== undefined ? value.days[firstOpen] : null) ?? { open: '09:00', close: '21:00' }
                  if (shift && from !== null && from !== d) {
                    // Todos quedan como quedó el primero que tocaron (marcado o no), como en Gmail.
                    const mark = !!value.days[from]
                    const range = new Set(between(from, d))
                    onChange({ ...value, days: value.days.map((x, i) => (range.has(i) ? (mark ? x ?? { ...hours } : null) : x)) })
                  } else setDay(d, on ? { ...hours } : null)
                }}
              >
                {DAY_NAMES[d]}
              </Checkbox>
              {h ? (
                <>
                  <span className="flex items-center gap-1.5">
                    <Select size="sm" tall label={`${DAY_NAMES[d]}: abre`} value={h.open} onChange={(open) => setDay(d, { ...h, open })} options={timeOptions(h.open)} />
                    <span className="text-muted">a</span>
                    <Select size="sm" tall label={`${DAY_NAMES[d]}: cierra`} value={h.close} onChange={(close) => setDay(d, { ...h, close })} options={timeOptions(h.close)} />
                  </span>
                  {h.close <= h.open && <span className="text-xs text-muted">cierra al día siguiente</span>}
                  {d === firstOpen && (
                    <button type="button" onClick={() => copyToAll(d)} className="text-xs font-semibold text-muted underline underline-offset-2 hover:text-ink">
                      Copiar a todos los días abiertos
                    </button>
                  )}
                </>
              ) : (
                <span className="text-sm text-muted">Cerrado</span>
              )}
            </li>
          )
        })}
      </ul>

      <SpecialDays value={value} onChange={onChange} />

      <p className={`mt-4 rounded-lg px-3 py-2 text-sm ${value.auto ? (open ? 'bg-emerald-50 text-emerald-800' : 'bg-paper text-muted') : 'bg-paper text-muted'}`}>
        {todayNote}{status} {!value.auto && 'Como el automático está apagado, manda el botón del panel.'}
      </p>
    </fieldset>
  )
}
