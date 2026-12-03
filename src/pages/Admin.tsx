import { accentVars } from '../lib/theme'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, DEMO_EVENT, store } from '../lib/store'
import type { Catalog } from '../lib/types'
import { useNow, useTitle } from '../lib/hooks'
import { useLive } from '../lib/live'
import { closingTime, nextOpening, openBySchedule, scheduleOf } from '../lib/hours'
import { Icon, type IconName } from '../components/ui'
import ArmadoTab from '../components/ArmadoTab'
import LocalTab from '../components/LocalTab'
import QrTab from '../components/QrTab'
import OpinionesTab from '../components/OpinionesTab'
import EquipoTab from '../components/EquipoTab'
import ClientesTab from '../components/ClientesTab'
import TvSettingsPanel from '../components/TvSettingsPanel'
import SettingsButton from '../components/SettingsButton'
import Brand from '../components/Brand'

type Tab = 'armado' | 'equipo' | 'clientes' | 'opiniones' | 'local' | 'qr'
const TABS: { id: Tab; label: string }[] = [
  { id: 'armado', label: 'Ingredientes y precios' },
  { id: 'equipo', label: 'Equipo' },
  { id: 'clientes', label: 'Clientes' },
  { id: 'opiniones', label: 'Opiniones' },
  { id: 'local', label: 'Local' },
  { id: 'qr', label: 'QR y llamador' },
]

export default function Admin() {
  const nav = useNavigate()
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [tab, setTab] = useState<Tab>(() => {
    const t = new URLSearchParams(location.search).get('tab') as Tab | null
    return t && TABS.some((x) => x.id === t) ? t : 'armado'
  })
  const [toast, setToast] = useState<string | null>(null)
  const now = useNow(30_000)

  useTitle(catalog ? `Panel · ${catalog.shop.name}` : 'Panel')

  const onError = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) return nav('/login', { replace: true })
    // Modo prueba: ya se abre "Creá tu cuenta", no hace falta otro aviso.
    if (err instanceof ApiError && err.code === 'demo') return
    setToast((err as Error)?.message || 'Algo salió mal')
  }, [nav])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  const load = useCallback(async () => {
    const session = await store.getSession()
    if (!session) return nav('/login', { replace: true })
    setCatalog(await store.getCatalog())
  }, [nav])

  useEffect(() => { load().catch(onError) }, [load, onError])
  // Si otro dispositivo cambia el estado abierto/cerrado, se ve acá.
  useLive(() => { store.getCatalog().then((c) => setCatalog((prev) => (prev ? { ...prev, shop: c.shop } : c))).catch(() => {}) }, ['catalog'], !!catalog)

  if (!catalog) return <div className="grid min-h-dvh place-items-center text-muted">Cargando…</div>

  const { shop } = catalog

  function setOpen(isOpen: boolean) {
    setCatalog((c) => (c ? { ...c, shop: { ...c.shop, isOpen } } : c))
    store.updateShop({ isOpen }).catch(onError)
  }

  return (
    <div style={accentVars(shop.accent)} className="min-h-dvh">
      <header className="deli-bg text-paper">
        <div className="mx-auto max-w-3xl px-5 pt-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-widest text-paper/60">Panel</p>
              <Brand name={shop.name} logoUrl={shop.logoUrl} light className="text-4xl" />
              {shop.address && <p className="mt-1 text-sm text-paper/90">{shop.address}</p>}
            </div>
            {shop.setupPending ? (
              <button
                onClick={() => window.dispatchEvent(new Event(DEMO_EVENT))}
                title="Creá tu cuenta para abrir el local"
                className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-paper"
              >
                Cerrado · modo prueba
              </button>
            ) : scheduleOf(shop).auto ? (
              <AutoStatus open={openBySchedule(scheduleOf(shop), now)} closes={closingTime(scheduleOf(shop), now)} opens={nextOpening(scheduleOf(shop), now)} onClick={() => setTab('local')} />
            ) : (
              <button
                onClick={() => setOpen(!shop.isOpen)}
                role="switch"
                aria-checked={shop.isOpen}
                className={`flex items-center gap-2.5 rounded-full py-2 pr-4 pl-2 text-sm font-bold transition ${
                  shop.isOpen ? 'bg-emerald-600 text-white' : 'bg-white/10 text-paper'
                }`}
              >
                <span className={`relative h-6 w-10 rounded-full transition ${shop.isOpen ? 'bg-white/30' : 'bg-white/20'}`}>
                  <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition ${shop.isOpen ? 'translate-x-4' : ''}`} />
                </span>
                {shop.isOpen ? 'Abierto · tomando pedidos' : 'Cerrado'}
              </button>
            )}
          </div>

          <nav className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Pantallas">
            {[
              { to: '/caja', label: 'Caja', desc: 'Cobrar pedidos', icon: 'cashier' },
              { to: '/cocina', label: 'Cocina', desc: 'Preparar', icon: 'chef' },
              { to: '/llamador', label: 'Llamador', desc: 'Para la tele', icon: 'tv' },
              { to: '/', label: 'Ver como cliente', desc: 'Lo que abre el QR', icon: 'phone' },
            ].map((l) => (
              <Link key={l.to} to={l.to} target="_blank" className="group rounded-2xl bg-paper px-4 py-3 text-ink ring-1 ring-white/10 hover:ring-cheese">
                <span className="flex items-center justify-between">
                  <Icon name={l.icon as IconName} className="size-6 text-ink" />
                  <Icon name="ext" className="size-3.5 text-muted group-hover:text-ink" />
                </span>
                <span className="mt-2 block font-semibold">{l.label}</span>
                <span className="text-xs text-muted">{l.desc}</span>
              </Link>
            ))}
          </nav>

          <div className="mt-2 flex items-end justify-between gap-4">
            <nav className="no-scrollbar flex gap-6 overflow-x-auto" aria-label="Secciones">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  aria-current={tab === t.id ? 'page' : undefined}
                  className="-mb-px shrink-0 border-b-2 border-transparent pt-5 pb-3 text-sm font-semibold text-paper/60 aria-[current]:border-cheese aria-[current]:text-paper"
                >
                  {t.label}
                </button>
              ))}
            </nav>
            <div className="mb-1.5 flex shrink-0 items-center gap-1">
              <SettingsButton catalog={catalog} setCatalog={setCatalog} onError={onError} />
              <button
                onClick={() => store.signOut().then(() => nav('/login'))}
                className="rounded-xl px-3 py-2 text-sm font-semibold text-paper/80 hover:bg-white/10 hover:text-paper"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-8">
        {tab === 'armado' && <ArmadoTab catalog={catalog} setCatalog={setCatalog} onError={onError} />}
        {tab === 'equipo' && <EquipoTab shop={shop} onShopChange={(patch) => setCatalog((c) => (c ? { ...c, shop: { ...c.shop, ...patch } } : c))} onError={onError} />}
        {tab === 'clientes' && <ClientesTab onError={onError} demo={!!shop.setupPending} />}
        {tab === 'opiniones' && <OpinionesTab />}
        {tab === 'local' && <LocalTab catalog={catalog} setCatalog={setCatalog} onError={onError} />}
        {tab === 'qr' && (
          <>
            {shop.setupPending ? (
              <div className="max-w-lg rounded-2xl bg-card p-5 ring-1 ring-line">
                <p className="font-semibold">El QR está disponible cuando crees tu cuenta</p>
                <p className="mt-1 text-sm text-muted">Estás en modo prueba: el local figura cerrado y no se pueden tomar pedidos.</p>
                <button
                  onClick={() => window.dispatchEvent(new Event(DEMO_EVENT))}
                  className="mt-4 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-on-primary"
                >
                  Crear mi cuenta
                </button>
              </div>
            ) : (
              <QrTab shop={shop} />
            )}
            <TvSettingsPanel catalog={catalog} setCatalog={setCatalog} onError={onError} />
          </>
        )}
      </main>

      {toast && (
        <div role="status" className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-2xl bg-ink px-4 py-3 text-sm text-paper shadow-xl">
          {toast}
        </div>
      )}
    </div>
  )
}

/** Con horario automático: el estado se muestra solo (no hay botón). */
function AutoStatus({ open, closes, opens, onClick }: { open: boolean; closes: string | null; opens: string | null; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      title="Horario automático · tocá para cambiarlo"
      className={`flex items-center gap-2 rounded-full py-2 pr-4 pl-3 text-sm font-bold ${open ? 'bg-emerald-600 text-white' : 'bg-white/10 text-paper'}`}
    >
      {open ? `Abierto · cierra ${closes}` : `Cerrado${opens ? ` · abre ${opens.replace(' a las ', ' ')}` : ''}`}
    </button>
  )
}
