import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { PublicOrder } from '../lib/types'
import { reloadCustomer, useCustomer } from '../lib/cuenta'
import { store } from '../lib/store'
import { STAMPS_FOR_REWARD } from '../lib/loyalty'
import Sellos from './Sellos'

/**
 * En "¡Buen provecho!": la invitación a crear la cuenta (el pedido ya suma sus sellos)
 * o, si ya tiene cuenta, cómo va su tarjeta.
 */
export default function CuentaCard({ order, onLinked }: { order: PublicOrder; onLinked: () => void }) {
  const me = useCustomer()
  const [linking, setLinking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const stamps = order.stamps ?? 0

  if (me === undefined) return null

  // Ya tiene cuenta.
  if (me) {
    if (!order.linked)
      return (
        <div className="rounded-2xl bg-card p-4 ring-1 ring-line">
          <p className="font-semibold">Sumá este pedido a tu tarjeta</p>
          <p className="mt-0.5 text-sm text-muted">Son {stamps} {stamps === 1 ? 'sello' : 'sellos'} para tu clásico gratis.</p>
          {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
          <button
            disabled={linking}
            onClick={async () => {
              setLinking(true)
              try {
                await store.linkOrder(order.id)
                await reloadCustomer()
                onLinked()
              } catch (e) {
                setError((e as Error).message)
              } finally {
                setLinking(false)
              }
            }}
            className="mt-3 w-full rounded-2xl bg-[var(--accent)] py-3.5 font-bold text-[var(--on-accent)] disabled:opacity-50"
          >
            {linking ? 'Sumando…' : 'Sumar mis sellos'}
          </button>
        </div>
      )
    return (
      <Link to="/cuenta" className="block rounded-2xl bg-card p-4 ring-1 ring-line">
        <span className="flex items-baseline justify-between gap-3">
          <span className="font-display text-xs font-bold tracking-[0.2em] text-[var(--accent)] uppercase">Tu tarjeta</span>
          <span className="text-sm font-semibold text-muted underline underline-offset-4">Mi cuenta</span>
        </span>
        <span className="mt-1 mb-3 block font-semibold">{stamps > 0 ? `Sumaste ${stamps} ${stamps === 1 ? 'sello' : 'sellos'} con este pedido` : 'Tus sellos'}</span>
        <Sellos stamps={me.stamps} rewards={me.rewards} added={stamps} />
      </Link>
    )
  }

  // Sin cuenta: la invitación.
  return (
    <div className="overflow-hidden rounded-2xl bg-ink text-paper">
      <div className="p-4">
        <p className="font-display text-xs font-bold tracking-[0.2em] text-[var(--accent)] uppercase">Creá tu cuenta</p>
        <p className="mt-1 text-lg font-bold leading-snug">
          Este pedido ya te suma {stamps} {stamps === 1 ? 'sello' : 'sellos'}. Con {STAMPS_FOR_REWARD}, el próximo clásico es gratis.
        </p>
        <ul className="mt-2 space-y-1 text-sm text-paper/75">
          <li>· Promos solo para clientes con cuenta</li>
          <li>· La próxima vez que escanees, ya estás adentro</li>
          <li>· Pedí desde donde estés y retiralo en el local</li>
        </ul>
        <Link
          to={`/entrar?pedido=${order.id}&sellos=${stamps}&volver=${encodeURIComponent(`/pedido/${order.id}`)}`}
          className="mt-4 block w-full rounded-2xl bg-[var(--accent)] py-3.5 text-center font-bold text-[var(--on-accent)] active:scale-[.99]"
        >
          Crear mi cuenta
        </Link>
      </div>
    </div>
  )
}
