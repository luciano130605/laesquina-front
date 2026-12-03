import { accentVars } from '../lib/theme'
import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { store } from '../lib/store'
import { DEFAULT_SCHEDULING, LEAD_OPTIONS, type Catalog, type Shop } from '../lib/types'
import Select from './Select'
import { Button, Checkbox, Field, PasswordInput, ShopLogo, inputClass } from './ui'
import { useNavigate } from 'react-router-dom'
import { prepareLogo } from '../lib/image'
import { cleanGoogleReview, cleanInstagram } from '../lib/social'
import ScheduleEditor from './ScheduleEditor'
import { scheduleOf } from '../lib/hours'

const ACCENTS = ['#e8b04b', '#d9480f', '#c92a2a', '#2b8a3e', '#1864ab', '#1d1a17']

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
      // Lo que se maneja desde otros lados (abrir/cerrar, precio base, logo, tele, equipo) no se pisa.
      const { name, address, accent, minutesPerSandwich, schedule, closedMessage, instagram, googleReviewUrl, scheduling } = form
      const patch = { name, address, accent, minutesPerSandwich, schedule, closedMessage, instagram, googleReviewUrl, scheduling }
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
      <LogoField catalog={catalog} setCatalog={setCatalog} onError={onError} accent={form.accent} />
      <Field label="Nombre del local">
        <input required value={form.name} onChange={(e) => set('name', e.target.value)} className={inputClass} />
      </Field>
      <Field label="Dirección" hint="Aparece en el menú y en el comprobante.">
        <input value={form.address} onChange={(e) => set('address', e.target.value)} className={inputClass} placeholder="Av. Belgrano 1500" />
      </Field>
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
        <ScheduleEditor value={form.schedule!} onChange={(v) => set('schedule', v)} />
      <Field label="Anticipación para pedidos con horario" hint="El cliente no puede elegir un horario más cercano que esto.">
        <Select
          label="Anticipación para pedidos con horario"
          value={form.scheduling?.leadMinutes === 60 ? 60 : 30}
          onChange={(leadMinutes) => set('scheduling', { ...DEFAULT_SCHEDULING, ...(form.scheduling ?? {}), leadMinutes })}
          options={LEAD_OPTIONS.map((n) => ({ value: n, label: n === 60 ? '1 hora' : `${n} minutos` }))}
          className="w-48"
        />
      </Field>
      <Field
        label="Mensaje cuando está cerrado"
        hint={form.schedule?.auto ? 'Opcional. Con el horario automático, el cliente ya ve a qué hora abren.' : undefined}
      >
        <input value={form.closedMessage} onChange={(e) => set('closedMessage', e.target.value)} className={inputClass} placeholder="Abrimos todos los días de 9 a 21 h." />
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Color</legend>
        <div className="flex flex-wrap items-center gap-2">
          {ACCENTS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              aria-pressed={form.accent === c}
              onClick={() => set('accent', c)}
              style={{ background: c }}
              className="size-9 rounded-full ring-offset-2 ring-offset-paper aria-pressed:ring-2 aria-pressed:ring-ink"
            />
          ))}
          <label className="relative size-9 cursor-pointer overflow-hidden rounded-full ring-1 ring-line" title="Otro color">
            <span className="grid size-full place-items-center bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)] text-xs font-bold text-white">+</span>
            <input type="color" value={form.accent} onChange={(e) => set('accent', e.target.value)} className="absolute inset-0 opacity-0" />
          </label>
        </div>
      </fieldset>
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
    <ResetForDelivery />
    </>
  )
}

/** Subir, cambiar o quitar el logo. Se guarda al toque (no espera "Guardar cambios"). */
function LogoField({ catalog, setCatalog, onError, accent }: Props & { accent: string }) {
  const { shop } = catalog
  const [busy, setBusy] = useState(false)

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const dataUrl = await prepareLogo(file)
      const logoUrl = await store.uploadLogo(dataUrl)
      setCatalog((c) => (c ? { ...c, shop: { ...c.shop, logoUrl } } : c))
    } catch (e) {
      onError(e)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await store.removeLogo()
      setCatalog((c) => (c ? { ...c, shop: { ...c.shop, logoUrl: null } } : c))
    } catch (e) {
      onError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <p className="mb-1.5 text-sm font-medium">Logo</p>
      <div className="flex items-center gap-4" style={accentVars(accent)}>
        <div className="grid size-20 shrink-0 place-items-center rounded-2xl bg-card ring-1 ring-line">
          <ShopLogo url={shop.logoUrl} name={shop.name} className="size-16" initialClass="text-3xl rounded-xl" />
        </div>
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-2">
            <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-paper ${busy ? 'pointer-events-none opacity-50' : ''}`}>
              {busy ? 'Subiendo…' : shop.logoUrl ? 'Cambiar logo' : 'Subir logo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="sr-only"
                disabled={busy}
                onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }}
              />
            </label>
            {shop.logoUrl && (
              <Button variant="ghost" onClick={remove} disabled={busy}>Quitar</Button>
            )}
          </div>
          <p className="text-xs text-muted">Aparece en el menú, el comprobante, el cartel impreso y el llamador. Mejor si es cuadrado o con fondo transparente.</p>
        </div>
      </div>
    </div>
  )
}

/**
 * Vaciar para entregar: borra pedidos, opiniones y todas las cuentas (también la tuya) y deja
 * la cuenta de prueba laesquina@admin.com / admin123 para que el dueño elija sus datos.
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
      await store.resetForDelivery({ password, confirm: confirm.trim(), team, menu })
      nav('/login?vaciada=1', { replace: true })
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
        <strong> laesquina@admin.com / admin123</strong>: al entrar, el dueño elige su correo y su contraseña.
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
