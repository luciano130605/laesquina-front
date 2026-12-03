import { accentVars } from '../lib/theme'
import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { DEMO_EVENT, store } from '../lib/store'
import { DEFAULT_PIN_LOCK, DEFAULT_SCHEDULING, LEAD_OPTIONS, PIN_MINUTES, type Catalog, type PinLock, type Shop } from '../lib/types'
import { PinInput } from './DemoGate'
import Select from './Select'
import { Button, Checkbox, Field, PasswordInput, inputClass } from './ui'
import { useNavigate } from 'react-router-dom'
import { cleanGoogleReview, cleanInstagram } from '../lib/social'
import ScheduleEditor from './ScheduleEditor'
import { scheduleOf } from '../lib/hours'

type Props = {
  catalog: Catalog
  setCatalog: Dispatch<SetStateAction<Catalog | null>>
  onError: (e: unknown) => void
}

export default function LocalTab({ catalog, setCatalog, onError }: Props) {
  const [form, setForm] = useState<Shop>(() => ({ ...catalog.shop, schedule: scheduleOf(catalog.shop) }))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const set = <K extends keyof Shop>(k: K, v: Shop[K]) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false) }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const ig = cleanInstagram(form.instagram ?? '')
    if (ig === null) return onError(new Error('El usuario de Instagram no es válido. Poné solo el usuario, por ejemplo @laesquina.'))
    const g = cleanGoogleReview(form.googleReviewUrl ?? '')
    if (g === null) return onError(new Error('El link de reseñas tiene que ser un link de Google (por ejemplo https://g.page/r/…).'))
    form.instagram = ig
    form.googleReviewUrl = g
    setSaving(true)
    try {
      // Lo que se maneja desde otros lados (abrir/cerrar, precio base, tele, equipo) no se pisa.
      // Nombre, dirección, logo y color son fijos del local: no se mandan.
      const { minutesPerSandwich, schedule, instagram, googleReviewUrl, scheduling } = form
      const patch = { minutesPerSandwich, schedule, instagram, googleReviewUrl, scheduling }
      await store.updateShop(patch)
      setCatalog((c) => (c ? { ...c, shop: { ...c.shop, ...patch } } : c))
      setSaved(true)
    } catch (err) {
      onError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
    <form onSubmit={submit} className="max-w-lg space-y-5" style={accentVars(form.accent)}>
      <Field
        label="Minutos por sánguche"
        hint="Para el tiempo estimado que ve el cliente. Se usa al principio del día; después se ajusta solo con los tiempos reales."
      >
        <input
          type="number"
          min={1}
          max={60}
          value={form.minutesPerSandwich ?? 4}
          onChange={(e) => set('minutesPerSandwich', Math.min(60, Math.max(1, Number(e.target.value) || 1)))}
          className={`${inputClass} w-28 tabular-nums`}
        />
      </Field>
      <Field label="Anticipación para pedidos con horario" hint="El cliente no puede elegir un horario más cercano que esto.">
        <Select
          label="Anticipación para pedidos con horario"
          value={form.scheduling?.leadMinutes === 60 ? 60 : 30}
          onChange={(leadMinutes) => set('scheduling', { ...DEFAULT_SCHEDULING, ...(form.scheduling ?? {}), leadMinutes })}
          options={LEAD_OPTIONS.map((n) => ({ value: n, label: n === 60 ? '1 hora' : `${n} minutos` }))}
          className="w-48"
        />
      </Field>
      <ScheduleEditor value={form.schedule!} onChange={(v) => set('schedule', v)} />
      <fieldset className="space-y-4 rounded-2xl bg-card p-4 ring-1 ring-line">
        <legend className="sr-only">Redes y reseñas</legend>
        <div>
          <p className="font-semibold">Redes y reseñas</p>
          <p className="text-sm text-muted">Aparecen como botones cuando el cliente recibe su pedido.</p>
        </div>
        <Field label="Instagram">
          <div className="flex items-center rounded-xl border border-line bg-paper focus-within:border-ink/50 focus-within:bg-card focus-within:shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-ink)_8%,transparent)]">
            <span className="pl-3 text-muted">@</span>
            <input
              value={(form.instagram ?? '').replace(/^@/, '')}
              onChange={(e) => set('instagram', e.target.value.trim())}
              className="w-full min-w-0 bg-transparent py-2.5 pr-3 pl-0.5 text-[15px] outline-none"
              placeholder="laesquina"
              autoCapitalize="none"
            />
          </div>
        </Field>
        <Field
          label="Link para dejar reseña en Google"
          hint="En tu Perfil de Empresa de Google: “Pedir reseñas” → copiar el link (empieza con https://g.page/r/…)."
        >
          <input
            value={form.googleReviewUrl ?? ''}
            onChange={(e) => set('googleReviewUrl', e.target.value.trim())}
            className={inputClass}
            placeholder="https://g.page/r/…/review"
            inputMode="url"
          />
        </Field>
      </fieldset>


      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar cambios'}</Button>
        {saved && <span className="text-sm text-emerald-700">Guardado</span>}
      </div>
    </form>
    <PinSettings catalog={catalog} setCatalog={setCatalog} onError={onError} />
    <ResetForDelivery />
    </>
  )
}

/** PIN del panel y la caja: cuándo se vuelve a pedir, y cambiarlos. */
function PinSettings({ catalog, setCatalog, onError }: Props) {
  const lock: PinLock = catalog.shop.pinLock ?? DEFAULT_PIN_LOCK
  const demo = !!catalog.shop.setupPending
  const [adminPin, setAdminPin] = useState('')
  const [cajaPin, setCajaPin] = useState('')
  const [saved, setSaved] = useState<string | null>(null)
  // Horas para "todos los días a las…", cada 30 minutos.
  const times = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

  async function saveLock(next: PinLock) {
    setCatalog((c) => (c ? { ...c, shop: { ...c.shop, pinLock: next } } : c))
    try { await store.updateShop({ pinLock: next }) } catch (e) { onError(e) }
  }

  async function savePins(e: FormEvent) {
    e.preventDefault()
    setSaved(null)
    try {
      await store.setPins({ ...(adminPin ? { admin: adminPin } : {}), ...(cajaPin ? { caja: cajaPin } : {}) })
      setSaved(adminPin && cajaPin ? 'Listo, cambiaste los dos PIN.' : adminPin ? 'Listo, cambiaste el PIN del panel.' : 'Listo, cambiaste el PIN de la caja.')
      setAdminPin('')
      setCajaPin('')
    } catch (err) {
      onError(err)
    }
  }

  const modes: { value: PinLock['mode']; label: string }[] = [
    { value: 'open', label: 'Cada vez que abre el local' },
    { value: 'minutes', label: 'Cada cierto tiempo' },
    { value: 'daily', label: 'Todos los días a una hora' },
    { value: 'never', label: 'Nunca (solo la primera vez)' },
  ]
  const pickMode = (mode: PinLock['mode']) =>
    saveLock(mode === 'minutes' ? { mode, minutes: 60 } : mode === 'daily' ? { mode, time: '09:00' } : { mode })

  return (
    <section className="mt-12 max-w-lg space-y-5 rounded-2xl bg-card p-5 ring-1 ring-line">
      <div>
        <h2 className="font-semibold">PIN del panel y la caja</h2>
        <p className="mt-1 text-sm text-muted">Se piden para entrar. Elegí cuándo se vuelven a pedir en cada dispositivo.</p>
      </div>
      {demo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-paper px-4 py-3 text-sm ring-1 ring-line">
          <span>En modo prueba el PIN es <b>1234</b> y no se puede cambiar.</span>
          <button type="button" onClick={() => window.dispatchEvent(new Event(DEMO_EVENT))} className="rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-on-primary">
            Crear mi cuenta
          </button>
        </div>
      )}
      {/* Sin cuenta creada no se puede tocar nada de esto (el servidor tampoco lo deja). */}
      <fieldset disabled={demo} className="space-y-5 disabled:opacity-50">
      <Field label="Volver a pedir el PIN">
        <div className="flex flex-wrap items-center gap-2">
          <Select label="Volver a pedir el PIN" value={lock.mode} onChange={pickMode} options={modes} className="w-64" />
          {lock.mode === 'minutes' && (
            <Select
              label="Cada cuánto"
              value={lock.minutes}
              onChange={(minutes) => saveLock({ mode: 'minutes', minutes })}
              options={PIN_MINUTES.map((m) => ({ value: m, label: m < 60 ? `${m} minutos` : `${m / 60} ${m === 60 ? 'hora' : 'horas'}` }))}
              className="w-36"
            />
          )}
          {lock.mode === 'daily' && (
            <Select
              label="A qué hora"
              value={lock.time}
              onChange={(time) => saveLock({ mode: 'daily', time })}
              options={times.map((t) => ({ value: t, label: t }))}
              className="w-32"
              tall
            />
          )}
        </div>
      </Field>
      <form onSubmit={savePins} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="PIN nuevo del panel"><PinInput value={adminPin} onChange={setAdminPin} optional /></Field>
          <Field label="PIN nuevo de la caja"><PinInput value={cajaPin} onChange={setCajaPin} optional /></Field>
        </div>
        {saved && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{saved}</p>}
        <Button type="submit" variant="secondary" disabled={!(adminPin.length === 4 || cajaPin.length === 4) || (!!adminPin && adminPin.length < 4) || (!!cajaPin && cajaPin.length < 4)}>
          Cambiar PIN
        </Button>
      </form>
      </fieldset>
    </section>
  )
}

/**
 * Vaciar para entregar: borra pedidos, opiniones y todas las cuentas (también la tuya) y deja
 * la cuenta de prueba admin@laesquina.local / admin123 (PIN 1234).
 */
function ResetForDelivery() {
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [team, setTeam] = useState(false)
  const [menu, setMenu] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const r = await store.resetForDelivery({ password, confirm: confirm.trim(), team, menu })
      nav(`/login?vaciada=${encodeURIComponent(r.email)}`, { replace: true })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <section className="mt-12 max-w-lg rounded-2xl p-5 ring-1 ring-red-300">
      <h2 className="font-semibold text-red-800">Vaciar para entregar</h2>
      <p className="mt-1 text-sm text-muted">
        Borra los pedidos, las opiniones y <strong>todas las cuentas, también la tuya</strong>. Queda la cuenta de prueba
        <strong> admin@laesquina.local / admin123</strong> (PIN 1234): el local queda cerrado hasta que el dueño cree su cuenta y sus PIN.
      </p>
      {!open ? (
        <Button variant="destructive" className="mt-4" onClick={() => setOpen(true)}>Vaciar…</Button>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-4">
          <div className="space-y-2">
            <Checkbox checked={team} onChange={(v) => setTeam(v)}>También el equipo (quedan dos cocineros de ejemplo)</Checkbox>
            <Checkbox checked={menu} onChange={(v) => setMenu(v)}>También el menú, el logo y los datos del local (vuelve el menú de ejemplo)</Checkbox>
          </div>
          <Field label="Tu contraseña">
            <PasswordInput required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Escribí VACIAR para confirmar">
            <input required value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} autoComplete="off" />
          </Field>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" variant="destructive" disabled={busy || confirm.trim() !== 'VACIAR' || !password}>
              {busy ? 'Vaciando…' : 'Vaciar y cerrar sesión'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => { setOpen(false); setPassword(''); setConfirm(''); setError(null) }}>Cancelar</Button>
          </div>
        </form>
      )}
    </section>
  )
}
