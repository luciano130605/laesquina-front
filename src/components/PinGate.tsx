import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { store } from '../lib/store'
import { pinExpired } from '../lib/pin'
import type { PinArea, Shop } from '../lib/types'
import Brand from './Brand'

const TITLES: Record<PinArea, string> = { admin: 'PIN del panel', caja: 'PIN de la caja' }
const unlockKey = (area: PinArea) => `laesquina:pin:${area}`
const unlockedAt = (area: PinArea) => Number(localStorage.getItem(unlockKey(area))) || null

/**
 * Pide el PIN antes de mostrar el panel o la caja. Se vuelve a pedir según lo que se eligió en
 * Panel → Local (nunca, cada X tiempo, a una hora, o cada vez que abre el local).
 */
export default function PinGate({ area, children }: { area: PinArea; children: ReactNode }) {
  const [state, setState] = useState<'checking' | 'locked' | 'open'>('checking')
  const [shop, setShop] = useState<Shop | null>(null)

  const check = useCallback(async () => {
    const [session, catalog] = await Promise.all([store.getSession(), store.getPublicCatalog()])
    // Sin sesión, la pantalla misma manda al login.
    if (!session) return setState('open')
    setShop(catalog.shop)
    setState(pinExpired(catalog.shop, unlockedAt(area)) ? 'locked' : 'open')
  }, [area])

  useEffect(() => { check().catch(() => setState('open')) }, [check])
  // Si se vence mientras está abierto (ej. "cada 30 minutos"), se vuelve a bloquear.
  useEffect(() => {
    const t = setInterval(() => { if (state === 'open') check().catch(() => {}) }, 60_000)
    return () => clearInterval(t)
  }, [state, check])

  if (state === 'checking') return <div className="grid min-h-dvh place-items-center text-muted">Cargando…</div>
  if (state === 'locked' && shop) {
    return (
      <PinPad
        area={area}
        shopName={shop.name}
        demo={!!shop.setupPending}
        onOk={() => { localStorage.setItem(unlockKey(area), String(Date.now())); setState('open') }}
      />
    )
  }
  return <>{children}</>
}

function PinPad({ area, shopName, demo, onOk }: { area: PinArea; shopName: string; demo: boolean; onOk: () => void }) {
  const nav = useNavigate()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = useCallback(async (value: string) => {
    setBusy(true)
    try {
      await store.checkPin(area, value)
      onOk()
    } catch (e) {
      setError((e as Error).message)
      setPin('')
    } finally {
      setBusy(false)
    }
  }, [area, onOk])

  const press = useCallback((d: string) => {
    if (busy) return
    setError(null)
    setPin((p) => {
      const next = (p + d).slice(0, 4)
      if (next.length === 4) void submit(next)
      return next
    })
  }, [busy, submit])
  const erase = () => setPin((p) => p.slice(0, -1))

  // También con el teclado.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') erase()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press])

  async function exit() {
    await store.signOut().catch(() => {})
    nav('/login', { replace: true })
  }

  return (
    <div className="deli-bg grid min-h-dvh place-items-center px-6 py-10">
      <div className="w-full max-w-xs rounded-3xl bg-paper p-7 text-center text-ink shadow-2xl">
        <Brand name={shopName} className="text-2xl" />
        <h1 className="titulo mt-4 text-lg">{TITLES[area]}</h1>
        {demo && <p className="mt-1 text-sm text-muted">Modo prueba: el PIN es 1234.</p>}
        <div className="mt-5 flex justify-center gap-3" aria-label={`${pin.length} de 4 números`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`size-4 rounded-full ring-2 ring-ink/70 ${i < pin.length ? 'bg-ink' : ''}`} />
          ))}
        </div>
        <p role="alert" className="mt-3 h-5 text-sm font-semibold text-red-700">{error}</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <Key key={d} onClick={() => press(d)}>{d}</Key>
          ))}
          <span />
          <Key onClick={() => press('0')}>0</Key>
          <Key onClick={erase} label="Borrar">⌫</Key>
        </div>
        <button onClick={exit} className="mt-5 text-sm font-semibold text-muted underline underline-offset-4">Salir</button>
      </div>
    </div>
  )
}

function Key({ onClick, label, children }: { onClick: () => void; label?: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="h-14 rounded-2xl bg-card text-xl font-bold ring-1 ring-line active:bg-ink/10">
      {children}
    </button>
  )
}
