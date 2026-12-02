import type { Dispatch, SetStateAction } from 'react'
import { store } from '../lib/store'
import type { Catalog } from '../lib/types'
import { SPOT_OPTIONS, tvOf, type TvSettings } from '../lib/tv'
import { Icon, Toggle } from './ui'

/** Opciones de la tele del llamador. Se guardan al toque y la tele se actualiza sola. */
export default function TvSettingsPanel({ catalog, setCatalog, onError }: {
  catalog: Catalog
  setCatalog: Dispatch<SetStateAction<Catalog | null>>
  onError: (e: unknown) => void
}) {
  const shop = catalog.shop
  const tv = tvOf(shop)

  function set<K extends keyof TvSettings>(k: K, v: TvSettings[K]) {
    const next = { ...tv, [k]: v }
    setCatalog((c) => (c ? { ...c, shop: { ...c.shop, tv: next } } : c))
    store.updateShop({ tv: next }).catch(onError)
  }

  const row = 'flex items-center justify-between gap-4 py-3'
  const chip = 'rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-line aria-pressed:bg-ink aria-pressed:text-paper aria-pressed:ring-ink'

  return (
    <section className="mt-10 rounded-2xl bg-card p-5 ring-1 ring-line" aria-labelledby="tele">
      <h2 id="tele" className="flex items-center gap-2 font-display text-xl font-bold"><Icon name="tv" className="size-5" /> Tele del llamador</h2>
      <p className="mt-1 text-sm text-muted">Los cambios se guardan solos y la tele se actualiza sin recargarla.</p>

      <div className="mt-3 divide-y divide-line">
        <label className={row}>
          <span>
            <span className="block font-semibold">Sonido</span>
            <span className="text-sm text-muted">
              {shop.muted ? 'Silenciado desde Ajustes (pantallas del local).' : 'Suena cuando un pedido está listo.'}
            </span>
          </span>
          {shop.muted ? <span className="text-sm font-semibold text-muted">Apagado</span> : <Toggle checked={tv.sound} onChange={(v) => set('sound', v)} label="Sonido" />}
        </label>
        <label className={row}>
          <span>
            <span className="block font-semibold">Carrusel de combos</span>
            <span className="text-sm text-muted">Cuando no hay pedidos, pasan los combos con el QR.</span>
          </span>
          <Toggle checked={tv.carousel} onChange={(v) => set('carousel', v)} label="Carrusel de combos" />
        </label>
        <label className={row}>
          <span className="block font-semibold">Reloj</span>
          <Toggle checked={tv.clock} onChange={(v) => set('clock', v)} label="Reloj" />
        </label>
        <div className={row}>
          <span>
            <span className="block font-semibold">Cartel de “¡Listo!”</span>
            <span className="text-sm text-muted">Cuánto queda en pantalla.</span>
          </span>
          <div className="flex gap-1.5" role="group" aria-label="Duración del cartel">
            {SPOT_OPTIONS.map((s) => (
              <button key={s} type="button" aria-pressed={tv.spotSeconds === s} onClick={() => set('spotSeconds', s)} className={chip}>{s} s</button>
            ))}
          </div>
        </div>
        <div className={`${row} flex-wrap`}>
          <span>
            <span className="block font-semibold">Orientación</span>
            <span className="text-sm text-muted">Vertical, para teles o monitores parados.</span>
          </span>
          <div className="flex gap-1.5" role="group" aria-label="Orientación">
            {([['auto', 'Automática'], ['horizontal', 'Horizontal'], ['vertical', 'Vertical']] as const).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={tv.orientation === v} onClick={() => set('orientation', v)} className={chip}>{label}</button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
