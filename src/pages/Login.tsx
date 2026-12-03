import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { store } from '../lib/store'
import { useTitle } from '../lib/hooks'
import { Button, Field, PasswordInput, inputClass } from '../components/ui'
import Brand from '../components/Brand'

/**
 * Ingreso al panel, la caja y la cocina. Con la cuenta de prueba se entra a ver todo;
 * la cuenta real se crea desde adentro ("Crear mi cuenta") y vuelve acá con el correo puesto.
 */
export default function Login() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('volver') ?? '/admin'
  const goTo = next.startsWith('/') && !next.startsWith('//') ? next : '/admin'
  /** Después de vaciar la base: el correo de la cuenta de prueba. */
  const emptiedEmail = params.get('vaciada')
  /** Después de crear la cuenta: el correo nuevo. */
  const newEmail = params.get('nueva')
  const prefill = [newEmail, emptiedEmail].find((e) => e?.includes('@')) ?? ''
  const [email, setEmail] = useState(prefill)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [shopName, setShopName] = useState('')
  useEffect(() => { store.getPublicCatalog().then((c) => setShopName(c.shop.name)).catch(() => {}) }, [])
  useTitle(shopName ? `Ingresar · ${shopName}` : 'Ingresar')

  useEffect(() => {
    store.getSession().then((s) => s && nav(goTo, { replace: true })).catch(() => {})
  }, [nav, goTo])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await store.signIn(email, password)
      nav(goTo, { replace: true })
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
        <p className="mt-2 text-muted">Panel, caja y cocina.</p>
        {newEmail ? (
          <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            ¡Listo, ya tenés tu cuenta! Entrá con tu correo y tu contraseña nueva.
          </p>
        ) : emptiedEmail ? (
          <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Base vaciada. Entrá con la cuenta de prueba (escribí la contraseña a mano: el navegador puede autocompletar la tuya vieja).
          </p>
        ) : null}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Email">
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Contraseña">
            <PasswordInput
              required
              autoFocus={!!prefill}
              autoComplete={emptiedEmail ? 'off' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          <Button type="submit" disabled={loading} className="w-full">{loading ? 'Entrando…' : 'Entrar'}</Button>
        </form>
      </div>
    </div>
  )
}
