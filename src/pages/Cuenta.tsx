import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { accentVars } from '../lib/theme'
import { useShop } from '../lib/useShop'
import { useTitle } from '../lib/hooks'
import { store } from '../lib/store'
import { setCustomer, useCustomer } from '../lib/cuenta'
import { enableAccountPush, isIOS, isStandalone, pushSupport, syncAccountPush, type NotifyState } from '../lib/notify'
import { formatPrice } from '../lib/format'
import Brand from '../components/Brand'
import Sellos from '../components/Sellos'
import { useConfirm } from '../components/Confirm'
import { Toggle } from '../components/ui'

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'numeric' })

/** Mi cuenta: sellos, premio, promos, avisos y datos. */
export default function Cuenta() {
  const nav = useNavigate()
  const me = useCustomer()
  const shop = useShop()
  const ask = useConfirm()
  const [push, setPush] = useState<NotifyState | null>(null)
  const [install, setInstall] = useState<InstallEvent | null>(null)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  useTitle(shop ? `Mi cuenta · ${shop.name}` : 'Mi cuenta')

  // Si este celular ya tenía los avisos activados, quedan activados (y guardados en la cuenta).
  const meId = me?.id
  useEffect(() => {
    if (!meId) return
    syncAccountPush((sub) => store.saveCustomerPush(sub)).then((ok) => { if (ok) setPush('on') }).catch(() => {})
  }, [meId])

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (me === undefined) return <div className="grid min-h-dvh place-items-center bg-paper text-muted">Cargando…</div>
  if (me === null) return <Navigate to="/entrar" replace />

  const support = pushSupport()
  const pushState: NotifyState = push ?? (me.push ? 'on' : support === 'ok' ? (Notification.permission === 'denied' ? 'denied' : 'ask') : support)
  const showInstall = !isStandalone() && (isIOS() || install)

  async function activatePush() {
    setError(null)
    try {
      const s = await enableAccountPush((sub) => store.saveCustomerPush(sub))
      setPush(s)
      if (s === 'on') setCustomer({ ...me!, push: true })
    } catch {
      setError('No se pudieron activar los avisos. Probá de nuevo.')
    }
  }

  async function save(patch: { name?: string; promos?: boolean }) {
    setError(null)
    try {
      setCustomer(await store.updateMe(patch))
      setEditing(false)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function logout() {
    await store.customerLogout().catch(() => {})
    setCustomer(null)
    nav('/')
  }

  async function remove() {
    const ok = await ask({
      title: '¿Borrar tu cuenta?',
      message: 'Se borran tu mail, tus sellos y tus premios. No se puede deshacer.',
      confirmLabel: 'Borrar mi cuenta',
      cancelLabel: 'Volver',
      danger: true,
    })
    if (!ok) return
    try {
      await store.deleteMe()
      setCustomer(null)
      nav('/')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const card = 'rounded-2xl bg-card p-4 ring-1 ring-line'

  return (
    <div style={shop ? accentVars(shop.accent) : undefined} className="mx-auto min-h-dvh max-w-md bg-paper pb-10">
      <div className="deli-bg rounded-b-[2rem] px-5 pt-6 pb-7 text-cream">
        <div className="flex items-center justify-between gap-3">
          {shop && <Brand name={shop.name} logoUrl={shop.logoUrl} light className="text-xl" />}
          <Link to="/" className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]">Pedir</Link>
        </div>
        <h1 className="mt-5 titulo text-[1.7rem]">Hola, {me.name.split(' ')[0]}</h1>
        <p className="mt-1 break-all text-cream/65">{me.email}</p>
      </div>

      <div className="mt-4 grid gap-3 px-5">
        <section className={card}>
          <p className="font-display text-xs font-bold tracking-[0.2em] text-[var(--accent)] uppercase">Tu tarjeta</p>
          <div className="mt-3"><Sellos stamps={me.stamps} rewards={me.rewards} nextExpiry={me.nextExpiry} /></div>
          {me.rewards > 0 && (
            <Link to="/?premio=1" className="mt-4 block rounded-2xl bg-[var(--accent)] py-3.5 text-center font-bold text-[var(--on-accent)]">
              Pedir mi clásico gratis
            </Link>
          )}
          <p className="mt-3 text-xs text-muted">
            Cada sánguche suma un sello (un combo, uno). El premio cubre un clásico de {shop ? formatPrice(shop.basePrice) : ''}: si elegís uno más caro, pagás la diferencia.
          </p>
        </section>

        {me.offers.length > 0 && (
          <section className="grid gap-2">
            <p className="mt-2 font-display text-xs font-bold tracking-[0.2em] text-muted uppercase">Solo para vos</p>
            {me.offers.map((o) => (
              <div key={o.id} className="rounded-2xl bg-ink p-4 text-paper">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-bold leading-snug">{o.title}</p>
                  {o.percent > 0 && <span className="shrink-0 rounded-full bg-[var(--accent)] px-2.5 py-1 text-sm font-extrabold text-[var(--on-accent)]">{o.percent}% off</span>}
                </div>
                {o.body && <p className="mt-1 text-sm text-paper/75">{o.body}</p>}
                {o.endsAt && <p className="mt-2 text-xs text-paper/55">Hasta el {fmtDay(o.endsAt)}</p>}
              </div>
            ))}
            <p className="text-xs text-muted">El descuento se aplica solo al pedir con tu cuenta.</p>
          </section>
        )}

        <section className={card}>
          <p className="font-semibold">Avisos en este celular</p>
          <p className="mt-0.5 text-sm text-muted">Te avisamos de promos y cuando tu pedido está listo.</p>
          {pushState === 'on' ? (
            <p className="mt-3 rounded-xl bg-ink/[.06] px-3 py-2.5 text-sm font-semibold">Avisos activados</p>
          ) : pushState === 'ios-install' ? (
            <p className="mt-3 rounded-xl bg-ink/[.06] px-3 py-2.5 text-sm">
              En iPhone los avisos llegan si agregás La Esquina a tu inicio: tocá <strong>Compartir</strong> → <strong>Agregar a inicio</strong>, abrila desde ahí y volvé a esta pantalla.
            </p>
          ) : pushState === 'denied' ? (
            <p className="mt-3 rounded-xl bg-ink/[.06] px-3 py-2.5 text-sm">Los avisos están bloqueados en el navegador. Podés habilitarlos desde la configuración del sitio.</p>
          ) : pushState === 'unsupported' ? (
            <p className="mt-3 rounded-xl bg-ink/[.06] px-3 py-2.5 text-sm">Este navegador no tiene avisos. Te mandamos las promos por mail.</p>
          ) : (
            <button onClick={activatePush} className="mt-3 w-full rounded-2xl bg-primary py-3 font-bold text-on-primary">Activar avisos</button>
          )}
        </section>

        {showInstall && (
          <section className={card}>
            <p className="font-semibold">Tené La Esquina en tu inicio</p>
            <p className="mt-0.5 text-sm text-muted">Se abre como una app, sin buscar el link.</p>
            {install ? (
              <button
                onClick={async () => { await install.prompt(); setInstall(null) }}
                className="mt-3 w-full rounded-2xl bg-primary py-3 font-bold text-on-primary"
              >
                Agregar a inicio
              </button>
            ) : (
              <p className="mt-3 rounded-xl bg-ink/[.06] px-3 py-2.5 text-sm">Tocá <strong>Compartir</strong> en Safari y después <strong>Agregar a inicio</strong>.</p>
            )}
          </section>
        )}

        <section className={`${card} divide-y divide-line py-1`}>
          <div className="py-3">
            {editing ? (
              <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) void save({ name: name.trim() }) }} className="flex gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 40))}
                  autoFocus
                  aria-label="Tu nombre"
                  className="min-w-0 flex-1 rounded-xl border border-line bg-card px-3 py-2 font-semibold outline-none focus:border-ink/50"
                />
                <button type="submit" className="rounded-xl bg-primary px-3 text-sm font-bold text-on-primary">Guardar</button>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span><span className="block text-xs text-muted">Nombre</span><span className="font-semibold">{me.name}</span></span>
                <button onClick={() => { setName(me.name); setEditing(true) }} className="text-sm font-semibold underline underline-offset-4">Cambiar</button>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 py-3">
            <span><span className="block font-semibold">Promos por mail</span><span className="text-xs text-muted">Te escribimos solo cuando hay algo bueno.</span></span>
            <Toggle checked={me.promos} onChange={(v) => save({ promos: v })} label="Promos por mail" />
          </div>
        </section>

        {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{error}</p>}

        <button onClick={logout} className="rounded-2xl bg-card py-3.5 font-bold ring-1 ring-line">Cerrar sesión</button>
        <button onClick={remove} className="py-2 text-sm font-semibold text-muted underline underline-offset-4">Borrar mi cuenta</button>
      </div>
    </div>
  )
}
