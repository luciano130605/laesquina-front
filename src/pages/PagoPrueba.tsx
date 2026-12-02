import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { store } from '../lib/store'
import type { PublicOrder } from '../lib/types'
import { formatPrice } from '../lib/format'
import { useTitle } from '../lib/hooks'

/**
 * Checkout DE PRUEBA, solo para probar en localhost sin credenciales de Mercado Pago.
 * En producción (o con MP_ACCESS_TOKEN) el cliente va al checkout real de Mercado Pago
 * y esta página no se usa (el servidor rechaza la simulación).
 */
export default function PagoPrueba() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [order, setOrder] = useState<PublicOrder | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useTitle('Pago de prueba')

  useEffect(() => { store.getOrder(id).then(setOrder).catch(() => setOrder(null)) }, [id])

  async function finish(result: 'approved' | 'rejected') {
    setBusy(true)
    setError(null)
    try {
      await store.simulateMp(id, result)
      nav(`/pedido/${id}${result === 'rejected' ? '?mp=1&status=rejected' : ''}`, { replace: true })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-[repeating-linear-gradient(45deg,#f3eee6_0_18px,#ece5da_18px_36px)] p-5">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl ring-1 ring-black/5">
        <p className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-900">Modo prueba · no se cobra nada</p>
        <h1 className="mt-4 font-display text-2xl font-bold">Simulador de pago</h1>
        <p className="mt-1 text-sm text-muted">
          Esto reemplaza al checkout de Mercado Pago mientras no cargues las credenciales en el servidor.
        </p>
        {order && (
          <div className="mt-5 rounded-2xl bg-paper p-4 ring-1 ring-line">
            <p className="text-sm text-muted">{order.shop.name} · Pedido #{order.number}</p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">{formatPrice(order.total)}</p>
          </div>
        )}
        {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        <div className="mt-5 grid gap-2">
          <button disabled={busy} onClick={() => finish('approved')} className="rounded-2xl bg-emerald-600 py-3.5 font-bold text-white disabled:opacity-50">
            Aprobar el pago
          </button>
          <button disabled={busy} onClick={() => finish('rejected')} className="rounded-2xl py-3 font-semibold text-muted ring-1 ring-line disabled:opacity-50">
            Rechazar
          </button>
        </div>
      </div>
    </div>
  )
}
