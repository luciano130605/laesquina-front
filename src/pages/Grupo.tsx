import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Brand from '../components/Brand'
import { useConfirm } from '../components/Confirm'
import { Icon } from '../components/ui'
import { reloadCustomer, useCustomer } from '../lib/cuenta'
import { formatPrice, hhmm } from '../lib/format'
import { usePolling, useTitle } from '../lib/hooks'
import { NAME_KEY, groupMe, lastOrderKey, saveGroupMe, type GroupMe } from '../lib/keys'
import { pollMs, useLive } from '../lib/live'
import { enableAccountPush } from '../lib/notify'
import { lineTotal } from '../lib/pricing'
import { store } from '../lib/store'
import { accentVars } from '../lib/theme'
import { GROUP_MAX_MEMBERS, type CartLine, type Catalog, type GroupItem, type GroupMember, type GroupOrder } from '../lib/types'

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
  if (l.type !== 'sandwich' || l.presetId) return ''
  const names = new Map(catalog.options.map((o) => [o.id, o.name]))
  return l.optionIds.map((id) => names.get(id)).filter(Boolean).join(' · ')
}

/** Colores de las iniciales (cada persona el suyo). */
const AVATAR = ['bg-[var(--accent)] text-[var(--on-accent)]', 'bg-[#f3ead8] text-[#1d1a17]', 'bg-emerald-300 text-emerald-950', 'bg-rose-300 text-rose-950', 'bg-sky-300 text-sky-950', 'bg-violet-300 text-violet-950']

function Avatar({ name, i }: { name: string; i: number }) {
  return <span className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold ${AVATAR[i % AVATAR.length]}`}>{name.charAt(0).toUpperCase()}</span>
}

function Chip({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-cream/10 px-3 py-1 text-xs font-semibold text-cream ring-1 ring-cream/15">{children}</span>
}

const ERR = 'rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800'

/** Página del pedido de grupo: sumarse, ver quién pide qué, pagar lo suyo, quién retira y el comprobante. */
export default function Grupo() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const ask = useConfirm()
  const customer = useCustomer()
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [group, setGroup] = useState<GroupOrder | null | undefined>(undefined)
  const [me, setMe] = useState<GroupMe | null>(() => groupMe(id))
  const [view, setView] = useState<'grupo' | 'retira'>('grupo')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { store.getPublicCatalog().then(setCatalog).catch(() => setCatalog(null)) }, [])
  useLive(() => { store.getPublicCatalog().then((c) => c && setCatalog(c)).catch(() => {}) }, ['catalog'])

  const load = useCallback(async () => { setGroup(await store.getGroup(id)) }, [id])
  // En vivo: cualquier cambio del grupo, o del pedido en la cocina.
  const live = useLive(() => { void load().catch(() => {}) }, ['grupo', 'changed'])
  usePolling(load, pollMs(live), [id])
  useTitle(group ? `Pedido de ${group.hostName}` : 'Pedido de grupo')

  const mine = group?.members.find((m) => m.id === me?.memberId) ?? null

  // El que retira: el pedido es suyo también (le aparece en el menú como "Tu pedido").
  const pickerOrder = group?.status === 'sent' && group.orderId && mine && group.pickerId === mine.id ? group.orderId : null
  useEffect(() => {
    if (pickerOrder) try { localStorage.setItem(lastOrderKey(), pickerOrder) } catch { /* sin espacio */ }
  }, [pickerOrder])

  // Si entró con su cuenta después de sumarse, lo suyo pasa a sumar sellos.
  const linking = useRef(false)
  useEffect(() => {
    if (!group || !me || !mine || !customer || mine.linked || mine.paid || group.status !== 'open' || linking.current) return
    linking.current = true
    store.joinGroup(id, { name: mine.name, ...me }).then(load).catch(() => {})
  }, [group, me, mine, customer, id, load])

  // Si creó su cuenta después de pagar, suma únicamente lo que pidió esa persona.
  const claiming = useRef(false)
  useEffect(() => {
    if (!group || group.status !== 'sent' || !me || !mine?.paid || mine.linked || !customer || claiming.current) return
    claiming.current = true
    store.linkGroup(id, me).then(async () => { await reloadCustomer(); await load() }).catch((e) => setError((e as Error).message))
  }, [group, me, mine, customer, id, load])

  if (group === undefined || !catalog) return <div className="grid min-h-dvh place-items-center bg-paper text-muted">Cargando…</div>
  if (group === null)
    return (
      <div className="grid min-h-dvh place-items-center bg-paper px-8 text-center">
        <div>
          <p className="titulo text-2xl">No encontramos este pedido de grupo</p>
          <Link to="/" className="mt-4 inline-block font-semibold underline underline-offset-4">Ir al menú</Link>
        </div>
      </div>
    )

  const shop = catalog.shop
  const isHost = !!mine?.host
  const picker = group.members.find((m) => m.id === group.pickerId) ?? group.members.find((m) => m.host)!

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try { await fn() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  async function pay() {
    if (!me) return
    await run(async () => {
      void enableAccountPush((sub) => store.saveGroupPush(id, me, sub)).catch(() => {})
      const { url } = await store.startGroupPay(id, me)
      location.href = url
    })
  }

  async function cancel() {
    if (!me) return
    const ok = await ask({
      title: '¿Cancelar el pedido de grupo?',
      message: 'A los que pagaron se les devuelve y a todos les llega el aviso.',
      confirmLabel: 'Cancelar el pedido', cancelLabel: 'Seguir', danger: true, icon: 'x',
    })
    if (ok) await run(async () => { await store.cancelGroup(id, me); setView('grupo'); await load() })
  }

  const wrap = (children: ReactNode) => (
    <div style={accentVars(shop.accent)} className="mx-auto flex min-h-dvh max-w-md flex-col bg-paper">{children}</div>
  )

  // ---------- Terminó (cancelado o sin pagos) ----------
  if (group.status === 'cancelled' || group.status === 'expired') {
    return wrap(
      <div className="grid flex-1 place-items-center px-8 text-center">
        <div>
          <p className="titulo text-2xl">{group.status === 'cancelled' ? 'Se canceló el pedido de grupo' : 'El grupo se cerró sin pagos'}</p>
          <p className="mt-2 text-muted">
            {group.status === 'cancelled'
              ? `${group.hostName} lo canceló.${mine?.paid ? ' Te devolvemos lo que pagaste.' : ''}`
              : 'Nadie pagó lo suyo antes del cierre, así que no salió nada para la cocina.'}
          </p>
          <Link to="/" className="mt-5 inline-block rounded-2xl bg-[var(--accent)] px-6 py-3 font-bold text-[var(--on-accent)]">Ir al menú</Link>
        </div>
      </div>,
    )
  }

  // ---------- Ya salió para la cocina ----------
  if (group.status === 'sent') {
    if (!mine) {
      return wrap(
        <div className="grid flex-1 place-items-center px-8 text-center">
          <div>
            <p className="titulo text-2xl">Este pedido ya salió para la cocina</p>
            <p className="mt-2 text-muted">Lo retira {picker.name}.</p>
            <Link to="/" className="mt-5 inline-block font-semibold underline underline-offset-4">Hacer mi pedido</Link>
          </div>
        </div>,
      )
    }
    if (group.order?.status === 'ready') return wrap(<Listo group={group} picker={picker} mine={mine} accountError={error} busy={busy} onPickup={() => run(async () => { await store.confirmPickup(group.orderId!); await load() })} />)
    return wrap(<Comprobante catalog={catalog} group={group} picker={picker} mine={mine} accountError={error} />)
  }

  // ---------- Sumarse ----------
  if (!mine || !me) {
    return wrap(
      <Sumarse
        group={group}
        shop={shop}
        defaultName={customer?.name || localStorage.getItem(NAME_KEY) || ''}
        account={customer ? customer.email : null}
        busy={busy}
        error={error}
        onJoin={(name) => run(async () => {
          const r = await store.joinGroup(id, { name })
          saveGroupMe(id, r)
          setMe(r)
          try { localStorage.setItem(NAME_KEY, name) } catch { /* sin espacio */ }
          void enableAccountPush((sub) => store.saveGroupPush(id, r, sub)).catch(() => {})
          nav(`/?grupo=${id}`)
        })}
      />,
    )
  }

  // Se cancela solo mientras nadie pagó y hasta la anticipación para pedidos con horario.
  const lead = catalog.shop.scheduling?.leadMinutes ?? 30
  const cancelUntil = new Date(Date.parse(group.pickupAt) - lead * 60_000).toISOString()
  const canCancel = !group.members.some((m) => m.paid) && Date.now() < Date.parse(cancelUntil)

  // ---------- Quién retira (solo el que organiza) ----------
  if (view === 'retira' && isHost) {
    return wrap(
      <QuienRetira
        group={group}
        busy={busy}
        error={error}
        onBack={() => { setView('grupo'); setError(null) }}
        onCancel={canCancel ? cancel : undefined}
        cancelUntil={cancelUntil}
        onDone={(pickerId) => run(async () => {
          await store.setGroupPicker(id, me, pickerId, group.payMode === 'each')
          if (group.payMode === 'host') {
            void enableAccountPush((sub) => store.saveGroupPush(id, me, sub)).catch(() => {})
            const { url } = await store.startGroupPay(id, me)
            location.href = url
            return
          }
          setView('grupo')
          await load()
        })}
      />,
    )
  }

  // ---------- El grupo ----------
  return wrap(
    <VerGrupo
      catalog={catalog}
      group={group}
      me={me}
      mine={mine}
      picker={picker}
      busy={busy}
      error={error}
      onRemove={(itemId) => run(async () => { await store.removeFromGroup(id, itemId, me); await load() })}
      onPay={pay}
      onPicker={() => { setView('retira'); setError(null) }}
      onCancel={canCancel ? cancel : undefined}
      cancelUntil={cancelUntil}
    />,
  )
}

// ---------------------------------------------------------------------------

function Cabecera({ shop, kicker, title, group, children }: {
  shop: Catalog['shop']; kicker?: string; title: string; group: GroupOrder; children?: ReactNode
}) {
  return (
    <div className="deli-bg rounded-b-[2rem] px-5 pt-5 pb-6 text-cream">
      <div className="flex items-center justify-between gap-3">
        <Link to="/" aria-label="Ir al menú"><Brand name={shop.name} logoUrl={shop.logoUrl} light sub className="text-[1.35rem]" /></Link>
      </div>
      {kicker && <p className="mt-5 text-xs font-bold uppercase tracking-widest text-[var(--accent)]">{kicker}</p>}
      <h1 className={`${kicker ? 'mt-1' : 'mt-5'} titulo text-[1.7rem]`}>{title}</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        <Chip> Retiran {hhmm(group.pickupAt)}</Chip>
        <Chip>Cierra {hhmm(group.closesAt)}</Chip>
        <Chip> {group.members.length} / {GROUP_MAX_MEMBERS}</Chip>
      </div>
      {children}
    </div>
  )
}

function Sumarse({ group, shop, defaultName, account, busy, error, onJoin }: {
  group: GroupOrder; shop: Catalog['shop']; defaultName: string; account: string | null; busy: boolean; error: string | null; onJoin: (name: string) => void
}) {
  const [name, setName] = useState(defaultName)
  useEffect(() => { if (defaultName) setName((n) => n || defaultName) }, [defaultName])
  const full = group.members.length >= GROUP_MAX_MEMBERS
  return (
    <>
      <Cabecera shop={shop} kicker="Pedido de grupo" title={`${group.hostName} te sumó`} group={group}>
        <p className="mt-3 text-sm text-cream/70">
          {group.payMode === 'each' ? 'Cada uno paga lo suyo.' : `Paga todo ${group.hostName}.`}
        </p>
      </Cabecera>
      <main className="flex-1 px-5 pb-32">
        <form id="sumarse" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onJoin(name.trim()) }}>
          <label className="mt-7 block">
            <span className="titulo text-xl">¿Cómo te llamás?</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 40))}
              autoComplete="given-name"
              className="mt-3 w-full rounded-2xl border-2 border-[var(--accent)] bg-card px-4 py-3.5 text-xl font-semibold outline-none"
            />
          </label>
        </form>
        <p className="mt-2 text-sm text-muted">Así sabe cada uno qué es suyo. Se puede sumar hasta las {hhmm(group.closesAt)}.</p>
        <hr className="my-5 border-line" />
        {account ? (
          <p className="text-sm text-muted">Entraste como <strong className="text-ink">{account}</strong>: lo tuyo suma sellos y usa tus promos.</p>
        ) : (
          <p className="text-sm text-muted">
            ¿Tenés cuenta? <Link to={`/entrar?volver=${encodeURIComponent(`/grupo/${group.id}`)}`} className="font-semibold text-ink underline underline-offset-4">Entrá con tu mail</Link> y sumás sellos.
          </p>
        )}
        {full && <p className={`mt-5 ${ERR}`}>El grupo ya tiene {GROUP_MAX_MEMBERS} personas.</p>}
        {error && <p role="alert" className={`mt-5 ${ERR}`}>{error}</p>}
      </main>
      <Bottom>
        <button
          type="submit"
          form="sumarse"
          disabled={busy || !name.trim() || full}
          className="w-full rounded-2xl bg-[var(--accent)] py-4 font-bold text-[var(--on-accent)] shadow-lg active:scale-[.99] disabled:opacity-50"
        >
          {busy ? 'Sumándote…' : 'Sumarme y elegir lo mío'}
        </button>
      </Bottom>
    </>
  )
}

function Bottom({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md bg-gradient-to-t from-paper via-paper/95 to-paper/0 px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  )
}

function Compartir({ group, shop }: { group: GroupOrder; shop: Catalog['shop'] }) {
  const [copied, setCopied] = useState(false)
  const link = `${location.origin}/grupo/${group.id}`
  const text = `Sumate al pedido de ${group.hostName} en ${shop.name}. Retiramos a las ${hhmm(group.pickupAt)}: ${link}`
  const copy = async () => {
    await navigator.clipboard.writeText(link).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  const share = () => {
    if (navigator.share) navigator.share({ title: `Pedido de grupo · ${shop.name}`, text: `Sumate al pedido de ${group.hostName}`, url: link }).catch(() => {})
    else void copy()
  }
  return (
    <section className="mt-4 rounded-2xl bg-card p-4 ring-1 ring-line">
      <p className="font-semibold">Pasales este link</p>
      <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="grid place-items-center rounded-xl bg-[var(--accent)] py-2.5 text-sm font-bold text-[var(--on-accent)]">
          WhatsApp
        </a>
        <button onClick={share} className="rounded-xl py-2.5 text-sm font-bold ring-1 ring-line">Compartir</button>
        <button onClick={copy} aria-label="Copiar link" className="grid place-items-center rounded-xl px-3 ring-1 ring-line">
          <Icon name={copied ? 'check' : 'copy'} className="size-4" />
        </button>
      </div>
    </section>
  )
}

function VerGrupo({ catalog, group, me, mine, picker, busy, error, onRemove, onPay, onPicker, onCancel, cancelUntil }: {
  catalog: Catalog; group: GroupOrder; me: GroupMe; mine: GroupMember; picker: GroupMember; busy: boolean; error: string | null
  onRemove: (itemId: string) => void; onPay: () => void; onPicker: () => void; onCancel?: () => void; cancelUntil: string
}) {
  const each = group.payMode === 'each'
  const host = group.members.find((m) => m.host)!
  const itemsOf = (m: GroupMember) => group.items.filter((i) => i.memberId === m.id)
  // Yo primero, después en el orden en que se sumaron.
  const people = [mine, ...group.members.filter((m) => m.id !== mine.id)]
  const myItems = itemsOf(mine)
  const paidCount = group.members.filter((m) => m.paid).length
  const withItems = group.members.filter((m) => itemsOf(m).length).length
  const promo = mine.discounts.find((d) => /% off/.test(d.label))
  const pct = promo?.label.match(/(\d+)% off/)?.[1]

  return (
    <>
      <Cabecera shop={catalog.shop} title={mine.host ? 'Tu pedido de grupo' : `Pedido de ${group.hostName}`} group={group} />
      <main className="flex-1 px-5 pb-48">
        <Compartir group={group} shop={catalog.shop} />

        <section className="mt-3 flex items-center gap-3 rounded-2xl bg-[var(--accent)] px-4 py-3.5 text-[var(--on-accent)]" aria-label="Quién lo retira">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#0e0d0c] font-display text-lg font-extrabold text-[var(--accent)]">{picker.name.charAt(0).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-widest opacity-70">Lo retira</p>
            <p className="truncate titulo text-[1.35rem]">{picker.name}{picker.id === mine.id && <span className="font-sans text-sm font-semibold normal-case tracking-normal opacity-70"> (vos)</span>}</p>
          </div>
          {mine.host && (
            <button onClick={onPicker} className="shrink-0 rounded-full bg-[#0e0d0c] px-3.5 py-2 text-sm font-bold text-[var(--accent)]">Cambiar</button>
          )}
        </section>

        {error && <p role="alert" className={`mt-4 ${ERR}`}>{error}</p>}

        <ul className="mt-5 space-y-3">
          {people.map((m) => {
            const its = itemsOf(m)
            const you = m.id === me.memberId
            const i = group.members.indexOf(m)
            return (
              <li key={m.id} className={`rounded-2xl bg-card ring-1 ${you ? 'ring-[var(--accent)]/50' : 'ring-line'}`}>
                <div className="flex items-center gap-3 px-4 pt-3.5 pb-2.5">
                  <Avatar name={m.name} i={i} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">
                      {m.name}
                      {m.host && <span className="text-sm font-medium text-muted"> · organiza</span>}
                      {you && <span className="text-sm font-medium text-muted"> · vos</span>}
                    </p>
                    {its.length > 0 && (each || m.host) && (
                      <p className={`text-xs font-semibold ${m.paid ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {m.paid ? '✓ Pagó' : each ? 'Falta pagar' : 'Paga todo'}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-bold tabular-nums">{formatPrice(m.total)}</span>
                </div>
                {its.length === 0 ? (
                  <p className="px-4 pb-3.5 text-sm text-muted">{you ? 'Todavía no elegiste nada.' : 'Todavía está eligiendo.'}</p>
                ) : (
                  <ul className="pb-2">
                    {its.map((it: GroupItem) => (
                      <li key={it.id} className="flex items-start gap-3 px-4 py-1.5">
                        <div className="min-w-0 flex-1 text-sm">
                          <p className="leading-snug">{lineLabel(catalog, it.line)}</p>
                          {lineDetail(catalog, it.line) && <p className="text-xs leading-snug text-muted">{lineDetail(catalog, it.line)}</p>}
                        </div>
                        <span className="shrink-0 text-sm tabular-nums text-muted">{formatPrice(lineTotal(catalog, it.line))}</span>
                        {you && !m.paid && (
                          <button onClick={() => onRemove(it.id)} disabled={busy} aria-label={`Quitar ${lineLabel(catalog, it.line)}`} className="-mr-1 grid size-6 shrink-0 place-items-center rounded-full text-muted hover:text-ink">
                            <Icon name="x" className="size-4" />
                          </button>
                        )}
                      </li>
                    ))}
                    {you && m.discounts.map((d) => (
                      <li key={d.label} className="flex justify-between gap-3 px-4 py-1 text-sm font-semibold text-[var(--accent)]">
                        <span>{d.label}</span><span className="tabular-nums">− {formatPrice(d.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>

        <div className="mt-5 flex items-baseline justify-between">
          <span className="text-muted">Total del grupo</span>
          <span className="font-display text-2xl font-extrabold tabular-nums">{formatPrice(group.total)}</span>
        </div>
        <p className="mt-1 text-sm text-muted">
          {each
            ? `Lo que no esté pago a las ${hhmm(group.closesAt)} sale del pedido.`
            : `${host.name} paga todo antes de las ${hhmm(group.closesAt)}; si no, no sale.`}
        </p>

        {mine.host && onCancel && (
          <div className="mt-6 grid gap-1 text-center text-sm">
            <button onClick={onCancel} className="font-semibold text-red-400 underline underline-offset-4">Cancelar el pedido de grupo</button>
            <p className="text-muted">Hasta las {hhmm(cancelUntil)}, mientras nadie haya pagado</p>
          </div>
        )}
      </main>

      <Bottom>
        {each ? (
          !myItems.length ? (
            <Link to={`/?grupo=${group.id}`} className="block w-full rounded-2xl bg-[var(--accent)] py-4 text-center font-bold text-[var(--on-accent)] shadow-lg">
              Elegir lo mío
            </Link>
          ) : !mine.paid ? (
            <div className="grid grid-cols-[auto_1fr] gap-2">
              <Link to={`/?grupo=${group.id}`} className="grid place-items-center rounded-2xl bg-card px-4 font-bold ring-1 ring-line" aria-label="Agregar algo más">
                <Icon name="plus" className="size-5" />
              </Link>
              <button onClick={onPay} disabled={busy} className="flex items-center justify-between gap-3 rounded-2xl bg-[#009ee3] px-5 py-4 font-bold text-white shadow-lg disabled:opacity-60">
                <span className="truncate">{busy ? 'Abriendo…' : pct ? `Pagar · con tu ${pct}%` : 'Pagar lo mío'}</span>
                <span className="tabular-nums">{formatPrice(mine.total)}</span>
              </button>
            </div>
          ) : mine.host ? (
            <button onClick={onPicker} className="flex w-full items-center justify-between rounded-2xl bg-[var(--accent)] px-5 py-4 font-bold text-[var(--on-accent)] shadow-lg">
              <span>Quién lo retira</span>
              <span className="text-sm">Pagaron {paidCount} de {withItems}</span>
            </button>
          ) : (
            <p className="rounded-2xl bg-card px-4 py-3.5 text-center text-sm text-muted ring-1 ring-line">
              <strong className="text-ink">Pagaste lo tuyo.</strong> A las {hhmm(group.closesAt)} sale para la cocina y lo retira {picker.name}.
            </p>
          )
        ) : mine.host && !myItems.length ? (
          <Link to={`/?grupo=${group.id}`} className="block w-full rounded-2xl bg-[var(--accent)] py-4 text-center font-bold text-[var(--on-accent)] shadow-lg">
            Agregar lo mío
          </Link>
        ) : mine.host ? (
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Link to={`/?grupo=${group.id}`} className="grid place-items-center rounded-2xl bg-card px-4 font-bold ring-1 ring-line" aria-label="Agregar lo mío">
              <Icon name="plus" className="size-5" />
            </Link>
            <button onClick={onPicker} disabled={!group.items.length} className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--accent)] px-4 py-4 font-bold text-[var(--on-accent)] shadow-lg disabled:opacity-50">
              <span className="whitespace-nowrap text-left">Elegir quién retira y pagar</span>
              <span className="whitespace-nowrap tabular-nums">{formatPrice(group.total)}</span>
            </button>
          </div>
        ) : (
          <div className="grid gap-2">
            <Link to={`/?grupo=${group.id}`} className="block w-full rounded-2xl bg-[var(--accent)] py-4 text-center font-bold text-[var(--on-accent)] shadow-lg">
              {myItems.length ? 'Agregar algo más' : 'Elegir lo mío'}
            </Link>
            <p className="text-center text-xs text-muted">Paga todo {host.name}. Lo tuyo: {formatPrice(mine.total)}.</p>
          </div>
        )}
      </Bottom>
    </>
  )
}

function QuienRetira({ group, busy, error, onBack, onCancel, cancelUntil, onDone }: {
  group: GroupOrder; busy: boolean; error: string | null; onBack: () => void; onCancel?: () => void; cancelUntil: string; onDone: (pickerId: string) => void
}) {
  const [pick, setPick] = useState(group.pickerId ?? group.members.find((m) => m.host)!.id)
  const chosen = group.members.find((m) => m.id === pick)!
  const each = group.payMode === 'each'
  const withItems = group.members.filter((m) => group.items.some((i) => i.memberId === m.id))
  const paid = withItems.filter((m) => m.paid)
  const allPaid = paid.length === withItems.length && withItems.length > 0
  return (
    <>
      <header className="flex items-center justify-between px-5 pt-4">
        <button onClick={onBack} className="-ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-muted">
          <Icon name="back" /> Volver
        </button>
        <span className="text-sm text-muted">{group.hostName} · organiza</span>
      </header>
      <main className="flex-1 px-5 pb-36">
        <h1 className="mt-5 titulo text-[1.7rem]">¿Quién lo retira?</h1>
        <div role="radiogroup" aria-label="Quién lo retira" className="mt-5 grid gap-2.5">
          {group.members.map((m, i) => {
            const on = m.id === pick
            return (
              <button
                key={m.id}
                role="radio"
                aria-checked={on}
                onClick={() => setPick(m.id)}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left ring-1 transition ${on ? 'bg-[var(--accent)]/10 ring-2 ring-[var(--accent)]' : 'bg-card ring-line'}`}
              >
                <span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-[var(--accent)]' : 'border-muted/60'}`}>
                  {on && <span className="size-2.5 rounded-full bg-[var(--accent)]" />}
                </span>
                <Avatar name={m.name} i={i} />
                <span className="font-semibold">{m.name}{m.host && <span className="font-normal text-muted"> (vos)</span>}</span>
              </button>
            )
          })}
        </div>
        <p className="mt-4 text-sm text-muted">El pedido sale a nombre de {chosen.name}: es el nombre que aparece en el número y en la tele.</p>

        {each && (
          <div className="mt-5 flex items-center justify-between rounded-2xl bg-card px-4 py-3 ring-1 ring-line">
            <span className="text-sm">Pagaron {paid.length} de {withItems.length}</span>
            <span className="font-bold tabular-nums">{formatPrice(paid.reduce((s, m) => s + m.total, 0))}</span>
          </div>
        )}
        {each && !allPaid && (
          <p className="mt-2 text-sm text-muted">Cuando paguen todos sale para la cocina; si no, a las {hhmm(group.closesAt)} con lo que esté pago.</p>
        )}

        {error && <p role="alert" className={`mt-4 ${ERR}`}>{error}</p>}

        {onCancel && (
          <div className="mt-8 text-center text-sm">
            <button onClick={onCancel} className="font-semibold text-red-400 underline underline-offset-4">Cancelar el pedido de grupo</button>
            <p className="mt-1 text-muted">Hasta las {hhmm(cancelUntil)}, mientras nadie haya pagado · a todos les avisamos</p>
          </div>
        )}
      </main>
      <Bottom>
        {each ? (
          <button onClick={() => onDone(pick)} disabled={busy} className="w-full rounded-2xl bg-[var(--accent)] py-4 font-bold text-[var(--on-accent)] shadow-lg disabled:opacity-60">
            {busy ? 'Guardando…' : allPaid ? `Listo, que lo retire ${chosen.name}` : `Que lo retire ${chosen.name}`}
          </button>
        ) : (
          <button onClick={() => onDone(pick)} disabled={busy || !group.items.length} className="flex w-full items-center justify-between rounded-2xl bg-[#009ee3] px-5 py-4 font-bold text-white shadow-lg disabled:opacity-60">
            <span>{busy ? 'Abriendo…' : 'Pagar todo'}</span>
            <span className="tabular-nums">{formatPrice(group.total)}</span>
          </button>
        )}
      </Bottom>
    </>
  )
}

const ORDER_STATUS: Record<string, string> = {
  paid: 'En preparación',
  ready: '¡Listo!',
  delivered: 'Retirado',
  cancelled: 'Cancelado',
  pending: 'Esperando el pago',
}

function Comprobante({ catalog, group, picker, mine, accountError }: { catalog: Catalog; group: GroupOrder; picker: GroupMember; mine: GroupMember; accountError: string | null }) {
  const mineItems = useMemo(() => group.items.filter((i) => i.memberId === mine.id), [group.items, mine.id])
  const payers = group.members.filter((m) => m.paid)
  const host = group.members.find((m) => m.host)!
  const iAmPicker = picker.id === mine.id
  const status = group.order?.status ?? 'paid'
  // Lo programado entra a la cocina cerca de la hora.
  const soon = Date.parse(group.pickupAt) - Date.now() > 20 * 60_000
  return (
    <main className="flex-1 px-5 pt-6 pb-10">
      <div className="text-center">
        <Brand name={catalog.shop.name} logoUrl={catalog.shop.logoUrl} light sub className="text-[1.35rem]" />
      </div>
      <article className="ticket-edge mt-5 bg-[#f6efe2] px-5 pt-5 pb-8 text-center text-[#1d1a17]" aria-label="Comprobante">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-amber-800">Pedido de grupo · {hhmm(group.pickupAt)}</p>
        <p className="mt-1 font-display text-[5.5rem] leading-none font-extrabold tabular-nums">{group.order?.number ?? '…'}</p>
        <p className="titulo text-xl">{picker.name}</p>
        <p className="text-sm text-[#1d1a17]/60">lo retira{iAmPicker ? ' (vos)' : ''}</p>
        <p className="mt-3 inline-block rounded-full bg-[#1d1a17] px-3 py-1 text-xs font-bold text-[#f6efe2]">
          {status === 'paid' && soon ? `Para las ${hhmm(group.pickupAt)}` : ORDER_STATUS[status] ?? ''}
        </p>
      </article>

      {mine.paid ? (
        <section className="mt-6">
          <h2 className="font-semibold">Lo tuyo</h2>
          <div className="mt-2 rounded-2xl bg-card p-4 ring-1 ring-line">
            {mineItems.map((it) => (
              <p key={it.id} className="flex justify-between gap-3 py-0.5">
                <span>{lineLabel(catalog, it.line)}</span>
                <span className="tabular-nums">{formatPrice(lineTotal(catalog, it.line))}</span>
              </p>
            ))}
            {mine.discounts.map((d) => (
              <p key={d.label} className="flex justify-between gap-3 py-0.5 text-sm font-semibold text-[var(--accent)]">
                <span>{d.label}</span><span className="tabular-nums">− {formatPrice(d.amount)}</span>
              </p>
            ))}
            <p className="mt-2 flex justify-between gap-3 border-t border-line pt-2 font-bold">
              <span>{group.payMode === 'host' && !mine.host ? `Pagó ${host.name}` : 'Pagaste'}</span>
              <span className="tabular-nums">{formatPrice(group.payMode === 'host' && mine.host ? group.total : mine.total)}</span>
            </p>
          </div>
        </section>
      ) : (
        <p className="mt-6 rounded-2xl bg-card px-4 py-3 text-sm text-muted ring-1 ring-line">No pagaste a tiempo, así que lo tuyo no salió en este pedido.</p>
      )}

      <p className="mt-4 flex justify-between text-sm text-muted">
        <span>Total del grupo ({payers.length} {payers.length === 1 ? 'persona' : 'personas'})</span>
        <span className="tabular-nums">{formatPrice(group.total)}</span>
      </p>
      {mine.paid && mine.linked && mine.stamps > 0 && (
        <p className="mt-2 text-sm text-muted">Te sumó {mine.stamps} {mine.stamps === 1 ? 'sello' : 'sellos'}.</p>
      )}
      <CuentaGrupo group={group} mine={mine} error={accountError} />
      {iAmPicker && group.orderId && (
        <Link to={`/pedido/${group.orderId}`} className="mt-6 block rounded-2xl bg-[var(--accent)] py-4 text-center font-bold text-[var(--on-accent)]">
          Ver comprobante del pedido
        </Link>
      )}
      <Link to="/" className="mt-8 block text-center text-sm font-semibold underline underline-offset-4">Volver al menú</Link>
    </main>
  )
}

function Listo({ group, picker, mine, accountError, busy, onPickup }: { group: GroupOrder; picker: GroupMember; mine: GroupMember; accountError: string | null; busy: boolean; onPickup: () => void }) {
  const iAmPicker = picker.id === mine.id
  return (
    <div className="flex flex-1 flex-col bg-[var(--accent)] px-6 pt-14 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-[var(--on-accent)]" role="status" aria-live="polite">
      <p className="titulo text-[3rem] leading-none">¡Listo!</p>
      {iAmPicker ? (
        <p className="mt-3 titulo text-2xl">Pasá a retirarlo</p>
      ) : (
        <div className="mt-4">
          <p className="text-xs font-bold uppercase tracking-widest opacity-70">Lo retira</p>
          <p className="titulo text-[2.2rem] leading-none">{picker.name}</p>
        </div>
      )}
      <div className="mx-auto mt-8 rounded-[2rem] bg-[#1d1a17] px-10 pt-5 pb-7 text-[var(--accent)]">
        <p className="text-xs font-bold uppercase tracking-[.25em] text-[#f6efe2]/70">Número</p>
        <p className="font-display text-[6.5rem] leading-none font-extrabold tabular-nums">{group.order?.number}</p>
      </div>
      <p className="mt-6 text-sm opacity-80">En la tele sale como <strong>{group.order?.number} · {picker.name}</strong>.</p>
      <CuentaGrupo group={group} mine={mine} error={accountError} />
      <div className="mt-auto pt-8">
        {iAmPicker && group.orderId && (
          <Link to={`/pedido/${group.orderId}`} className="mb-3 block text-sm font-bold underline underline-offset-4">Ver comprobante del pedido</Link>
        )}
        {iAmPicker ? (
          <button onClick={onPickup} disabled={busy} className="w-full rounded-2xl bg-[#1d1a17] py-4 font-bold text-[var(--accent)] disabled:opacity-60">Ya lo retiré</button>
        ) : (
          <Link to="/" className="block w-full rounded-2xl bg-[#1d1a17] py-4 font-bold text-[var(--accent)]">Volver al menú</Link>
        )}
      </div>
    </div>
  )
}

function CuentaGrupo({ group, mine, error }: { group: GroupOrder; mine: GroupMember; error: string | null }) {
  const customer = useCustomer()
  if (!mine.paid || mine.linked || mine.stamps < 1 || customer === undefined) return null
  return (
    <div className="mt-5 rounded-2xl bg-card p-4 text-left text-ink ring-1 ring-line">
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : customer ? (
        <p className="text-sm text-muted">Sumando tus sellos…</p>
      ) : (
        <>
          <p className="font-semibold">Sumá {mine.stamps} {mine.stamps === 1 ? 'sello' : 'sellos'} por lo que pediste</p>
          <Link to={`/entrar?volver=${encodeURIComponent(`/grupo/${group.id}`)}`} className="mt-2 inline-block text-sm font-semibold underline underline-offset-4">Entrá o creá tu cuenta</Link>
        </>
      )}
    </div>
  )
}
