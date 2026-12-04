import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { store } from '../lib/store'
import type { GroupOrder, PublicOrder } from '../lib/types'
import { groupMe } from '../lib/keys'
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

/** Lo mismo para un pedido de grupo: paga su parte (o, en "Pago yo todo", el total). */
export function PagoPruebaGrupo() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [group, setGroup] = useState<GroupOrder | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const me = groupMe(id)
  useTitle('Pago de prueba')

  useEffect(() => { store.getGroup(id).then(setGroup).catch(() => setGroup(null)) }, [id])
  const mine = group?.members.find((m) => m.id === me?.memberId)
  const amount = group ? (group.payMode === 'host' ? group.total : mine?.total ?? 0) : 0

  async function finish(result: 'approved' | 'rejected') {
    if (!me) return
    setBusy(true)
    setError(null)
    try {
      await store.simulateGroupPay(id, me, result)
      nav(`/grupo/${id}`, { replace: true })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-[repeating-linear-gradient(45deg,#f3eee6_0_18px,#ece5da_18px_36px)] p-5">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-[#1d1a17] shadow-2xl ring-1 ring-black/5">
        <p className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-900">Modo prueba · no se cobra nada</p>
        <h1 className="mt-4 font-display text-2xl font-bold">Simulador de pago</h1>
        <p className="mt-1 text-sm text-[#6b6257]">Esto reemplaza al checkout de Mercado Pago mientras los pedidos de grupo se pagan de prueba.</p>
        {group && (
          <div className="mt-5 rounded-2xl bg-[#faf6ef] p-4 ring-1 ring-black/5">
            <p className="text-sm text-[#6b6257]">Pedido de grupo de {group.hostName}{group.payMode === 'host' ? ' · todo el grupo' : mine ? ` · lo de ${mine.name}` : ''}</p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">{formatPrice(amount)}</p>
          </div>
        )}
        {!me && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">Este celular no está en el grupo.</p>}
        {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        <div className="mt-5 grid gap-2">
          <button disabled={busy || !me} onClick={() => finish('approved')} className="rounded-2xl bg-emerald-600 py-3.5 font-bold text-white disabled:opacity-50">
            Aprobar el pago
          </button>
          <button disabled={busy || !me} onClick={() => finish('rejected')} className="rounded-2xl py-3 font-semibold text-[#6b6257] ring-1 ring-black/10 disabled:opacity-50">
            Rechazar
          </button>
        </div>
      </div>
    </div>
  )
}
