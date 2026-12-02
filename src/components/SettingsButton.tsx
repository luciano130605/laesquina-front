import { useState, type Dispatch, type SetStateAction } from 'react'
import { store } from '../lib/store'
import type { Catalog, Shop } from '../lib/types'
import { Button, Icon, Modal, Toggle } from './ui'

type Patch = Partial<Pick<Shop, 'muted' | 'clientSound' | 'clientVibrate'>>

/** "Ajustes" del local: sonido de las pantallas internas y aviso en el celular del cliente. */
export default function SettingsButton({ catalog, setCatalog, onError }: {
  catalog: Catalog
  setCatalog: Dispatch<SetStateAction<Catalog | null>>
  onError: (e: unknown) => void
}) {
  const [open, setOpen] = useState(false)
  const shop = catalog.shop

  function save(patch: Patch) {
    setCatalog((c) => (c ? { ...c, shop: { ...c.shop, ...patch } } : c))
    store.updateShop(patch).catch(onError)
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Ajustes"
        title="Ajustes"
        className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-paper/80 hover:bg-white/10 hover:text-paper"
      >
        <Icon name="settings" className="size-5" /> Ajustes
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Ajustes">
        <div className="space-y-5">
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-widest text-muted">Pantallas del local</h3>
            <div className="mt-2 rounded-2xl bg-card px-4 ring-1 ring-line">
              <Row
                title="Sonido"
                label="Sonido de las pantallas del local"
                text={shop.muted ? 'Silenciado: el llamador, la caja y la cocina no hacen ruido.' : 'Suena el llamador cuando sale un pedido.'}
                checked={!shop.muted}
                onChange={(on) => save({ muted: !on })}
              />
            </div>
          </section>

          <section>
            <h3 className="text-xs font-semibold uppercase tracking-widest text-muted">Celular del cliente</h3>
            <p className="mt-1 text-xs text-muted">Cuando su pedido está listo.</p>
            <div className="mt-2 divide-y divide-line rounded-2xl bg-card px-4 ring-1 ring-line">
              <Row
                title="Sonido"
                label="Sonido en el celular del cliente"
                text="Suena un aviso en su celular."
                checked={shop.clientSound !== false}
                onChange={(on) => save({ clientSound: on })}
              />
              <Row
                title="Vibración"
                label="Vibración en el celular del cliente"
                text="El celular vibra."
                checked={shop.clientVibrate !== false}
                onChange={(on) => save({ clientVibrate: on })}
              />
            </div>
          </section>

          <p className="text-xs text-muted">Se guarda solo y se aplica al instante en las pantallas abiertas.</p>
          <div className="flex justify-end">
            <Button onClick={() => setOpen(false)}>Listo</Button>
          </div>
        </div>
      </Modal>
    </>
  )
}

function Row({ title, label, text, checked, onChange }: { title: string; label: string; text: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 py-3">
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="text-sm text-muted">{text}</span>
      </span>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </label>
  )
}
