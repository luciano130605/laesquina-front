import { useRef, useState } from 'react'
import { DAY_NAMES, WEEK_ORDER, dayTimes, shiftFits, type DayHours } from '../lib/hours'
import type { Cook } from '../lib/types'
import { Button, Checkbox, Modal } from './ui'
import Select from './Select'

/** Los días entre dos (en el orden en que se muestran, lunes primero), los dos incluidos. */
function between(a: number, b: number) {
  const i = WEEK_ORDER.indexOf(a), j = WEEK_ORDER.indexOf(b)
  return WEEK_ORDER.slice(Math.min(i, j), Math.max(i, j) + 1)
}

const copyOf = (h: { open: string; close: string }): DayHours => ({ open: h.open, close: h.close })

/** Ajusta un turno al horario del local de ese día (si no entra, usa el del local). */
function fitTo(h: { open: string; close: string }, local: DayHours): DayHours {
  if (!local) return null
  return shiftFits(h, local) ? copyOf(h) : copyOf(local)
}

/**
 * Horario de turno de una persona de la cocina. Con horario, "en turno" se prende y
 * se apaga solo; sin horario, se maneja a mano.
 */
export default function ShiftEditor({ cook, local, open, onClose, onSave }: {
  cook: Cook
  /** Horario del local (domingo = 0): los turnos tienen que caer adentro. */
  local: DayHours[]
  open: boolean
  onClose: () => void
  onSave: (shifts: DayHours[] | null) => Promise<void>
}) {
  const [days, setDays] = useState<DayHours[]>(() => cook.shifts ?? Array(7).fill(null))
  const [busy, setBusy] = useState(false)
  // El último día que tocaron: con Shift se marca desde ese hasta el que tocan ahora (como en Gmail).
  const last = useRef<number | null>(null)
  const setDay = (d: number, h: DayHours) => setDays((x) => x.map((v, i) => (i === d ? h : v)))
  const first = WEEK_ORDER.find((d) => days[d])
  const any = days.some(Boolean)
  const invalid = days.some((h, d) => h && !shiftFits(h, local[d]))

  async function save(value: DayHours[] | null) {
    setBusy(true)
    try {
      await onSave(value)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Turno de ${cook.name}`}>
      <p className="-mt-3 mb-4 text-sm text-muted">Marcá los días que trabaja y a qué hora entra y sale, dentro del horario del local. En esos horarios queda <b className="text-ink">en turno</b> solo y le caen pedidos.</p>
      <p className="mb-2 text-xs text-muted">Tip: tocá un día y después otro con <kbd className="rounded border border-line px-1 font-sans">Shift</kbd> apretado: se marcan (o desmarcan) todos los del medio.</p>
      <ul className="divide-y divide-line rounded-2xl bg-card px-4 ring-1 ring-line">
        {WEEK_ORDER.map((d) => {
          const h = days[d]
          const shop = local[d]
          const times = dayTimes(shop)
          const startOpts = times.slice(0, -1).map((t) => ({ value: t, label: t }))
          // La salida: después de la entrada y hasta que cierra el local.
          const endOpts = h ? times.slice(times.indexOf(h.open) + 1).map((t) => ({ value: t, label: t })) : []
          const wrong = !!h && !shiftFits(h, shop)
          return (
            <li key={d} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
              <Checkbox
                className={`w-28 font-medium ${shop ? '' : 'text-muted'}`}
                checked={!!h}
                disabled={!shop && !h}
                onChange={(on, { shift }) => {
                  const from = last.current
                  last.current = d
                  const base = (from !== null ? days[from] : null) ?? (first !== undefined ? days[first] : null) ?? shop!
                  if (shift && from !== null && from !== d) {
                    // Del medio, solo los días que abre el local.
                    // Todos quedan como quedó el primero que tocaron (marcado o no), como en Gmail.
                    const mark = !!days[from]
                    const range = new Set(between(from, d))
                    setDays((x) => x.map((v, i) => (range.has(i) ? (mark ? (local[i] ? v ?? fitTo(base, local[i]) : v) : null) : v)))
                  } else setDay(d, on ? fitTo(base, shop) : null)
                }}
              >
                {DAY_NAMES[d]}
              </Checkbox>
              {!shop ? (
                <span className="text-sm text-muted">{h ? <span className="font-semibold text-red-700">El local cierra este día: destildalo</span> : 'El local está cerrado'}</span>
              ) : h ? (
                <span className="flex flex-wrap items-center gap-1.5">
                  <Select
                    size="sm"
                    label={`${DAY_NAMES[d]}: entra`}
                    value={h.open}
                    onChange={(open) => {
                      // Si la salida quedó antes de la nueva entrada, la llevamos al cierre.
                      const ok = shiftFits({ open, close: h.close }, shop)
                      setDay(d, { open, close: ok ? h.close : shop.close })
                    }}
                    options={startOpts}
                    tall
                  />
                  <span className="text-sm text-muted">a</span>
                  <Select size="sm" label={`${DAY_NAMES[d]}: sale`} value={h.close} onChange={(close) => setDay(d, { ...h, close })} options={endOpts} tall />
                  {wrong && <span className="text-xs font-semibold text-red-700">Fuera del horario del local ({shop.open}–{shop.close})</span>}
                </span>
              ) : (
                <span className="text-sm text-muted">No trabaja <span className="text-xs">· local {shop.open}–{shop.close}</span></span>
              )}
              {d === first && h && (
                <button
                  type="button"
                  onClick={() => setDays((x) => x.map((v, i) => (v ? fitTo(h, local[i]) : v)))}
                  className="ml-auto text-xs font-semibold text-muted underline underline-offset-2 hover:text-ink"
                >
                  Mismo horario en todos
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {invalid && <p className="mt-2 text-sm text-red-700">Hay turnos fuera del horario del local. Corregilos para guardar.</p>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        {cook.shifts ? (
          <Button variant="ghost" disabled={busy} onClick={() => save(null)}>Quitar horario (manejarlo a mano)</Button>
        ) : <span />}
        <Button disabled={busy || !any || invalid} onClick={() => save(days)}>
          {busy ? 'Guardando…' : 'Guardar horario'}
        </Button>
      </div>
    </Modal>
  )
}
