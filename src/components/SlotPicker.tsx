import { useEffect, useState } from 'react'
import { store } from '../lib/store'
import type { SlotsAnswer } from '../lib/types'
import Select from './Select'

/**
 * Elegir cuándo retirarlo: el día (hoy, mañana o cualquier otro) y la hora.
 * Los horarios salen del horario del local; se refrescan cada minuto.
 */
export default function SlotPicker({ value, onChange }: { value: string | null; onChange: (at: string | null) => void }) {
  const [day, setDay] = useState<string | undefined>(undefined)
  const [data, setData] = useState<SlotsAnswer | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const load = () =>
      store.getSlots(day)
        .then((a) => { if (alive) { setData(a); setError(null) } })
        .catch((e) => alive && setError((e as Error).message))
    load()
    const t = setInterval(load, 60_000)
    return () => { alive = false; clearInterval(t) }
  }, [day])

  // Si el horario elegido dejó de estar (pasó la hora, cambió el día), se borra la elección.
  useEffect(() => {
    if (data && value && !data.slots.some((s) => s.at === value)) onChange(null)
  }, [data, value, onChange])

  if (error) return <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
  if (!data) return <p className="py-3 text-sm text-muted">Buscando horarios…</p>
  if (!data.days.length) return <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-900 ring-1 ring-amber-200">No hay horarios disponibles por ahora.</p>

  return (
    <div className="grid grid-cols-[1.3fr_1fr] gap-2">
      <div>
        <p className="mb-1 text-xs font-semibold text-muted">Día</p>
        <Select
          label="Día para retirar"
          tall
          className="w-full"
          value={data.day ?? ''}
          onChange={(d) => { setDay(d); onChange(null) }}
          options={data.days.map((d) => ({ value: d.day, label: d.label }))}
        />
      </div>
      <div>
        <p className="mb-1 text-xs font-semibold text-muted">Hora</p>
        <Select
          label="Hora para retirar"
          tall
          className="w-full"
          placeholder="Elegí"
          value={value ?? ''}
          onChange={(at) => onChange(at || null)}
          options={data.slots.map((s) => ({ value: s.at, label: s.time }))}
        />
      </div>
    </div>
  )
}
