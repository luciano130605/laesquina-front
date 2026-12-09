import type { ReactNode } from 'react'
import { useA11yOn } from '../lib/a11y'
import SlotPicker from './SlotPicker'

/** Cuándo se retira y cómo se paga (lo usan el pedido común y el de grupo). */
export type Timing = {
  open: boolean; canLater: boolean; later: boolean; pickupAt: string | null; payMp: boolean; mp: boolean
  /** A distancia (sin escanear el QR): se paga sí o sí con Mercado Pago. */
  remote?: boolean
  setLater: (v: boolean) => void; setPickupAt: (v: string | null) => void; setPayMp: (v: boolean) => void
}

/** Retiro y pago: dos renglones simples, cada uno con su selector de dos opciones. */
export default function TimingFields({ t }: { t: Timing }) {
  if (!t.canLater && !t.mp) return null
  return (
    <div className="mt-5 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
      {t.canLater && (
        <div className="px-4 py-3">
          <Row label="Retiro">
            <Segmented
              label="Cuándo lo retirás"
              value={t.later ? 'later' : 'now'}
              onChange={(v) => t.setLater(v === 'later')}
              options={[
                { value: 'now', label: 'Ahora', disabled: !t.open },
                { value: 'later', label: 'Más tarde' },
              ]}
            />
          </Row>
          {!t.open && !t.later && <p className="mt-1.5 text-xs text-muted">Ahora está cerrado: elegí un horario.</p>}
          {t.later && <div className="mt-3"><SlotPicker value={t.pickupAt} onChange={t.setPickupAt} /></div>}
        </div>
      )}
      {t.mp && (
        <div className="px-4 py-3">
          <Row label="Pago">
            {t.later || t.remote ? (
              <span className="text-sm font-semibold">Mercado Pago</span>
            ) : (
              <Segmented
                label="Cómo pagás"
                value={t.payMp ? 'mp' : 'caja'}
                onChange={(v) => t.setPayMp(v === 'mp')}
                options={[
                  { value: 'caja', label: 'En la caja' },
                  { value: 'mp', label: 'Mercado Pago' },
                ]}
              />
            )}
          </Row>
        </div>
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  // Con letra grande no entran en un renglón: el título arriba y las opciones a todo el ancho.
  const aa = useA11yOn()
  return (
    <div className={aa ? 'flex flex-col gap-2.5' : 'flex items-center justify-between gap-3'}>
      <span className={aa ? 'text-lg font-bold' : 'font-semibold'}>{label}</span>
      {children}
    </div>
  )
}

/** Selector de dos (o más) opciones en una sola pastilla; el resaltado se desliza a la elegida. */
export function Segmented<T extends string>({ label, value, onChange, options }: {
  label: string
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; disabled?: boolean }[]
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value))
  const aa = useA11yOn()
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`relative grid rounded-full p-1 ${aa ? 'ring-2 ring-line' : 'bg-ink/[.06]'}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-full bg-primary shadow-sm transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={`relative z-10 whitespace-nowrap rounded-full font-semibold transition-colors duration-300 disabled:opacity-40 ${aa ? 'px-1.5 py-3 text-base' : 'px-3.5 py-1.5 text-sm'} ${value === o.value ? 'text-on-primary font-bold' : aa ? 'text-ink' : 'text-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
