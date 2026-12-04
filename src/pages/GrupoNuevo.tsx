import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import SlotPicker from '../components/SlotPicker'
import { Segmented } from '../components/TimingFields'
import { Icon } from '../components/ui'
import { useCustomer } from '../lib/cuenta'
import { hhmm } from '../lib/format'
import { useTitle } from '../lib/hooks'
import { NAME_KEY, saveGroupMe } from '../lib/keys'
import { enableAccountPush } from '../lib/notify'
import { store } from '../lib/store'
import { accentVars } from '../lib/theme'
import { GROUP_CLOSE_MINUTES, type Catalog, type GroupPayMode } from '../lib/types'

/**
 * Armar un pedido de grupo: a qué hora lo retiran (hoy o mañana, en el horario del local)
 * y cómo pagan. Después se pasa el link.
 */
export default function GrupoNuevo() {
  const nav = useNavigate()
  const me = useCustomer()
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '')
  const [pickupAt, setPickupAt] = useState<string | null>(null)
  const [payMode, setPayMode] = useState<GroupPayMode>('each')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useTitle('Pedido de grupo')

  useEffect(() => { store.getPublicCatalog().then(setCatalog).catch(() => setCatalog(null)) }, [])
  useEffect(() => { if (me?.name) setName((n) => n || me.name) }, [me])

  const closes = pickupAt ? new Date(Date.parse(pickupAt) - GROUP_CLOSE_MINUTES * 60_000).toISOString() : null

  async function create() {
    setError(null)
    if (!name.trim()) return setError('Poné tu nombre.')
    if (!pickupAt) return setError('Elegí a qué hora lo retiran.')
    setBusy(true)
    try {
      const g = await store.createGroup({ hostName: name.trim(), pickupAt, payMode })
      saveGroupMe(g.id, { memberId: g.memberId, key: g.key })
      try { localStorage.setItem(NAME_KEY, name.trim()) } catch { /* sin espacio */ }
      // Para el "¡Listo!": se pide con el toque (si no quiere, sigue igual).
      void enableAccountPush((sub) => store.saveGroupPush(g.id, g, sub)).catch(() => {})
      nav(`/grupo/${g.id}`, { replace: true })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div style={catalog ? accentVars(catalog.shop.accent) : undefined} className="mx-auto flex min-h-dvh max-w-md flex-col bg-paper">
      <header className="flex items-center justify-between px-5 pt-4">
        <Link to="/" className="-ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-muted">
          <Icon name="back" /> Volver
        </Link>
        {me?.name && <span className="text-sm text-muted">{me.name}</span>}
      </header>

      <main className="flex-1 px-5 pb-32">
        <h1 className="mt-5 titulo text-[1.8rem]">Pedido de grupo</h1>
        <p className="mt-1 text-muted">Pasás un link y cada uno pide lo suyo desde su celular.</p>

        {!me && (
          <label className="mt-6 block">
            <span className="font-semibold">Tu nombre</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 40))}
              autoComplete="given-name"
              className="mt-2 w-full rounded-2xl border border-line bg-card px-4 py-3 text-lg font-semibold outline-none focus:border-[var(--accent)]"
            />
          </label>
        )}

        <section className="mt-7">
          <h2 className="font-semibold">¿Cuándo lo retiran?</h2>
          <div className="mt-3"><SlotPicker soon value={pickupAt} onChange={setPickupAt} /></div>
          <p className="mt-2 text-sm text-muted">
            Hoy o mañana, en el horario del local.{closes && <> Se suman y pagan hasta las {hhmm(closes)}.</>}
          </p>
        </section>

        <section className="mt-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">¿Cómo pagan?</h2>
            <Segmented
              label="Cómo pagan"
              value={payMode}
              onChange={setPayMode}
              options={[{ value: 'each', label: 'Cada uno' }, { value: 'host', label: 'Pago yo todo' }]}
            />
          </div>
          <p className="mt-2 text-sm text-muted">
            {payMode === 'each'
              ? 'Cada uno paga lo suyo con Mercado Pago al sumarse.'
              : 'Cada uno elige lo suyo y vos pagás el total con Mercado Pago.'}
          </p>
        </section>

        {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{error}</p>}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md bg-gradient-to-t from-paper via-paper/95 to-paper/0 px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          onClick={create}
          disabled={busy || !pickupAt || !name.trim()}
          className="w-full rounded-2xl bg-[var(--accent)] py-4 font-bold text-[var(--on-accent)] shadow-lg active:scale-[.99] disabled:opacity-50"
        >
          {busy ? 'Armando…' : 'Crear y pasar el link'}
        </button>
      </div>
    </div>
  )
}
