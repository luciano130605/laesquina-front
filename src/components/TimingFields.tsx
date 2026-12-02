import SlotPicker from './SlotPicker'

/** Cuándo se retira y cómo se paga (lo usan el pedido común y el de grupo). */
export type Timing = {
  open: boolean; canLater: boolean; later: boolean; pickupAt: string | null; payMp: boolean; mp: boolean
  setLater: (v: boolean) => void; setPickupAt: (v: string | null) => void; setPayMp: (v: boolean) => void
}

/** ¿Cuándo lo retirás? y ¿Cómo pagás? */
export default function TimingFields({ t }: { t: Timing }) {
  return (
    <div className="mt-5 space-y-5">
      {t.canLater && (
        <section>
          <h2 className="text-sm font-semibold">¿Cuándo lo retirás?</h2>
          <div className="mt-1.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Cuándo lo retirás">
            <Choice selected={!t.later} disabled={!t.open} onClick={() => t.setLater(false)} title="Ahora" text={t.open ? 'Lo antes posible' : 'Ahora está cerrado'} />
            <Choice selected={t.later} onClick={() => t.setLater(true)} title="Más tarde" text="Elegís el horario" />
          </div>
          {t.later && <div className="mt-3"><SlotPicker value={t.pickupAt} onChange={t.setPickupAt} /></div>}
        </section>
      )}
      {t.mp && (
        <section>
          <h2 className="text-sm font-semibold">¿Cómo pagás?</h2>
          {t.later ? (
            <p className="mt-1.5 rounded-xl bg-card px-3 py-2.5 text-sm ring-1 ring-line">
              Los pedidos para más tarde se pagan ahora, con <b>Mercado Pago</b>.
            </p>
          ) : (
            <div className="mt-1.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Cómo pagás">
              <Choice selected={!t.payMp} onClick={() => t.setPayMp(false)} title="En la caja" text="Efectivo, tarjeta o QR" />
              <Choice selected={t.payMp} onClick={() => t.setPayMp(true)} title="Mercado Pago" text="Ahora, desde el celu" />
            </div>
          )}
        </section>
      )}
    </div>
  )
}

export function Choice({ selected, disabled, onClick, title, text }: { selected: boolean; disabled?: boolean; onClick: () => void; title: string; text: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-2xl px-3.5 py-3 text-left ring-1 transition disabled:opacity-40 ${selected ? 'bg-primary text-on-primary ring-primary' : 'bg-card ring-line'}`}
    >
      <span className="block font-semibold">{title}</span>
      <span className={`block text-xs ${selected ? 'text-on-primary/70' : 'text-muted'}`}>{text}</span>
    </button>
  )
}
