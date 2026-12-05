import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { formatPrice } from '../lib/format'
import { REORDER_KEY, orderToCart } from '../lib/reorder'
import { useLive } from '../lib/live'
import { store } from '../lib/store'
import type { HistoryOrder, OrderHistory } from '../shared/loyalty'
import type { Catalog, PublicOrder } from '../lib/types'
import { lineTitle } from './OrderLines'
import RateCard from './RateCard'
import { Icon, Modal } from './ui'

const SMALL_KEY = 'la-esquina:mis-pedidos-chico'
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const monthLabel = (m: string) => {
  const [y, mm] = m.split('-').map(Number)
  const label = MONTHS[mm - 1]
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}${y !== new Date().getFullYear() ? ` ${y}` : ''}`
}
const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' })

const STATUS: Record<string, string> = {
  paid: 'En preparación',
  ready: 'Listo para retirar',
  delivered: 'Retirado',
  cancelled: 'Cancelado',
  pending: 'Sin pagar',
}

/** "Mis pedidos" de la cuenta, por mes: ver el comprobante, pedir lo mismo y calificar. */
export default function MisPedidos() {
  const nav = useNavigate()
  const [data, setData] = useState<OrderHistory | null>(null)
  const [month, setMonth] = useState<string | undefined>(undefined)
  const [open, setOpen] = useState<string | null>(null)
  const [rating, setRating] = useState<PublicOrder | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Se puede achicar; se acuerda de cómo lo dejó.
  const [small, setSmall] = useState(() => localStorage.getItem(SMALL_KEY) === '1')
  const toggleSmall = () => setSmall((v) => {
    try { localStorage.setItem(SMALL_KEY, v ? '0' : '1') } catch { /* sin espacio */ }
    return !v
  })

  const load = useCallback(() => store.myOrders(month).then(setData).catch((e) => setError((e as Error).message)), [month])
  useEffect(() => { void load() }, [load])
  // En vivo: un pedido que pasa a listo o retirado, o un grupo que sale para la cocina.
  useLive(() => { void load() }, ['changed', 'grupo', 'cuenta'])

  async function repeat(o: HistoryOrder) {
    setError(null)
    try {
      const catalog: Catalog | null = await store.getPublicCatalog()
      if (!catalog) throw new Error('No pudimos cargar el menú')
      const { lines, gone } = orderToCart(catalog, o.lines)
      if (!lines.length) throw new Error('Lo de ese pedido hoy no está en el menú.')
      localStorage.setItem(REORDER_KEY, JSON.stringify({ lines, gone }))
      nav('/?repetir=1')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function openRating(o: HistoryOrder) {
    setError(null)
    try {
      const full = await store.getOrder(o.id)
      if (full) setRating(full)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  if (!data) return null
  const i = data.months.indexOf(data.month)
  const older = i >= 0 ? data.months[i + 1] : data.months[0]
  const newer = i > 0 ? data.months[i - 1] : undefined

  return (
    <section className={`min-w-0 overflow-hidden rounded-3xl bg-card ring-1 ring-line ${small ? 'px-5 py-4' : 'p-5'}`} aria-labelledby="mis-pedidos">
      <button onClick={toggleSmall} aria-expanded={!small} className="-my-1 flex w-full items-center gap-1.5 py-1 text-left">
        <h2 id="mis-pedidos" className="font-display text-xs font-bold tracking-[0.2em] text-[var(--accent)] uppercase">Mis pedidos</h2>
        <Icon name="down" className={`size-4 shrink-0 text-muted transition ${small ? '-rotate-90' : ''}`} />
        {small && data.orders.length > 0 && <span className="min-w-0 truncate text-xs text-muted">· {data.orders.length} en {monthLabel(data.month).toLowerCase()}</span>}
      </button>

      {!small && data.months.length > 0 && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-paper/60 p-1 ring-1 ring-line">
          <button onClick={() => older && setMonth(older)} disabled={!older} aria-label="Mes anterior" className="grid size-10 shrink-0 place-items-center rounded-xl text-muted disabled:opacity-30">
            <Icon name="back" className="size-5" />
          </button>
          <span className="min-w-0 truncate text-center font-bold">{monthLabel(data.month)}</span>
          <button onClick={() => newer && setMonth(newer)} disabled={!newer} aria-label="Mes siguiente" className="grid size-10 shrink-0 place-items-center rounded-xl text-muted disabled:opacity-30">
            <Icon name="next" className="size-5" />
          </button>
        </div>
      )}

      {!small && <>
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{error}</p>}

      {data.orders.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{data.months.length ? 'Este mes no pediste nada.' : 'Todavía no hiciste pedidos con tu cuenta.'}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {data.orders.map((o) => {
            const expanded = open === `${o.id}-${o.group?.id ?? ''}`
            const canRate = !o.group && !o.rated && (o.status === 'ready' || o.status === 'delivered')
            return (
              <li key={`${o.id}-${o.group?.id ?? ''}`} className="py-3">
                <button onClick={() => setOpen(expanded ? null : `${o.id}-${o.group?.id ?? ''}`)} aria-expanded={expanded} className="flex w-full items-start gap-3 text-left">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-muted">
                      {dayLabel(o.createdAt)} · #{o.number} · <span className={o.status === 'cancelled' ? 'text-red-400' : ''}>{STATUS[o.status]}</span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 font-semibold leading-snug">{o.lines.map((l) => lineTitle(l)).join(', ')}</p>
                    {o.group && <p className="mt-1 inline-block rounded-full bg-ink/[.07] px-2 py-0.5 text-xs font-semibold">Pedido de grupo de {o.group.hostName}</p>}
                  </div>
                  <span className="shrink-0 font-bold whitespace-nowrap tabular-nums">{formatPrice(o.total)}</span>
                </button>

                {expanded && (
                  <div className="mt-3 min-w-0 rounded-2xl bg-paper/60 p-3 ring-1 ring-line">
                    <ul className="space-y-1 text-sm">
                      {o.lines.map((l, k) => (
                        <li key={k} className="flex justify-between gap-3">
                          <span className="min-w-0">{l.type === 'product' && l.qty > 1 ? `${l.qty} × ` : ''}{lineTitle(l)}</span>
                          <span className="shrink-0 whitespace-nowrap tabular-nums text-muted">{formatPrice(l.price)}</span>
                        </li>
                      ))}
                    </ul>
                    {o.stamps > 0 && <p className="mt-2 text-xs text-muted">Sumó {o.stamps} {o.stamps === 1 ? 'sello' : 'sellos'}.</p>}
                    <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-2">
                      <button onClick={() => repeat(o)} className="rounded-xl bg-[var(--accent)] py-2.5 text-sm font-bold text-[var(--on-accent)]">Pedir lo mismo</button>
                      <Link to={o.group ? `/grupo/${o.group.id}` : `/pedido/${o.id}`} className="rounded-xl py-2.5 text-center text-sm font-bold ring-1 ring-line">
                        Ver comprobante
                      </Link>
                      {canRate && (
                        <button onClick={() => openRating(o)} className="col-span-full rounded-xl py-2.5 text-sm font-bold ring-1 ring-line">Calificar</button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      </>}

      <Modal open={!!rating} onClose={() => setRating(null)} title="¿Qué tal estuvo?">
        {rating && (
          <RateCard
            order={rating}
            onRated={(o) => { setRating(o); void load() }}
          />
        )}
      </Modal>
    </section>
  )
}
