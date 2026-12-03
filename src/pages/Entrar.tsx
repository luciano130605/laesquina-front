import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { accentVars } from '../lib/theme'
import { useShop } from '../lib/useShop'
import { useTitle } from '../lib/hooks'
import { NAME_KEY } from '../lib/keys'
import { store } from '../lib/store'
import { setCustomer } from '../lib/cuenta'
import { STAMPS_FOR_REWARD, type CustomerMe } from '../lib/loyalty'
import Brand from '../components/Brand'
import Sellos from '../components/Sellos'
import { Checkbox } from '../components/ui'

const TEST_CODE = '1234'
const RESEND_SECONDS = 30

/**
 * Entrar o crear la cuenta, en su propia pantalla: mail → código (sin contraseña) → listo.
 * ?pedido=ID&sellos=N: viene de "¡Buen provecho!": ese pedido pasa a la cuenta.
 * ?volver=/ruta: a dónde vuelve al terminar.
 */
export default function Entrar() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const shop = useShop()
  const orderId = params.get('pedido') ?? undefined
  const added = Math.max(0, Number(params.get('sellos')) || 0)
  const back = params.get('volver')
  const to = back && back.startsWith('/') && !back.startsWith('//') ? back : '/cuenta'
  const savedName = (() => { try { return localStorage.getItem(NAME_KEY) ?? undefined } catch { return undefined } })()

  const [step, setStep] = useState<'email' | 'code' | 'done'>('email')
  const [email, setEmail] = useState('')
  const [promos, setPromos] = useState(true)
  const [code, setCode] = useState('')
  const [test, setTest] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wait, setWait] = useState(0)
  const [me, setMe] = useState<CustomerMe | null>(null)
  const [created, setCreated] = useState(false)
  const codeRef = useRef<HTMLInputElement>(null)
  useTitle(shop ? `${orderId ? 'Creá tu cuenta' : 'Entrar'} · ${shop.name}` : null)

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  async function send(e?: FormEvent) {
    e?.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const r = await store.requestCode(email.trim())
      setTest(!!r.test)
      setCode('')
      setStep('code')
      setWait(RESEND_SECONDS)
      setTimeout(() => codeRef.current?.focus(), 50)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function verify(value = code) {
    setError(null)
    setBusy(true)
    try {
      const r = await store.verifyCode({ email: email.trim(), code: value, promos, ...(savedName ? { name: savedName } : {}), ...(orderId ? { orderId } : {}) })
      setCustomer(r.me)
      setMe(r.me)
      setCreated(r.created)
      setStep('done')
    } catch (err) {
      setError((err as Error).message)
      setCode('')
      codeRef.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  function onCode(v: string) {
    const digits = v.replace(/\D/g, '').slice(0, 6)
    setCode(digits)
    setError(null)
    if (digits.length === 6 || (test && digits === TEST_CODE)) void verify(digits)
  }

  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim())
  const accent = shop ? accentVars(shop.accent) : undefined

  return (
    <div style={accent} className="flex min-h-dvh flex-col bg-paper">
      {/* Arriba: la marca y qué gana */}
      <header className="deli-bg rounded-b-[2rem] px-6 pt-5 pb-8 text-cream">
        <div className="mx-auto max-w-md">
          <div className="flex items-center justify-between">
            <button
              hidden={step === 'done'}
              onClick={() => (step === 'code' ? setStep('email') : history.length > 1 ? nav(-1) : nav('/'))}
              className="-ml-2 rounded-lg px-2 py-1 text-sm font-semibold text-cream/70"
            >
              ‹ {step === 'code' ? 'Cambiar mail' : 'Volver'}
            </button>
            {step !== 'done' && (
              <span className="text-xs font-semibold tracking-widest text-cream/50 uppercase">Paso {step === 'email' ? 1 : 2} de 2</span>
            )}
          </div>
          <div className="mt-5">{shop && <Brand name={shop.name} logoUrl={shop.logoUrl} light sub className="text-[2rem]" />}</div>

          {step === 'email' && (
            <>
              <h1 className="mt-7 titulo text-[2rem] leading-[1.05]">{orderId ? 'Creá tu cuenta' : 'Entrá a tu cuenta'}</h1>
              <p className="mt-2 text-cream/75">
                {orderId && added
                  ? `Este pedido ya te suma ${added} ${added === 1 ? 'sello' : 'sellos'}. Con ${STAMPS_FOR_REWARD}, el próximo clásico es gratis.`
                  : `Sumá un sello por sánguche: con ${STAMPS_FOR_REWARD}, el próximo clásico es gratis.`}
              </p>
              {orderId && added > 0 && (
                <div className="mt-5 rounded-2xl bg-card p-4 ring-1 ring-line">
                  <Sellos stamps={added} rewards={Math.floor(added / STAMPS_FOR_REWARD)} added={added} compact />
                </div>
              )}
            </>
          )}
          {step === 'code' && (
            <>
              <h1 className="mt-7 titulo text-[2rem] leading-[1.05]">Revisá tu mail</h1>
              <p className="mt-2 text-cream/75">Te mandamos un código de 6 números a <strong className="break-all text-cream">{email}</strong>.</p>
            </>
          )}
          {step === 'done' && me && (
            <>
              <h1 className="mt-7 titulo text-[2rem] leading-[1.05]">{created ? `¡Listo, ${me.name.split(' ')[0]}!` : `¡Hola de nuevo, ${me.name.split(' ')[0]}!`}</h1>
              <p className="mt-2 text-cream/75">{created ? 'Tu cuenta ya está creada.' : 'Ya entraste.'} La próxima vez que escanees el QR, vas a estar adentro.</p>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-6 pt-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {step === 'email' && (
          <form onSubmit={send} className="grid gap-4">
            <label className="block">
              <span className="text-sm font-semibold">Tu mail</span>
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                autoFocus
                required
                value={email}
                onChange={(e) => setEmail(e.target.value.slice(0, 120))}
                placeholder="nombre@mail.com"
                className="mt-1.5 w-full rounded-2xl border-2 border-line bg-card px-4 py-4 text-lg font-semibold outline-none focus:border-[var(--accent)]"
              />
            </label>
            <Checkbox checked={promos} onChange={setPromos} className="text-sm">Quiero recibir promos por mail</Checkbox>
            {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{error}</p>}
            <button
              type="submit"
              disabled={busy || !validEmail}
              className="rounded-2xl bg-[var(--accent)] py-4 text-lg font-bold text-[var(--on-accent)] transition active:scale-[.99] disabled:opacity-40"
            >
              {busy ? 'Mandando…' : 'Mandame el código'}
            </button>
            <ul className="mt-2 grid gap-2.5 text-sm">
              {[
                ['Sin contraseña', 'Te llega un código al mail y listo.'],
                ['Promos solo para vos', 'Descuentos que no ve el resto.'],
                ['Pedí desde donde estés', 'Lo pagás con Mercado Pago y lo retirás en el local.'],
              ].map(([t, d]) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden />
                  <span><strong>{t}.</strong> <span className="text-muted">{d}</span></span>
                </li>
              ))}
            </ul>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6 || (test && code === TEST_CODE)) void verify() }} className="grid gap-4">
            {/* Seis casilleros: por debajo es un solo campo (anda el autocompletar del código y pegar). */}
            <label className="relative block" aria-label="Código">
              <input
                ref={codeRef}
                value={code}
                onChange={(e) => onCode(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className="peer absolute inset-0 z-10 h-full w-full opacity-0"
                aria-label="Código de 6 números"
              />
              <span className="grid grid-cols-6 gap-2" aria-hidden>
                {Array.from({ length: 6 }, (_, i) => {
                  const ch = code[i]
                  const active = i === Math.min(code.length, 5)
                  return (
                    <span
                      key={i}
                      className={`grid aspect-[4/5] place-items-center rounded-2xl border-2 bg-card font-display text-3xl font-extrabold tabular-nums transition ${
                        error ? 'border-red-400' : ch ? 'border-[var(--accent)]' : active ? 'border-ink/40 peer-focus:border-[var(--accent)]' : 'border-line'
                      }`}
                    >
                      {ch ?? ''}
                    </span>
                  )
                })}
              </span>
            </label>

            {test && (
              <button
                type="button"
                onClick={() => onCode(TEST_CODE)}
                className="rounded-2xl bg-amber-50 px-4 py-3 text-left text-sm text-amber-900 ring-1 ring-amber-200"
              >
                <strong>Modo prueba:</strong> en tu compu no se mandan mails. Entrá con el código <strong className="tabular-nums">1234</strong> (tocá acá).
              </button>
            )}
            {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{error}</p>}

            <button
              type="submit"
              disabled={busy || !(code.length === 6 || (test && code === TEST_CODE))}
              className="rounded-2xl bg-[var(--accent)] py-4 text-lg font-bold text-[var(--on-accent)] transition active:scale-[.99] disabled:opacity-40"
            >
              {busy ? 'Entrando…' : 'Entrar'}
            </button>
            <p className="text-center text-sm text-muted">
              {wait > 0 ? (
                <>¿No te llegó? Revisá spam. Podés pedir otro en <span className="tabular-nums">{wait}</span> s.</>
              ) : (
                <button type="button" onClick={() => send()} disabled={busy} className="font-semibold text-ink underline underline-offset-4">No me llegó, mandame otro</button>
              )}
            </p>
          </form>
        )}

        {step === 'done' && me && (
          <div className="grid gap-4">
            <section className="rounded-2xl bg-card p-4 ring-1 ring-line">
              <p className="font-display text-xs font-bold tracking-[0.2em] text-[var(--accent)] uppercase">Tu tarjeta</p>
              <div className="mt-3"><Sellos stamps={me.stamps} rewards={me.rewards} added={orderId ? added : 0} /></div>
            </section>
            <button onClick={() => nav(to, { replace: true })} className="rounded-2xl bg-[var(--accent)] py-4 text-lg font-bold text-[var(--on-accent)] active:scale-[.99]">
              {to === '/cuenta' ? 'Ver mi cuenta' : to.startsWith('/pedido/') ? 'Volver a mi pedido' : 'Seguir'}
            </button>
            {to !== '/cuenta' && <Link to="/cuenta" replace className="text-center text-sm font-semibold text-muted underline underline-offset-4">Ver mi cuenta</Link>}
          </div>
        )}
      </main>
    </div>
  )
}
