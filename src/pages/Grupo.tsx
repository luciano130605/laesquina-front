import { useConfirm } from '../components/Confirm'
import TimingFields from '../components/TimingFields'
import { isShopOpen } from '../lib/hours'
import { accentVars } from '../lib/theme'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { store } from '../lib/store'
import type { CartLine, Catalog, GroupItem, GroupOrder } from '../lib/types'
import { lineTotal } from '../lib/pricing'
import { formatPrice } from '../lib/format'
import { usePolling, useTitle } from '../lib/hooks'
import { useLive } from '../lib/live'
import { useA11y } from '../lib/a11y'
import { NAME_KEY, groupMe, lastOrderKey } from '../lib/keys'
import { A11yToggle, Icon, ShopLogo } from '../components/ui'

/** "Jamón y queso", "Combo Picada", "2 × Gaseosa 500 ml". */
function lineLabel(catalog: Catalog, l: CartLine) {
  if (l.type === 'product') {
    const name = catalog.products.find((p) => p.id === l.productId)?.name ?? 'Producto'
    return l.qty > 1 ? `${l.qty} × ${name}` : name
  }
  if (l.type === 'combo') return catalog.combos.find((c) => c.id === l.comboId)?.name ?? 'Combo'
  return (l.presetId && catalog.presets.find((p) => p.id === l.presetId)?.name) || 'Sánguche armado'
}

function lineDetail(catalog: Catalog, l: CartLine) {
  if (l.type !== 'sandwich') return ''
  const names = new Map(catalog.options.map((o) => [o.id, o.name]))
  return l.optionIds.map((id) => names.get(id)).filter(Boolean).join(' · ')
}

/** Página del pedido de grupo: quién pidió qué, el link para compartir y "Enviar pedido". */
export default function Grupo() {
  const ask = useConfirm()
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [group, setGroup] = useState<GroupOrder | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [note, setNote] = useState('')
  // El organizador elige cuándo lo retiran y paga todo.
  const [later, setLater] = useState(false)
  const [pickupAt, setPickupAt] = useState<string | null>(null)
  const [payMp, setPayMp] = useState(false)
  const [copied, setCopied] = useState(false)
  const [a11y, toggleA11y] = useA11y()
  const me = useMemo(() => groupMe(id), [id])
  const isHost = !!me.hostToken
  const myName = localStorage.getItem(NAME_KEY) ?? ''

  useEffect(() => { store.getPublicCatalog().then(setCatalog).catch(() => setCatalog(null)) }, [])
  // Precios y nombres al día si el dueño cambia algo en el panel.
  useLive(() => { store.getPublicCatalog().then((c) => c && setCatalog(c)).catch(() => {}) }, ['catalog'])

  const load = async () => {
    const g = await store.getGroup(id)
    setGroup(g)
    // Ya se envió: todos van al mismo comprobante.
    if (g?.status === 'sent' && g.orderId) {
      try { localStorage.setItem(lastOrderKey(), g.orderId) } catch { /* sin espacio */ }
      nav(`/pedido/${g.orderId}`, { replace: true })
    }
  }
  usePolling(load, 2500, [id])
  useTitle(group ? `Pedido de grupo de ${group.hostName}` : 'Pedido de grupo')

  // Agrupado por persona, en el orden en que se sumaron.
  const people = useMemo(() => {
    const map = new Map<string, { memberId: string; who: string; items: GroupItem[] }>()
    for (const it of group?.items ?? []) {
      if (!map.has(it.memberId)) map.set(it.memberId, { memberId: it.memberId, who: it.who, items: [] })
      map.get(it.memberId)!.items.push(it)
    }
    return [...map.values()].sort((a, b) => (a.memberId === me.memberId ? -1 : b.memberId === me.memberId ? 1 : 0))
  }, [group, me.memberId])

  if (group === undefined || !catalog) return <div className="grid min-h-dvh place-items-center text-muted">Cargando…</div>
  if (group === null)
    return (
      <div className="grid min-h-dvh place-items-center px-8 text-center">
        <div>
          <p className="font-display text-3xl font-bold">No encontramos este pedido de grupo</p>
          <Link to="/" className="mt-4 inline-block font-semibold underline underline-offset-4">Ir al menú</Link>
        </div>
      </div>
    )

  const shop = catalog.shop
  const shopOpen = catalog ? isShopOpen(catalog.shop) : true
  const total = group.items.reduce((s, it) => s + lineTotal(catalog, it.line), 0)
  const open = group.status === 'open'
  const link = `${location.origin}/grupo/${id}`
  const shareText = `Estoy armando un pedido en ${shop.name}. Sumá lo tuyo acá: ${link}`

  async function share() {
    if (navigator.share) {
      navigator.share({ title: `Pedido de grupo · ${shop.name}`, text: `Sumá lo tuyo al pedido de ${group!.hostName}`, url: link }).catch(() => {})
      return
    }
    await navigator.clipboard.writeText(link).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function copy() {
    await navigator.clipboard.writeText(link).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function remove(itemId: string) {
    setError(null)
    try {
      await store.removeFromGroup(id, itemId, { memberId: me.memberId, hostToken: me.hostToken })
      await load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function send() {
    if (!me.hostToken) return
    // Con el local cerrado, solo se puede para más tarde.
    const forLater = later || (!!catalog && !isShopOpen(catalog.shop))
    if (forLater && !pickupAt) return setError('Elegí a qué hora lo pasan a buscar.')
    setBusy(true)
    setError(null)
    try {
      const orderId = await store.sendGroup(id, me.hostToken, note, forLater ? pickupAt : null)
      try { localStorage.setItem(lastOrderKey(), orderId) } catch { /* sin espacio */ }
      if (forLater || payMp) {
        try {
          const { url } = await store.startMpCheckout(orderId)
          location.href = url
          return
        } catch { /* el comprobante deja reintentar */ }
      }
      nav(`/pedido/${orderId}`, { replace: true })
    } catch (e) {
      setError((e as Error).message)
      setConfirming(false)
      await load().catch(() => {})
    } finally {
      setBusy(false)
    }
  }

  async function cancel() {
    if (!me.hostToken || !(await ask({ title: '¿Cancelar el pedido de grupo?', message: 'Se borra lo que sumaron todos.', confirmLabel: 'Cancelar grupo', cancelLabel: 'Seguir', danger: true, icon: 'x' }))) return
    try {
      await store.cancelGroup(id, me.hostToken)
      await load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div style={accentVars(shop.accent)} className="mx-auto flex min-h-dvh max-w-md flex-col bg-paper">
      <header className="px-5 pt-4">
        <div className="flex items-center justify-between gap-3">
          <Link to="/" className="-ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-muted">
            <Icon name="back" /> Menú
          </Link>
          <A11yToggle on={a11y} onToggle={toggleA11y} />
        </div>
        <div className="mt-3 flex items-center gap-3">
          {shop.logoUrl && <ShopLogo url={shop.logoUrl} name={shop.name} className="size-11 rounded-xl" />}
          <div className="min-w-0">
            <p className="text-sm font-semibold uppercase tracking-widest text-[var(--accent)]">Pedido de grupo</p>
            <h1 className="titulo text-[1.6rem]">
              {isHost ? 'Tu grupo' : `El grupo de ${group.hostName}`}
            </h1>
          </div>
        </div>
      </header>

      <main className={`flex-1 px-5 ${open ? 'pb-48' : 'pb-10'}`}>
        {!open && (
          <div className="mt-4 rounded-2xl bg-line/60 px-4 py-3">
            <p className="font-semibold">
              {group.status === 'cancelled' ? 'El organizador canceló este pedido de grupo.' : 'Este pedido de grupo venció.'}
            </p>
            <Link to="/" className="mt-1 inline-block text-sm font-semibold underline underline-offset-4">Hacer un pedido</Link>
          </div>
        )}

        {open && (
          <section className="sobre-amarillo mt-4 rounded-3xl bg-[var(--accent)] p-5 text-[var(--on-accent)]">
            <p className="font-display text-xl font-bold leading-tight">Pasales este link</p>
            <p className="mt-1 text-sm opacity-80">Cada uno suma lo suyo desde su celular. Después vos lo enviás, elegís cuándo lo retiran y pagás el total.</p>
            <div className="mt-4 grid grid-cols-[1fr_1fr_auto] gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl bg-white py-3 text-sm font-bold text-ink"
              >
                WhatsApp
              </a>
              <button onClick={share} className="flex items-center justify-center gap-1.5 rounded-xl bg-white/15 py-3 text-sm font-bold">
                <Icon name="ext" className="size-4" /> Compartir
              </button>
              <button onClick={copy} aria-label="Copiar link" className="grid place-items-center rounded-xl bg-white/15 px-3.5">
                <Icon name={copied ? 'check' : 'copy'} className="size-5" />
              </button>
            </div>
            {copied && <p className="mt-2 text-sm font-semibold" role="status">¡Link copiado!</p>}
          </section>
        )}

        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{error}</p>}

        <section className="mt-6" aria-labelledby="quien-pide">
          <h2 id="quien-pide" className="flex items-baseline justify-between font-display text-xl font-bold">
            Quién pide qué
            <span className="text-sm font-semibold text-muted">{people.length} {people.length === 1 ? 'persona' : 'personas'}</span>
          </h2>

          {people.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-card px-4 py-6 text-center text-muted ring-1 ring-line">
              Todavía nadie sumó nada.{open && ' Empezá vos.'}
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {people.map((p) => {
                const mine = p.memberId === me.memberId
                const subtotal = p.items.reduce((s, it) => s + lineTotal(catalog, it.line), 0)
                return (
                  <li key={p.memberId} className={`rounded-2xl bg-card ring-1 ${mine ? 'ring-[var(--accent)]/40' : 'ring-line'}`}>
                    <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
                      <p className="flex items-center gap-2 font-bold">
                        <span className="grid size-7 place-items-center rounded-full bg-[var(--accent)] text-sm text-[var(--on-accent)]">{p.who.charAt(0).toUpperCase()}</span>
                        {p.who}
                        {mine && <span className="text-sm font-semibold text-muted">(vos)</span>}
                        {p.who === group.hostName && !mine && <span className="text-sm font-semibold text-muted">· organiza</span>}
                      </p>
                      <span className="font-semibold tabular-nums">{formatPrice(subtotal)}</span>
                    </div>
                    <ul className="divide-y divide-line">
                      {p.items.map((it) => (
                        <li key={it.id} className="flex items-start gap-3 px-4 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold leading-snug">{lineLabel(catalog, it.line)}</p>
                            {lineDetail(catalog, it.line) && <p className="text-sm leading-snug text-muted">{lineDetail(catalog, it.line)}</p>}
                          </div>
                          <span className="shrink-0 text-sm tabular-nums text-muted">{formatPrice(lineTotal(catalog, it.line))}</span>
                          {open && (mine || isHost) && (
                            <button onClick={() => remove(it.id)} aria-label={`Quitar ${lineLabel(catalog, it.line)}`} className="-mr-1 grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink">
                              <Icon name="x" className="size-4" />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </li>
                )
              })}
            </ul>
          )}

          {isHost && open && (
            <button onClick={cancel} className="mt-6 block w-full text-center text-sm font-semibold text-muted underline underline-offset-4">
              Cancelar pedido de grupo
            </button>
          )}
        </section>
      </main>

      {open && (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md bg-gradient-to-t from-paper via-paper/95 to-paper/0 px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {confirming ? (
            <div className="max-h-[85dvh] overflow-y-auto rounded-3xl bg-card p-4 shadow-xl ring-1 ring-line" role="dialog" aria-label="Enviar pedido">
              <p className="font-display text-lg font-bold">¿Ya sumaron todos?</p>
              <p className="text-sm text-muted">Se envía como un solo pedido a tu nombre y lo pagás vos. Después nadie puede sumar más.</p>
              {catalog && (
                <TimingFields
                  t={{
                    open: shopOpen,
                    canLater: !!catalog.shop.scheduling?.enabled && !!catalog.shop.mercadoPago,
                    later: later || !shopOpen,
                    pickupAt,
                    payMp,
                    mp: !!catalog.shop.mercadoPago,
                    setLater: (v) => { setLater(v); if (v) setPayMp(true); setError(null) },
                    setPickupAt: (v) => { setPickupAt(v); setError(null) },
                    setPayMp,
                  }}
                />
              )}
              <input
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 200))}
                placeholder="Aclaración para la cocina (opcional)"
                className="mt-3 w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-base outline-none focus:border-ink/50 focus:bg-card focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-ink)_8%,transparent)]"
              />
              <div className="mt-3 grid grid-cols-[auto_1fr] gap-2">
                <button onClick={() => setConfirming(false)} disabled={busy} className="rounded-xl px-4 py-3 text-sm font-semibold ring-1 ring-line">Volver</button>
                <button onClick={send} disabled={busy} className="flex items-center justify-between rounded-xl bg-[var(--accent)] px-4 py-3 font-bold text-[var(--on-accent)] disabled:opacity-60">
                  <span>{busy ? 'Enviando…' : later || payMp || !shopOpen ? 'Pagar todo' : 'Enviar pedido'}</span>
                  <span className="tabular-nums">{formatPrice(total)}</span>
                </button>
              </div>
              {error && <p role="alert" className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
            </div>
          ) : (
            <div className="grid gap-2">
              <Link
                to={`/?grupo=${id}`}
                className="flex items-center justify-center gap-2 rounded-2xl bg-primary py-4 font-bold text-on-primary shadow-lg active:scale-[.99]"
              >
                <Icon name="plus" className="size-5" /> {people.some((p) => p.memberId === me.memberId) ? 'Agregar algo más' : myName ? 'Agregar lo mío' : 'Sumarme y agregar lo mío'}
              </Link>
              {isHost ? (
                <button
                  onClick={() => setConfirming(true)}
                  disabled={group.items.length === 0}
                  className="flex items-center justify-between rounded-2xl bg-[var(--accent)] px-5 py-4 font-bold text-[var(--on-accent)] shadow-lg disabled:opacity-40"
                >
                  <span>Enviar pedido</span>
                  <span className="tabular-nums">{formatPrice(total)}</span>
                </button>
              ) : (
                <p className="rounded-2xl bg-card px-4 py-3 text-center text-sm text-muted ring-1 ring-line">
                  Total del grupo <strong className="text-ink tabular-nums">{formatPrice(total)}</strong>. Cuando estén todos,
                  {' '}{group.hostName} envía el pedido y paga el total.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
