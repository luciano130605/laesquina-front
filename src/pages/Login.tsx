import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { store } from '../lib/store'
import { useTitle } from '../lib/hooks'
import { Button, Field, PasswordInput, inputClass } from '../components/ui'
import Brand from '../components/Brand'

const MIN_PASSWORD = 10

/**
 * Ingreso al panel, la caja y la cocina. Las cuentas se crean desde el servidor (no hay registro).
 * Si la cuenta es temporal, después de entrar pide elegir un correo y una contraseña propios;
 * al guardarlos se cierra la sesión y vuelve acá, con el correo nuevo ya puesto.
 */
export default function Login() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('volver') ?? '/admin'
  const goTo = next.startsWith('/') && !next.startsWith('//') ? next : '/admin'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [shopName, setShopName] = useState('')
  /** Cuenta temporal: hay que cambiar los datos. `known` = la contraseña actual ya la tipeó. */
  const [change, setChange] = useState<{ known: boolean } | null>(null)
  const [done, setDone] = useState(false)
  const emptied = params.get('vaciada') === '1'
  useEffect(() => { store.getPublicCatalog().then((c) => setShopName(c.shop.name)).catch(() => {}) }, [])
  useTitle(shopName ? `Ingresar · ${shopName}` : 'Ingresar')

  useEffect(() => {
    store.getSession().then((s) => {
      if (!s) return
      if (s.mustChange) setChange({ known: false })
      else nav(goTo, { replace: true })
    }).catch(() => {})
  }, [nav, goTo])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const s = await store.signIn(email, password)
      if (s.mustChange) setChange({ known: true })
      else nav(goTo, { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="deli-bg grid min-h-dvh place-items-center px-6 py-10">
      <div className="w-full max-w-sm rounded-3xl bg-paper p-7 text-ink shadow-2xl">
        {shopName && <Brand name={shopName} className="text-3xl" />}
        {change ? (
          <ChangeCredentials
            currentPassword={change.known ? password : null}
            onDone={(newEmail) => {
              setChange(null)
              setEmail(newEmail)
              setPassword('')
              setError(null)
              setDone(true)
            }}
          />
        ) : (
          <>
            <p className="mt-2 text-muted">Panel, caja y cocina.</p>
            {emptied && !done && (
              <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                Base vaciada. El primer ingreso se hace con la cuenta de prueba.
              </p>
            )}
            {done && (
              <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                ¡Listo! Guardamos tus datos. Entrá con tu correo y tu contraseña nueva.
              </p>
            )}
            <form onSubmit={submit} className="mt-6 space-y-4">
              <Field label="Email">
                <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
              </Field>
              <Field label="Contraseña">
                <PasswordInput required autoFocus={done} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
              <Button type="submit" disabled={loading} className="w-full">{loading ? 'Entrando…' : 'Entrar'}</Button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}

/** Primer ingreso con la cuenta temporal: correo y contraseña nuevos, obligatorio. */
function ChangeCredentials({ currentPassword, onDone }: { currentPassword: string | null; onDone: (email: string) => void }) {
  const [current, setCurrent] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < MIN_PASSWORD) return setError(`La contraseña tiene que tener al menos ${MIN_PASSWORD} caracteres`)
    if (password !== repeat) return setError('Las contraseñas no coinciden')
    setLoading(true)
    try {
      const r = await store.changeCredentials({ currentPassword: currentPassword ?? current, email, password })
      onDone(r.email)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  async function exit() {
    await store.signOut().catch(() => {})
    location.reload()
  }

  return (
    <>
      <h1 className="titulo mt-4 text-xl">Elegí tus datos</h1>
      <p className="mt-1 text-sm text-muted">Es la primera vez que entrás con esta cuenta de prueba. Poné tu correo y una contraseña nueva; después vas a entrar con esos datos.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        {currentPassword == null && (
          <Field label="Contraseña actual">
            <PasswordInput required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
        )}
        <Field label="Correo nuevo">
          <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Contraseña nueva" hint={`Mínimo ${MIN_PASSWORD} caracteres.`}>
          <PasswordInput required autoComplete="new-password" minLength={MIN_PASSWORD} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Repetí la contraseña">
          <PasswordInput required autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        </Field>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        <Button type="submit" disabled={loading} className="w-full">{loading ? 'Guardando…' : 'Guardar'}</Button>
        <button type="button" onClick={exit} className="w-full text-center text-sm text-muted underline-offset-4 hover:underline">Salir</button>
      </form>
    </>
  )
}
