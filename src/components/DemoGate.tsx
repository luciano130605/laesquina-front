import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { DEMO_EVENT, store } from '../lib/store'
import { Button, Field, PasswordInput, inputClass } from './ui'

const MIN_PASSWORD = 10
const STAFF = ['/admin', '/caja', '/cocina']

/**
 * Modo prueba (cuenta admin@laesquina.local): en el panel, la caja y la cocina muestra un
 * aviso arriba, y cuando se intenta cambiar algo abre "Creá tu cuenta". Al crearla se
 * cierra la sesión y se vuelve al login con el correo nuevo.
 */
export default function DemoGate() {
  const { pathname } = useLocation()
  const staff = STAFF.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  const [demo, setDemo] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!staff) return setDemo(false)
    let alive = true
    store.getSession().then((s) => alive && setDemo(!!s?.demo)).catch(() => {})
    return () => { alive = false }
  }, [staff, pathname])

  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(DEMO_EVENT, show)
    return () => window.removeEventListener(DEMO_EVENT, show)
  }, [])

  return (
    <>
      {staff && demo && (
        <div className="sticky top-0 z-[60] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-primary px-4 py-2 text-center text-sm text-on-primary">
          <span><b>Modo prueba:</b> podés ver todo. El local está cerrado y no hay QR hasta que crees tu cuenta.</span>
          <button onClick={() => setOpen(true)} className="rounded-full bg-[#e8b04b] px-3 py-1 text-xs font-bold text-[#1d1a17]">Crear mi cuenta</button>
        </div>
      )}
      {open && <CreateAccount onClose={() => setOpen(false)} />}
    </>
  )
}

function CreateAccount({ onClose }: { onClose: () => void }) {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [adminPin, setAdminPin] = useState('')
  const [cajaPin, setCajaPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < MIN_PASSWORD) return setError(`La contraseña tiene que tener al menos ${MIN_PASSWORD} caracteres`)
    if (password !== repeat) return setError('Las contraseñas no coinciden')
    if (!/^\d{4}$/.test(adminPin) || !/^\d{4}$/.test(cajaPin)) return setError('Los PIN tienen que ser de 4 números')
    setLoading(true)
    try {
      const r = await store.createAccount({ email, password, adminPin, cajaPin })
      onClose()
      nav(`/login?nueva=${encodeURIComponent(r.email)}`, { replace: true })
    } catch (err) {
      setError((err as Error).message)
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[90] grid place-items-end bg-black/60 p-4 sm:place-items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="crear-cuenta" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-3xl bg-paper p-6 text-ink shadow-2xl">
        <h2 id="crear-cuenta" className="titulo text-xl">Creá tu cuenta</h2>
        <p className="mt-1 text-sm text-muted">
          Estás en modo prueba. Para hacer cambios, abrir el local y tener el QR, poné tu correo, una contraseña y los PIN.
          Después entrás con esos datos.
        </p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <Field label="Tu correo">
            <input type="email" required autoFocus autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Contraseña" hint={`Mínimo ${MIN_PASSWORD} caracteres.`}>
            <PasswordInput required autoComplete="new-password" minLength={MIN_PASSWORD} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Repetí la contraseña">
            <PasswordInput required autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="PIN del panel">
              <PinInput value={adminPin} onChange={setAdminPin} />
            </Field>
            <Field label="PIN de la caja">
              <PinInput value={cajaPin} onChange={setCajaPin} />
            </Field>
          </div>
          <p className="-mt-2 text-xs text-muted">4 números. Se piden para entrar al panel y a la caja.</p>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={loading} className="flex-1">{loading ? 'Creando…' : 'Crear cuenta'}</Button>
            <Button type="button" variant="ghost" onClick={onClose}>Ahora no</Button>
          </div>
        </form>
      </div>
    </div>
  )
}

/** 4 números, con teclado numérico en el celu. */
export function PinInput({ value, onChange, id, optional = false }: { value: string; onChange: (v: string) => void; id?: string; optional?: boolean }) {
  return (
    <input
      id={id}
      required={!optional}
      inputMode="numeric"
      autoComplete="off"
      pattern="\d{4}"
      maxLength={4}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
      className={`${inputClass} text-center font-bold tracking-[0.5em] tabular-nums`}
      placeholder="••••"
    />
  )
}
