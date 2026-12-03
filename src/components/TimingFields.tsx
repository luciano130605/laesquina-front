import type { ReactNode } from 'react'
import SlotPicker from './SlotPicker'

/** Cuándo se retira y cómo se paga (lo usan el pedido común y el de grupo). */
export type Timing = {
  open: boolean; canLater: boolean; later: boolean; pickupAt: string | null; payMp: boolean; mp: boolean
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
            {t.later ? (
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
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="font-semibold">{label}</span>
      {children}
    </div>
  )
}

/** Selector de dos (o más) opciones en una sola pastilla. */
function Segmented<T extends string>({ label, value, onChange, options }: {
  label: string
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; disabled?: boolean }[]
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-ink/[.06] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-3.5 py-1.5 text-sm font-semibold disabled:opacity-40 ${value === o.value ? 'bg-primary text-on-primary' : 'text-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
