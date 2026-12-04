import { accentVars } from '../lib/theme'
import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { store } from '../lib/store'
import type { CartLine, Catalog, Combo, GroupOrder, Preset, PublicOrder } from '../lib/types'
import {
  cartTotal, comboChoices, comboContents, comboOffer, comboSandwichPrice, comboForSandwich, comboProductIds, comboProblem, comboRegularPrice, isExpired, isModified, lineTotal,
  sandwichPrice, validateSandwich,
} from '../lib/pricing'
import { formatPrice, pickupLong } from '../lib/format'
import { A11yToggle, Icon } from '../components/ui'
import { useA11y } from '../lib/a11y'
import Builder from '../components/Builder'
import Brand from '../components/Brand'
import { useConfirm } from '../components/Confirm'
import TimingFields, { type Timing } from '../components/TimingFields'
import Screen from '../components/Screen'
import Select from '../components/Select'
import { useNow, usePolling, useTitle } from '../lib/hooks'
import { useLive } from '../lib/live'
import { isShopOpen, nextOpening, scheduleOf } from '../lib/hours'
import { NAME_KEY, cartKey, groupCartKey, groupMe, lastCartKey, lastOrderKey, saveGroupHost } from '../lib/keys'
import { inShop, markQrVisit, useCustomer } from '../lib/cuenta'
import { bestRewardLine, discountsFor, type CustomerMe, type Discount, type Offer } from '../lib/loyalty'
import Sellos from '../components/Sellos'
import { Toggle } from '../components/ui'

type View =
  | { name: 'welcome' }
  | { name: 'home' }
  | { name: 'builder'; presetId: string | null; optionIds: string[]; editKey: string | null; alsoKeys?: string[] }
  | { name: 'review' }

type SavedCart = { lines: CartLine[]; at: string }

/** "Jamón y queso + Sánguche armado + 2 × Gaseosa" */
function describeLines(catalog: Catalog, lines: CartLine[]) {
  return lines
    .map((l) => {
      if (l.type === 'product') {
        const name = catalog.products.find((p) => p.id === l.productId)?.name ?? 'Producto'
        return l.qty > 1 ? `${l.qty} × ${name}` : name
      }
      if (l.type === 'combo') return catalog.combos.find((c) => c.id === l.comboId)?.name ?? 'Combo'
      return (l.presetId && catalog.presets.find((p) => p.id === l.presetId)?.name) || 'Sánguche armado'
    })
    .join(' + ')
}

/** Separa lo que todavía se puede pedir de lo que se agotó o ya no existe. */
function stillAvailable(catalog: Catalog, lines: CartLine[]) {
  const ok: CartLine[] = []
  const gone: string[] = []
  for (const l of lines) {
    if (l.type === 'product') {
      const p = catalog.products.find((p) => p.id === l.productId)
      if (p?.available) ok.push(l)
      else gone.push(p?.name ?? 'un producto')
    } else if (l.type === 'combo') {
      const c = catalog.combos.find((c) => c.id === l.comboId)
      const ownOk = !l.optionIds?.length || !validateSandwich(catalog.groups, catalog.options, l.optionIds)
      if (c && !comboProblem(catalog, c) && ownOk) ok.push(l)
      else gone.push(c?.name ?? 'un combo')
    } else if (validateSandwich(catalog.groups, catalog.options, l.optionIds)) {
      gone.push((l.presetId && catalog.presets.find((p) => p.id === l.presetId)?.name) || 'un sánguche armado')
    } else ok.push(l)
  }
  return { ok, gone }
}

const read = <T,>(storage: Storage, key: string, fallback: T): T => {
  try { return JSON.parse(storage.getItem(key) ?? '') as T } catch { return fallback }
}
const newKey = () => crypto.randomUUID()

export default function Pedir() {
  const nav = useNavigate()
  // ?grupo=ID → está sumando lo suyo a un pedido de grupo.
  const [params] = useSearchParams()
  const groupId = params.get('grupo')
  const storeKey = groupId ? groupCartKey(groupId) : cartKey()
  const [group, setGroup] = useState<GroupOrder | null>(null)
  const [catalog, setCatalog] = useState<Catalog | null | undefined>(undefined)
  const me = useCustomer()
  // ?qr=1 → lo abrió escaneando el QR del local. Si no, está pidiendo a distancia
  // (solo con cuenta y pagando con Mercado Pago).
  const [remote] = useState(() => {
    if (params.get('qr')) markQrVisit()
    return !inShop()
  })
  // ?premio=1 (desde Mi cuenta): usar el clásico gratis. Si tiene premio, se usa solo (se puede sacar).
  const [useReward, setUseReward] = useState(true)
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '')
  const [cart, setCart] = useState<CartLine[]>(() => read(sessionStorage, storeKey, []))
  // ?revisar=1 → viene de "Cancelar y corregir": directo al carrito.
  const [view, setView] = useState<View>(() =>
    params.get('revisar') && cart.length && name ? { name: 'review' }
      // Si ya puso su nombre otra vez, entra directo; "No soy …" lo deja cambiarlo.
      : name ? { name: 'home' }
      : { name: 'welcome' },
  )
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  // Retirar más tarde (con horario) y forma de pago.
  const [later, setLater] = useState(false)
  const [pickupAt, setPickupAt] = useState<string | null>(null)
  const [payMp, setPayMp] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [active, setActive] = useState<PublicOrder | null>(null)
  const [lastCart, setLastCart] = useState<SavedCart | null>(() => read(localStorage, lastCartKey(), null))
  const [notice, setNotice] = useState<string | null>(null)
  // Con horario automático, la pantalla de "cerrado" se abre sola cuando llega la hora.
  const now = useNow(30_000)
  const [a11y, toggleA11y] = useA11y()
  useEffect(() => {
    store.getPublicCatalog().then(setCatalog).catch(() => setCatalog(null))
    // ¿Tiene un pedido en curso? Lo mostramos arriba para que no lo pierda.
    const last = localStorage.getItem(lastOrderKey())
    if (last)
      store.getOrder(last).then((o) => {
        if (o && ['pending', 'paid', 'ready'].includes(o.status) && !isExpired(o)) setActive(o)
      }).catch(() => {})
  }, [])

  // El menú se actualiza solo cuando el dueño cambia algo en el panel (WebSocket).
  // Si el WebSocket no está, se revisa cada 20 s.
  const reloadCatalog = async () => {
    const c = await store.getPublicCatalog()
    if (c) setCatalog(c)
  }
  const liveMenu = useLive(() => { reloadCatalog().catch(() => {}) }, ['catalog'])
  usePolling(reloadCatalog, liveMenu ? 120_000 : 20_000, [])

  useEffect(() => { sessionStorage.setItem(storeKey, JSON.stringify(cart)) }, [cart, storeKey])
  // Saca el ?qr=1 de la dirección (así, si comparte el link, no cuenta como "en el local").
  useEffect(() => {
    if (!params.get('qr') && !params.get('premio')) return
    const u = new URL(location.href)
    u.searchParams.delete('qr')
    u.searchParams.delete('premio')
    history.replaceState(history.state, '', u.pathname + u.search)
  }, [params])
  // Con cuenta: el nombre es el de la cuenta, sin preguntar.
  useEffect(() => {
    if (!me || groupId) return
    setName((n) => n || me.name)
    setView((v) => (v.name === 'welcome' ? { name: 'home' } : v))
  }, [me, groupId])
  useEffect(() => {
    if (groupId) store.getGroup(groupId).then(setGroup).catch(() => {})
  }, [groupId])

  /** Arma un pedido de grupo y va a la página para compartir el link. */
  async function createGroup() {
    setError(null)
    try {
      const g = await store.createGroup(name)
      saveGroupHost(g.id, g.hostToken)
      nav(`/grupo/${g.id}`)
    } catch (e) {
      setNotice((e as Error).message)
    }
  }
  // El armado pone su propio título (paso actual).
  useTitle(catalog && view.name !== 'builder' ? (view.name === 'review' ? `Tu pedido · ${catalog.shop.name}` : catalog.shop.name) : null)
  useEffect(() => { window.scrollTo(0, 0) }, [view.name])

  if (catalog === undefined) return <div className="grid min-h-dvh place-items-center text-muted">Cargando…</div>
  if (catalog === null)
    return (
      <Centered>
        <p className="font-display text-3xl font-bold">No encontramos este local</p>
        <p className="mt-2 text-muted">Revisá el QR o preguntá en la caja.</p>
      </Centered>
    )

  const { shop } = catalog
  const accent = accentVars(shop.accent)

  const open = isShopOpen(shop, now)
  // Para más tarde hace falta Mercado Pago (se paga en el momento).
  const canLater = !groupId && !shop.setupPending && !!shop.scheduling?.enabled && !!shop.mercadoPago
  // Si vino a sumarse a un grupo, puede aunque esté cerrado (el grupo se paga y se retira más tarde).
  if (!open && !later && !(groupId && shop.mercadoPago)) {
    const opens = scheduleOf(shop).auto ? nextOpening(scheduleOf(shop), now) : null
    return (
      <div style={accent} className="deli-bg text-cream">
        <Centered>
          <Brand name={shop.name} logoUrl={shop.logoUrl} light sub className="text-[2.6rem]" />
          <p className="mt-6 text-sm font-semibold uppercase tracking-widest text-[var(--accent)]">Cerrado</p>
          {opens && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 text-lg font-bold text-[var(--on-accent)]">
               Abrimos {opens}
            </p>
          )}
          <p className="mt-3 text-lg text-cream">
            {canLater ? 'Pero podés pedir ahora y retirarlo más tarde.' : opens ? 'Volvé a esta página a esa hora y pedí desde acá.' : 'En este momento no estamos tomando pedidos.'}
          </p>
          {canLater && (
            <button
              onClick={() => { setLater(true); setPayMp(true) }}
              className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-cream px-6 py-4 text-lg font-bold text-deli shadow-xl active:scale-[.98]"
            >
              Pedir para retirar más tarde
            </button>
          )}
        </Centered>
      </div>
    )
  }

  const total = cartTotal(catalog, cart)
  const count = cart.reduce((n, l) => n + (l.type === 'product' ? l.qty : 1), 0)

  /** `alsoKeys`: las otras líneas iguales (cantidad > 1): se cambian todas juntas. */
  function addSandwich(presetId: string | null, optionIds: string[], editKey: string | null, alsoKeys: string[] = []) {
    const keys = new Set(editKey ? [editKey, ...alsoKeys] : [])
    const editing = editKey ? cart.find((l) => l.key === editKey) : null
    if (editing?.type === 'combo' && catalog) {
      for (const l of cart) if (keys.has(l.key) && l.type === 'combo') changeComboSandwich(l, presetId, optionIds)
      setView({ name: 'review' })
      return
    }
    setCart((c) =>
      editKey
        ? c.map((l) => (keys.has(l.key) ? { type: 'sandwich', key: l.key, presetId, optionIds, ...(l.who ? { who: l.who } : {}) } : l))
        : [...c, { type: 'sandwich', key: newKey(), presetId, optionIds }],
    )
    setView(editKey ? { name: 'review' } : { name: 'home' })
  }

  /**
   * Cambiar el sánguche de un combo. Si vale lo mismo que el del combo, queda en el combo; si vale
   * lo de otro combo (ej. lo hizo premium), pasa a ese; si no entra en ninguno, quedan el
   * sánguche y la bebida por separado.
   */
  function changeComboSandwich(line: Extract<CartLine, { type: 'combo' }>, presetId: string | null, optionIds: string[]) {
    if (!catalog) return
    const current = catalog.combos.find((c) => c.id === line.comboId)
    const price = sandwichPrice(catalog, optionIds)
    // Si cambió el de la casa, deja de llamarse así (en la cocina figura como "Sánguche armado").
    const base = presetId ? catalog.presets.find((p) => p.id === presetId) : null
    if (base && isModified(base.optionIds, optionIds)) presetId = null
    const target = current && comboSandwichPrice(catalog, current) === price ? current : comboForSandwich(catalog, optionIds)
    const who = line.who ? { who: line.who } : {}
    if (target) {
      // La bebida elegida se mantiene si también va en el combo nuevo.
      const keep = line.productIds?.every((id, i) => target.productIds[i] && comboChoices(catalog, target.productIds[i]).some((p) => p.id === id))
      setCart((c) => c.map((l) => (l.key === line.key
        ? { type: 'combo', key: l.key, comboId: target.id, presetId, optionIds, ...(keep && line.productIds ? { productIds: line.productIds } : {}), ...who }
        : l)))
      setNotice(target.id !== current?.id ? `Ese sánguche es de otro precio: lo pasamos a ${target.name} (${formatPrice(target.price)}).` : null)
      return
    }
    const drinks = current ? comboProductIds(catalog, current, line.productIds) : []
    setCart((c) => c.flatMap((l): CartLine[] => (l.key === line.key
      ? [
          { type: 'sandwich', key: l.key, presetId, optionIds, ...who },
          ...drinks.map((productId): CartLine => ({ type: 'product', key: newKey(), productId, qty: 1, ...who })),
        ]
      : [l])))
    setNotice('Ese sánguche no entra en ningún combo: quedaron el sánguche y la bebida por separado.')
  }

  function addCombo(c: Combo) {
    setCart((cart) => [...cart, { type: 'combo', key: newKey(), comboId: c.id }])
  }

  function setProductQty(productId: string, qty: number) {
    setCart((c) => {
      const existing = c.find((l) => l.type === 'product' && l.productId === productId)
      if (qty <= 0) return c.filter((l) => l !== existing)
      if (existing) return c.map((l) => (l === existing ? { ...l, qty } : l))
      return [...c, { type: 'product', key: newKey(), productId, qty }]
    })
  }

  function repeatLast() {
    if (!lastCart || !catalog) return
    const { ok, gone } = stillAvailable(catalog, lastCart.lines)
    if (!ok.length) {
      setNotice('Lo que pediste la última vez hoy no está disponible.')
      return
    }
    setCart((c) => {
      const next = [...c]
      for (const l of ok) {
        // Si la bebida ya estaba en el carrito, sumamos la cantidad.
        const i = l.type === 'product' ? next.findIndex((x) => x.type === 'product' && x.productId === l.productId) : -1
        const same = next[i]
        if (i >= 0 && same.type === 'product' && l.type === 'product') next[i] = { ...same, qty: Math.min(20, same.qty + l.qty) }
        else next.push({ ...l, key: newKey() })
      }
      return next
    })
    setNotice(gone.length ? `Hoy no hay ${gone.join(', ')}, así que lo sacamos.` : null)
    setView({ name: 'review' })
  }

  /** El premio va en el sánguche donde más descuenta. */
  function withReward(lines: CartLine[]): CartLine[] {
    if (!catalog || !me?.rewards || !useReward || groupId) return lines
    const best = bestRewardLine(catalog, lines)
    return lines.map((l) => (l.type !== 'product' && l === best ? { ...l, reward: true } : l))
  }

  async function confirm() {
    setError(null)
    if (remote && !me && !groupId) {
      nav('/entrar?volver=/%3Frevisar%3D1')
      return
    }
    setSending(true)
    if (groupId) {
      // Pedido de grupo: lo mío se suma al grupo; el organizador envía todo junto.
      try {
        await store.addToGroup(groupId, { memberId: groupMe(groupId).memberId, who: name.trim(), lines: cart })
        setCart([])
        sessionStorage.removeItem(storeKey)
        nav(`/grupo/${groupId}`)
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setSending(false)
      }
      return
    }
    if (later && !pickupAt) {
      setSending(false)
      return setError('Elegí a qué hora lo pasás a buscar.')
    }
    try {
      const id = await store.createOrder({ customerName: name, note, lines: withReward(cart), pickupAt: later ? pickupAt : null, remote: remote && !groupId })
      localStorage.setItem(lastOrderKey(), id)
      const saved: SavedCart = { lines: cart, at: new Date().toISOString() }
      localStorage.setItem(lastCartKey(), JSON.stringify(saved))
      setLastCart(saved)
      setCart([])
      // Para más tarde (o si eligió pagar ya): directo a Mercado Pago.
      if (later || payMp || remote) {
        try {
          const { url } = await store.startMpCheckout(id)
          location.href = url
          return
        } catch {
          // Si Mercado Pago no responde, el comprobante le deja reintentar.
        }
      }
      nav(`/pedido/${id}`)
    } catch (e) {
      setError((e as Error).message)
      // El catálogo pudo haber cambiado (algo se agotó): lo recargamos.
      store.getPublicCatalog().then((c) => c && setCatalog(c)).catch(() => {})
    } finally {
      setSending(false)
    }
  }

  // Editando el sánguche de un combo: avisar de qué precio tiene que ser.
  const editingLine = view.name === 'builder' && view.editKey ? cart.find((l) => l.key === view.editKey) : null
  const editingCombo = editingLine?.type === 'combo' ? catalog.combos.find((c) => c.id === editingLine.comboId) : null
  const editingTier = editingCombo ? comboSandwichPrice(catalog, editingCombo) : null
  const comboNote = editingCombo && editingTier != null
    ? `${editingCombo.name}: elegí un sánguche de ${formatPrice(editingTier)}. Si queda de otro precio, pasa al combo que corresponda.`
    : undefined

  return (
    <div style={accent} className="mx-auto min-h-dvh max-w-md bg-paper">
      {view.name === 'welcome' && (
        <Welcome
          catalog={catalog}
          name={name}
          active={active}
          a11y={a11y}
          onA11y={toggleA11y}
          groupHost={groupId ? group?.hostName ?? '…' : null}
          remote={remote}
          onStart={(n) => {
            setName(n)
            localStorage.setItem(NAME_KEY, n)
            setView({ name: 'home' })
          }}
        />
      )}

      {view.name === 'home' && (
        <Home
          catalog={catalog}
          name={name}
          cart={cart}
          active={active}
          onBuild={(preset) =>
            setView({ name: 'builder', presetId: preset?.id ?? null, optionIds: preset?.optionIds ?? [], editKey: null })
          }
          onAddPreset={(p) => addSandwich(p.id, p.optionIds, null)}
          onAddPresetCombo={(p, combo, productId) => {
            const productIds = comboProductIds(catalog, combo)
            productIds[0] = productId
            setCart((c) => [...c, { type: 'combo', key: newKey(), comboId: combo.id, presetId: p.id, optionIds: p.optionIds, productIds }])
          }}
          onAddCombo={addCombo}
          onProductQty={setProductQty}
          onRename={() => {
            setName('')
            localStorage.removeItem(NAME_KEY)
            setView({ name: 'welcome' })
          }}
          a11y={a11y}
          onA11y={toggleA11y}
          me={groupId ? null : me ?? null}
          group={groupId ? { id: groupId, host: group?.hostName ?? '…' } : null}
          onCreateGroup={createGroup}
          repeat={(() => {
            if (!lastCart) return null
            const { ok } = stillAvailable(catalog, lastCart.lines)
            return ok.length ? { summary: describeLines(catalog, ok), total: cartTotal(catalog, ok) } : null
          })()}
          onRepeat={repeatLast}
        />
      )}

      {view.name === 'builder' && (
        <Builder
          catalog={catalog}
          initial={view}
          onCancel={() => setView(view.editKey ? { name: 'review' } : { name: 'home' })}
          onDone={(ids, presetId) => addSandwich(presetId, ids, view.editKey, view.alsoKeys)}
          note={comboNote}
        />
      )}

      {view.name === 'review' && (
        <Review
          catalog={catalog}
          cart={cart}
          name={name}
          note={note}
          error={error}
          sending={sending}
          notice={notice}
          onName={(n) => { setName(n); localStorage.setItem(NAME_KEY, n) }}
          onNote={setNote}
          onBack={() => { setNotice(null); setView({ name: 'home' }) }}
          onEdit={(l, also) => setView({ name: 'builder', presetId: l.presetId, optionIds: l.optionIds, editKey: l.key, alsoKeys: also })}
          onEditCombo={(l, also) => {
            const c = catalog.combos.find((x) => x.id === l.comboId)
            const preset = c ? catalog.presets.find((p) => p.id === c.presetId) : null
            setView({
              name: 'builder',
              presetId: l.optionIds?.length ? l.presetId ?? null : preset?.id ?? null,
              optionIds: l.optionIds?.length ? l.optionIds : preset?.optionIds ?? [],
              editKey: l.key,
              alsoKeys: also,
            })
          }}
          onRemove={(key) => setCart((c) => c.filter((l) => l.key !== key))}
          onRestore={(l, i) => setCart((c) => (c.some((x) => x.key === l.key) ? c : [...c.slice(0, Math.max(0, i)), l, ...c.slice(Math.max(0, i))]))}
          onRepeat={(l) => setCart((c) => {
            const i = c.findIndex((x) => x.key === l.key)
            return [...c.slice(0, i + 1), { ...l, key: newKey() }, ...c.slice(i + 1)]
          })}
          onToCombo={(l, combo) => setCart((c) => c.map((x) => (x.key === l.key
            ? { type: 'combo', key: x.key, comboId: combo.id, presetId: l.presetId, optionIds: l.optionIds, ...(l.who ? { who: l.who } : {}) }
            : x)))}
          onComboDrink={(key, slot, productId) => setCart((c) => c.map((x) => {
            if (x.key !== key || x.type !== 'combo') return x
            const combo = catalog.combos.find((k) => k.id === x.comboId)
            if (!combo) return x
            const productIds = comboProductIds(catalog, combo, x.productIds)
            productIds[slot] = productId
            return { ...x, productIds }
          }))}
          onFromCombo={(l) => setCart((c) => c.map((x) => (x.key === l.key && l.optionIds?.length
            ? { type: 'sandwich', key: x.key, presetId: l.presetId ?? null, optionIds: l.optionIds, ...(l.who ? { who: l.who } : {}) }
            : x)))}
          onClear={() => { setCart([]); setNotice(null); setError(null); setView({ name: 'home' }) }}
          onProductQty={setProductQty}
          onConfirm={confirm}
          inGroup={!!groupId}
          account={groupId ? null : {
            me: me ?? null,
            remote,
            useReward,
            setUseReward,
            discounts: (() => {
              const lines = withReward(cart)
              const best = (me?.offers ?? []).filter((o) => o.percent > 0).sort((a, b) => b.percent - a.percent)[0]
              return discountsFor(catalog, lines, cartTotal(catalog, cart), { reward: lines.some((l) => l.type !== 'product' && l.reward), percent: me ? best?.percent ?? 0 : 0, promoTitle: best?.title })
            })(),
          }}
          timing={groupId ? null : {
            open, canLater, later, pickupAt, payMp, mp: !!shop.mercadoPago, remote,
            setLater: (v) => { setLater(v); if (v) setPayMp(true); setError(null) },
            setPickupAt: (v) => { setPickupAt(v); setError(null) },
            setPayMp,
          }}
        />
      )}

      {view.name === 'home' && count > 0 && (
        <BottomBar>
          <button
            onClick={() => setView({ name: 'review' })}
            className="flex w-full items-center justify-between rounded-2xl bg-primary px-5 py-4 text-on-primary shadow-lg active:scale-[.99]"
          >
            <span className="flex items-center gap-2 font-semibold">
              <span className="grid size-6 place-items-center rounded-full bg-[var(--accent)] text-xs font-bold tabular-nums">{count}</span>
              Ver pedido
            </span>
            <span className="font-semibold tabular-nums">{formatPrice(total)}</span>
          </button>
        </BottomBar>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------

function Welcome({ catalog, name, active, onStart, a11y, onA11y, groupHost, remote }: {
  catalog: Catalog; name: string; active: PublicOrder | null; onStart: (name: string) => void; a11y: boolean; onA11y: () => void
  groupHost: string | null
  remote: boolean
}) {
  const [value, setValue] = useState(name)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n = value.trim()
    if (n) onStart(n)
  }
  return (
    <form onSubmit={submit} className="deli-bg relative flex min-h-dvh flex-col pt-14">
      <div className="absolute top-4 right-4"><A11yToggle on={a11y} onToggle={onA11y} tone="dark" /></div>
      <div className="px-6 text-cream">
    
        <h1 className="mt-3"><Brand name={catalog.shop.name} logoUrl={catalog.shop.logoUrl} light sub className="text-[2.6rem]" /></h1>
        {catalog.shop.address && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-cream">
            {catalog.shop.address}</p>
        )}
      </div>

      {active && <div className="px-6"><ActiveBanner order={active} /></div>}

      <div className="mt-auto rounded-t-[2rem] bg-card px-6 pt-7 pb-[max(2rem,env(safe-area-inset-bottom))] text-ink shadow-[0_-12px_40px_rgb(0_0_0/.35)]">
        <label htmlFor="nombre" className="titulo text-xl">¿Cómo te llamás?</label>
        <p className="mt-1 text-muted">Con este nombre te llamamos cuando esté listo.</p>
        <input
          id="nombre"
          value={value}
          onChange={(e) => setValue(e.target.value.slice(0, 40))}
          autoComplete="given-name"
          autoCapitalize="words"
          enterKeyHint="go"
          placeholder="Tu nombre"
          className="mt-4 w-full rounded-2xl border-2 border-line bg-card px-4 py-4 text-xl font-semibold outline-none focus:border-ink/50 focus:bg-card focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-ink)_8%,transparent)]"
        />
        <button
          type="submit"
          disabled={!value.trim()}
          className="mt-3 w-full rounded-2xl bg-[var(--accent)] py-4 text-lg font-bold text-[var(--on-accent)] transition disabled:opacity-40"
        >
          Empezar
        </button>
        {!groupHost && (
          <p className="mt-4 text-center text-sm text-muted">
            {remote ? '¿Pedís desde afuera del local? ' : '¿Tenés cuenta? '}
            <Link to="/entrar?volver=/" className="font-semibold text-ink underline underline-offset-4">Entrá con tu mail</Link>
          </p>
        )}
      </div>
    </form>
  )
}

function ActiveBanner({ order }: { order: PublicOrder }) {
  const label = order.status === 'ready' ? '¡Está listo!' : order.status === 'paid' ? 'En preparación' : 'Falta pagar en caja'
  return (
    <Link
      to={`/pedido/${order.id}`}
      className="mt-6 flex items-center justify-between gap-3 rounded-2xl bg-primary px-4 py-3 text-on-primary"
    >
      <Icon name="receipt" className="size-6 shrink-0 opacity-70" />
      <span className="mr-auto">
        <span className="block text-xs opacity-60">Tu pedido #{order.number}</span>
        <span className="font-semibold">{label}</span>
      </span>
      <span className="text-sm font-semibold underline underline-offset-4">Ver comprobante</span>
    </Link>
  )
}

// ---------------------------------------------------------------------------

function Home({ catalog, name, cart, active, repeat, onRepeat, onBuild, onAddPreset, onAddPresetCombo, onAddCombo, onProductQty, onRename, a11y, onA11y, group, onCreateGroup, me }: {
  catalog: Catalog
  me: CustomerMe | null
  group: { id: string; host: string } | null
  onCreateGroup: () => void
  a11y: boolean
  onA11y: () => void
  repeat: { summary: string; total: number } | null
  onRepeat: () => void
  name: string
  cart: CartLine[]
  active: PublicOrder | null
  onBuild: (preset: Preset | null) => void
  onAddPreset: (p: Preset) => void
  onAddPresetCombo: (p: Preset, c: Combo, productId: string) => void
  onAddCombo: (c: Combo) => void
  onProductQty: (productId: string, qty: number) => void
  onRename: () => void
}) {
  const [added, setAdded] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Preset | null>(null)
  const optionById = useMemo(() => new Map(catalog.options.map((o) => [o.id, o])), [catalog])
  const presetOk = (p: Preset) =>
    p.optionIds.every((id) => optionById.get(id)?.available) && !validateSandwich(catalog.groups, catalog.options, p.optionIds)
  const presets = catalog.presets.filter((p) => p.available)
  const combos = catalog.combos.filter((c) => c.available && catalog.presets.some((p) => p.id === c.presetId))
  const products = catalog.products.filter((p) => p.available)
  // Combos, Sánguches y Bebidas: tres pestañas (solo las que tienen algo).
  const tabs = ([
    { id: 'combos', label: 'Combos', count: combos.length },
    { id: 'sang', label: 'Sánguches', count: presets.length },
    { id: 'beb', label: 'Bebidas', count: products.length },
  ] as const).filter((t) => t.count > 0)
  const [tabPick, setTab] = useState<'combos' | 'sang' | 'beb'>('combos')
  const tab = tabs.some((t) => t.id === tabPick) ? tabPick : tabs[0]?.id

  // "pan, fiambre, queso y toppings": sale de los pasos que cargó el dueño.
  const stepNames = catalog.groups
    .filter((g) => catalog.options.some((o) => o.groupId === g.id && o.available))
    .map((g) => g.name.toLowerCase())

  // "Desde $X": lo más barato que se puede armar.
  const minPrice = sandwichPrice(
    catalog,
    catalog.groups.flatMap((g) =>
      catalog.options
        .filter((o) => o.groupId === g.id && o.available)
        .sort((a, b) => a.price - b.price)
        .slice(0, g.minSelect)
        .map((o) => o.id),
    ),
  )
  // ¿Se puede armar algo hoy? (cada paso obligatorio tiene alguna opción disponible)
  const canBuild = catalog.groups.every(
    (g) => g.minSelect === 0 || catalog.options.filter((o) => o.groupId === g.id && o.available).length >= g.minSelect,
  )

  useEffect(() => {
    if (!added) return
    const t = setTimeout(() => setAdded(null), 1400)
    return () => clearTimeout(t)
  }, [added])

  return (
    <div className={`px-5 ${cart.length ? 'pb-28' : 'pb-8'}`}>
      <div className="deli-bg -mx-5 rounded-b-[2rem] px-5 pt-6 pb-7 text-cream">
        <div className="flex items-center justify-between gap-3">
          <Brand name={catalog.shop.name} logoUrl={catalog.shop.logoUrl} light className="text-xl" />
          <A11yToggle on={a11y} onToggle={onA11y} tone="dark" />
        </div>
        <h1 className="mt-5 titulo text-[1.7rem]">Hola, {name}</h1>
        <p className="mt-1 text-cream/65">
          ¿Qué te armamos hoy? · {me
            ? <Link to="/cuenta" className="underline underline-offset-4">Mi cuenta</Link>
            : <button onClick={onRename} className="underline underline-offset-4">No soy {name}</button>}
        </p>
      </div>

      {me && <AccountStrip me={me} />}

      {group && (
        <Link
          to={`/grupo/${group.id}`}
          className="mt-4 flex items-center gap-3 rounded-2xl bg-primary px-4 py-3 text-on-primary"
        >
          <Icon name="group" className="size-5 shrink-0" />
          <span className="min-w-0 flex-1 text-sm leading-tight">
            Estás sumando lo tuyo al <strong>pedido de grupo de {group.host}</strong>
          </span>
          <span className="shrink-0 text-sm font-semibold underline underline-offset-4">Ver grupo</span>
        </Link>
      )}

      {active && <ActiveBanner order={active} />}

      {repeat && (
        <button
          onClick={onRepeat}
          aria-label={`Repetir mi último pedido: ${repeat.summary}`}
          className="mt-6 flex w-full items-center gap-2.5 rounded-full bg-card py-2.5 pr-4 pl-2.5 text-left ring-1 ring-line active:scale-[.99]"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]">
            <Icon name="repeat" className="size-4" strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">Lo mismo que la otra vez</span>
          <span className="shrink-0 text-sm font-semibold tabular-nums">{formatPrice(repeat.total)}</span>
        </button>
      )}

      {canBuild ? (
        <button
          onClick={() => onBuild(null)}
          className="mt-5 block w-full rounded-3xl bg-[var(--accent)] px-5 pt-6 pb-5 text-center text-[var(--on-accent)] active:scale-[.99]"
        >
          <SandwichArt className="mx-auto w-36" />
          <span className="mt-3 block titulo text-[1.7rem] leading-tight">Armalo a tu gusto</span>
          {stepNames.length > 0 && (
            <span className="mt-1 block text-sm font-medium opacity-75">
              Elegís {stepNames.length > 1 ? `${stepNames.slice(0, -1).join(', ')} y ${stepNames.at(-1)}` : stepNames[0]}
            </span>
          )}
          <span className="mt-4 block rounded-2xl bg-[var(--on-accent)] py-3.5 text-base font-bold text-[var(--accent)]">
            Empezar desde {formatPrice(minPrice)}
          </span>
        </button>
      ) : (
        <p className="mt-5 rounded-2xl bg-card p-4 text-sm text-muted ring-1 ring-line">
          Hoy no se puede armar un sánguche: falta algún ingrediente obligatorio. Preguntá en la caja.
        </p>
      )}

      {presets.length > 0 && (
        <section className="mt-7">
          <h2 className="rotulo">Los más pedidos</h2>
          <ul className="-mx-5 mt-3 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {presets.map((p) => {
              const ok = presetOk(p)
              return (
                <li key={p.id} className="w-36 shrink-0 snap-start">
                  <button onClick={() => setSheet(p)} disabled={!ok} className="block w-full text-left disabled:opacity-40">
                    <span className="relative block">
                      <ItemArt kind="sandwich" seed={p.id} className="h-28 rounded-2xl" />
                      <span className="absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] shadow-lg">
                        <Icon name="plus" className="size-4" strokeWidth={2.4} />
                      </span>
                    </span>
                    <span className="mt-2 block truncate text-sm font-semibold">{p.name}</span>
                    <span className="block text-sm tabular-nums text-muted">{formatPrice(sandwichPrice(catalog, p.optionIds))}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {tabs.length > 0 && (
        <section className="mt-6">
          <div role="tablist" aria-label="Menú" className="sticky top-0 z-10 -mx-5 flex gap-1 border-b border-line bg-paper/95 px-5 backdrop-blur">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 border-b-[3px] py-3.5 font-semibold transition ${tab === t.id ? 'border-[var(--accent)] text-ink' : 'border-transparent text-muted'}`}
              >
                {t.label}
                <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold ${tab === t.id ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-card text-muted'}`}>{t.count}</span>
              </button>
            ))}
          </div>

          <ul role="tabpanel" className="divide-y divide-line">
            {tab === 'combos' && combos.map((c) => {
              const problem = comboProblem(catalog, c)
              const regular = comboRegularPrice(catalog, c)
              return (
                <li key={c.id}>
                  <MenuRow
                    title={c.name}
                    text={comboOffer(catalog, c).join(' + ')}
                    price={c.price}
                    before={regular > c.price ? regular : null}
                    warn={problem}
                    art={<ItemArt kind="combo" seed={c.id} className="size-24 rounded-2xl" />}
                    added={added === c.id}
                    disabled={!!problem}
                    onAdd={() => { onAddCombo(c); setAdded(c.id) }}
                  />
                </li>
              )
            })}
            {tab === 'sang' && presets.map((p) => {
              const missing = p.optionIds.map((id) => optionById.get(id)).filter((o) => !o || !o.available)
              const premium = p.optionIds.some((id) => (optionById.get(id)?.price ?? 0) > 0)
              return (
                <li key={p.id}>
                  <MenuRow
                    title={p.name}
                    tag={premium ? 'Premium' : null}
                    text={p.description}
                    price={sandwichPrice(catalog, p.optionIds)}
                    warn={missing.length ? `Hoy no hay ${missing.map((o) => o?.name ?? 'un ingrediente').join(', ')}. Podés modificarlo.` : null}
                    art={<ItemArt kind="sandwich" seed={p.id} className="size-24 rounded-2xl" />}
                    added={added === p.id}
                    disabled={!presetOk(p)}
                    onOpen={() => (presetOk(p) ? setSheet(p) : onBuild(p))}
                    onAdd={() => { onAddPreset(p); setAdded(p.id) }}
                  />
                </li>
              )
            })}
            {tab === 'beb' && products.map((p) => {
              const line = cart.find((l) => l.type === 'product' && l.productId === p.id)
              const n = line?.type === 'product' ? line.qty : 0
              return (
                <li key={p.id} className="flex items-center gap-4 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-lg font-bold leading-tight">{p.name}</p>
                    <p className="mt-1.5 font-semibold tabular-nums">{formatPrice(p.price)}</p>
                  </div>
                  <div className="relative">
                    <ItemArt kind="drink" seed={p.id} className="size-24 rounded-2xl" />
                    <span className="absolute -right-2 -bottom-2">
                      {n > 0
                        ? <Qty value={n} onChange={(v) => onProductQty(p.id, v)} label={p.name} />
                        : <RoundAdd added={false} disabled={false} label={`Agregar ${p.name}`} onClick={() => onProductQty(p.id, 1)} />}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {sheet && (
        <PresetSheet
          catalog={catalog}
          preset={sheet}
          onClose={() => setSheet(null)}
          onCustomize={() => { setSheet(null); onBuild(sheet) }}
          onAdd={(qty, combo, productId) => {
            for (let i = 0; i < qty; i++) {
              if (combo && productId) onAddPresetCombo(sheet, combo, productId)
              else onAddPreset(sheet)
            }
            setAdded(sheet.id)
            setSheet(null)
          }}
        />
      )}

      {!group && (
        <section className="mt-9 rounded-3xl bg-card p-5 ring-1 ring-line" aria-labelledby="grupo">
          <div className="flex items-start gap-3">
            <div>
              <h2 id="grupo" className="titulo text-lg">¿Piden varios?</h2>
              <p className="mt-1 text-sm text-muted">
                ¿Pide la oficina? Pasás un link, cada uno suma lo suyo desde su celu, vos pagás todo y va uno a retirar.
              </p>
            </div>
          </div>
          <button onClick={onCreateGroup} className="mt-4 w-full rounded-2xl bg-primary py-3.5 font-bold text-on-primary active:scale-[.99]">
            Armar pedido de grupo
          </button>
        </section>
      )}

      

    </div>
  )
}

// ---------------------------------------------------------------------------

function Review({ catalog, cart, name, note, error, sending, notice, onName, onNote, onBack, onEdit, onEditCombo, onRemove, onRestore, onRepeat, onToCombo, onComboDrink, onFromCombo, onClear, onProductQty, onConfirm, inGroup, timing, account }: {
  catalog: Catalog
  /** Cuenta del cliente: premio, promo y si pide a distancia. null en los pedidos de grupo. */
  account: { me: CustomerMe | null; remote: boolean; useReward: boolean; setUseReward: (v: boolean) => void; discounts: Discount[] } | null
  inGroup: boolean
  timing: Timing | null
  cart: CartLine[]
  name: string
  note: string
  error: string | null
  sending: boolean
  notice: string | null
  onName: (n: string) => void
  onNote: (n: string) => void
  onBack: () => void
  /** `also`: las otras líneas iguales, que se cambian junto con esta. */
  onEdit: (l: Extract<CartLine, { type: 'sandwich' }>, also: string[]) => void
  /** Cambiar el sánguche de un combo (de su mismo precio). */
  onEditCombo: (l: Extract<CartLine, { type: 'combo' }>, also: string[]) => void
  onRemove: (key: string) => void
  /** Vuelve a poner una línea que se sacó (Deshacer). */
  onRestore: (l: CartLine, index: number) => void
  /** Agrega otro igual, justo debajo. */
  onRepeat: (l: CartLine) => void
  /** Pasa un sánguche armado al combo de su mismo precio (le suma la bebida). */
  onToCombo: (l: Extract<CartLine, { type: 'sandwich' }>, combo: Combo) => void
  /** Cambia la bebida de un combo (slot = qué acompañamiento). */
  onComboDrink: (key: string, slot: number, productId: string) => void
  /** Vuelve a dejar el sánguche solo, sin el combo. */
  onFromCombo: (l: Extract<CartLine, { type: 'combo' }>) => void
  onClear: () => void
  onProductQty: (productId: string, qty: number) => void
  onConfirm: () => void
}) {
  const ask = useConfirm()
  const clear = async () => {
    const ok = await ask({
      title: '¿Vaciar el pedido?',
      message: 'Se saca todo lo que agregaste. Tu nombre queda guardado.',
      confirmLabel: 'Vaciar',
      cancelLabel: 'Volver',
      danger: true,
    })
    if (ok) onClear()
  }
  const optionById = new Map(catalog.options.map((o) => [o.id, o]))
  const total = cartTotal(catalog, cart)
  // Quitar con "Deshacer" (sin preguntar).
  const [removed, setRemoved] = useState<{ lines: { line: CartLine; index: number }[]; label: string } | null>(null)
  useEffect(() => {
    if (!removed) return
    const t = setTimeout(() => setRemoved(null), 6000)
    return () => clearTimeout(t)
  }, [removed])
  const labelOf = (l: CartLine) =>
    l.type === 'combo' ? catalog.combos.find((c) => c.id === l.comboId)?.name ?? 'el combo'
      : l.type === 'sandwich' ? (l.presetId && catalog.presets.find((p) => p.id === l.presetId)?.name) || 'el sánguche armado'
        : 'la bebida'
  /** Quita todas las líneas de un renglón (se pueden recuperar con "Deshacer"). */
  const removeAll = (ls: CartLine[]) => {
    setRemoved({ lines: ls.map((l) => ({ line: l, index: cart.findIndex((x) => x.key === l.key) })), label: labelOf(ls[0]) })
    ls.forEach((l) => onRemove(l.key))
  }
  const undo = () => {
    if (removed) [...removed.lines].sort((a, b) => a.index - b.index).forEach(({ line, index }) => onRestore(line, index))
    setRemoved(null)
  }
  const groups = groupLines(cart)
  const viaMp = !!timing && (timing.later || timing.payMp || !!account?.remote)
  const off = (account?.discounts ?? []).reduce((s, d) => s + d.amount, 0)
  const toPay = Math.max(0, total - off)
  const needsLogin = !!account?.remote && !account.me
  // Sellos que suma: cada sánguche (un combo, uno), menos el que usa el premio.
  const usesReward = !!account?.me?.rewards && account.useReward && !!bestRewardLine(catalog, cart)
  const stamps = cart.filter((l) => l.type !== 'product').length - (usesReward ? 1 : 0)
  const pickupText = timing?.later && timing.pickupAt ? pickupLong(timing.pickupAt) : null

  return (
    <Screen
      top={
        <header className="px-5 pt-4 pb-2">
          <div className="flex items-center justify-between gap-3">
            <button onClick={onBack} className="-ml-2 rounded-lg px-2 py-1 text-sm font-semibold text-muted">
              <span className="inline-flex items-center gap-1"><Icon name="back" /> Seguir agregando</span>
            </button>
            {cart.length > 0 && (
              <button onClick={clear} className="-mr-2 rounded-lg px-2 py-1 text-sm font-semibold text-muted underline underline-offset-4">
                Vaciar
              </button>
            )}
          </div>
          <h1 className="mt-1 titulo text-[1.6rem]">Tu pedido</h1>
        </header>
      }
      bottom={
        <>
          {error && <p role="alert" className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{error}</p>}
          <button
            onClick={onConfirm}
            disabled={sending || cart.length === 0 || !name.trim()}
            className={`flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 font-bold transition disabled:opacity-40 ${
              viaMp && !inGroup && !needsLogin ? 'bg-[#009ee3] text-white' : 'bg-[var(--accent)] text-[var(--on-accent)]'
            }`}
          >
            <span className="whitespace-nowrap">{sending ? 'Enviando…' : inGroup ? 'Sumar al grupo' : needsLogin ? 'Entrar con mi cuenta' : viaMp ? 'Pagar con Mercado Pago' : 'Confirmar pedido'}</span>
            <span className="whitespace-nowrap tabular-nums">{formatPrice(toPay)}</span>
          </button>
          <p className="mt-2 text-center text-xs text-muted">
            {inGroup ? 'Cuando estén todos, el organizador envía el pedido y paga el total.'
              : needsLogin ? 'Para pedir desde afuera del local necesitás tu cuenta. Si estás en el local, escaneá el QR.'
              : account?.remote ? 'Pedís a distancia: lo pagás ahora con Mercado Pago y lo retirás en el local (no hacemos envíos).'
              : timing?.later ? (pickupText ? `Lo pagás ahora y lo retirás ${pickupText}. La cocina lo tiene listo para esa hora.` : 'Elegí un horario y pagalo ahora con Mercado Pago.')
              : viaMp ? 'Lo pagás ahora y pasa directo a la cocina.' : 'Te damos un número y lo abonás en la caja.'}
            {!inGroup && account?.me && stamps > 0 && <> Te suma {stamps} {stamps === 1 ? 'sello' : 'sellos'}.</>}
          </p>
        </>
      }
      className="px-5 pb-4"
    >
      {notice && (
        <p className="mt-3 mb-3 rounded-xl bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
          {notice}
        </p>
      )}

      {cart.length === 0 ? (
        <div className="mt-2 rounded-2xl bg-card p-5 text-center ring-1 ring-line">
          <p className="font-semibold">Todavía no agregaste nada.</p>
          <button onClick={onBack} className="mt-3 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]">
            Armar un sánguche
          </button>
        </div>
      ) : (
        <>
          {groups.length > 0 && (
            <ul className="space-y-2">
              {groups.map((ls) => {
                const l = ls[0]
                const n = l.type === 'product' ? l.qty : ls.length
                const more = (v: number) => {
                  if (l.type === 'product') return onProductQty(l.productId, v)
                  if (v <= 0) return removeAll(ls)
                  if (v > n) onRepeat(ls[ls.length - 1])
                  else onRemove(ls[ls.length - 1].key)
                }
                const also = ls.slice(1).map((x) => x.key)
                if (l.type === 'product') {
                  const p = catalog.products.find((p) => p.id === l.productId)
                  if (!p) return null
                  return (
                    <SwipeRow key={l.key} label={p.name} onDelete={() => removeAll(ls)}>
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{p.name}</p>
                          <p className="text-sm text-muted tabular-nums">{formatPrice(p.price)} c/u</p>
                        </div>
                        <Qty value={n} onChange={more} label={p.name} />
                        <span className="w-[4.5rem] shrink-0 text-right font-semibold tabular-nums">{formatPrice(lineTotal(catalog, l))}</span>
                      </div>
                    </SwipeRow>
                  )
                }
                if (l.type === 'combo') {
                  const c = catalog.combos.find((c) => c.id === l.comboId)
                  if (!c) return null
                  const own = l.optionIds?.length ? l.optionIds : null
                  const ownName = own ? (l.presetId && catalog.presets.find((p) => p.id === l.presetId)?.name) || 'Sánguche armado' : null
                  const chosen = comboProductIds(catalog, c, l.productIds)
                  const sandwichText = own
                    ? `${ownName}: ${own.map((id) => optionById.get(id)?.name).filter(Boolean).join(' · ')}`
                    : comboContents(catalog, c)[0]
                  return (
                    <SwipeRow key={l.key} label={c.name} onDelete={() => removeAll(ls)} onTap={() => onEditCombo(l, also)}>
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="font-semibold">{c.name}</p>
                        <span className="shrink-0 font-semibold tabular-nums">{formatPrice(c.price * n)}</span>
                      </div>
                      <p className="mt-0.5 text-sm leading-snug text-muted">{sandwichText}</p>
                      <div className="mt-2 flex items-center gap-2" data-no-tap>
                        {c.productIds.map((original, slot) => {
                          const choices = comboChoices(catalog, original).filter((p) => p.available || p.id === chosen[slot])
                          const pname = catalog.products.find((p) => p.id === chosen[slot])?.name ?? '—'
                          return choices.length > 1 ? (
                            <span key={slot} className="flex items-center gap-2 text-sm">
                              <span className="text-muted">Bebida</span>
                              <Select
                                label="Bebida del combo"
                                size="sm"
                                value={chosen[slot]}
                                onChange={(id) => ls.forEach((x) => onComboDrink(x.key, slot, id))}
                                options={choices.map((p) => ({ value: p.id, label: p.name }))}
                                className="min-w-36"
                              />
                            </span>
                          ) : (
                            <span key={slot} className="text-sm text-muted">+ {pname}</span>
                          )
                        })}
                        <span className="flex-1" />
                        <Qty value={n} onChange={more} label={c.name} />
                      </div>
                      {own && (
                        <button data-no-tap onClick={() => ls.forEach((x) => x.type === 'combo' && onFromCombo(x))} className="mt-2 text-sm text-muted underline underline-offset-4">
                          Sin combo
                        </button>
                      )}
                    </SwipeRow>
                  )
                }
                const preset = l.presetId ? catalog.presets.find((p) => p.id === l.presetId) : null
                const name = preset?.name ?? 'Sánguche armado'
                return (
                  <SwipeRow key={l.key} label={name} onDelete={() => removeAll(ls)} onTap={() => onEdit(l, also)}>
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-semibold">
                        {name}
                        {preset && isModified(preset.optionIds, l.optionIds) && <span className="font-normal text-muted"> (modificado)</span>}
                      </p>
                      <span className="shrink-0 font-semibold tabular-nums">{formatPrice(lineTotal(catalog, l) * n)}</span>
                    </div>
                    <p className="mt-0.5 text-sm leading-snug text-muted">
                      {l.optionIds.map((id) => optionById.get(id)?.name).filter(Boolean).join(' · ')}
                    </p>
                    <div className="mt-2 flex items-center gap-2" data-no-tap>
                      <ComboOffer catalog={catalog} line={l} onAccept={(c) => ls.forEach((x) => x.type === 'sandwich' && onToCombo(x, c))} />
                      <span className="flex-1" />
                      <Qty value={n} onChange={more} label={name} />
                    </div>
                  </SwipeRow>
                )
              })}
            </ul>
          )}
          {groups.length > 0 && <p className="mt-2 text-center text-xs text-muted">Tocá un producto para cambiarlo · deslizalo para quitarlo</p>}

          {(() => {
            // ¿Algo más? Las bebidas que todavía no están en el pedido.
            const more = catalog.products.filter((p) => p.available && !cart.some((l) => l.type === 'product' && l.productId === p.id))
            if (!more.length) return null
            return (
              <section className="mt-5" aria-label="¿Algo más?">
                <h3 className="font-semibold">¿Algo más?</h3>
                <ul className="-mx-5 mt-2 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                  {more.map((p) => (
                    <li key={p.id} className="w-32 shrink-0 rounded-2xl bg-card p-2 ring-1 ring-line">
                      <ItemArt kind="drink" seed={p.id} className="h-16 rounded-xl" />
                      <p className="mt-1.5 truncate text-sm font-semibold">{p.name}</p>
                      <p className="flex items-center justify-between text-sm tabular-nums">
                        {formatPrice(p.price)}
                        <button onClick={() => onProductQty(p.id, 1)} aria-label={`Sumar ${p.name}`} className="grid size-7 place-items-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]">
                          <Icon name="plus" className="size-3.5" strokeWidth={2.4} />
                        </button>
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })()}

          {removed && (
            <div role="status" className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-ink px-4 py-2.5 text-sm text-paper">
              <span className="min-w-0 truncate">Sacaste {removed.label}{removed.lines.length > 1 ? ` (x${removed.lines.length})` : ''}</span>
              <button onClick={undo} className="shrink-0 font-bold text-[var(--accent)]">Deshacer</button>
            </div>
          )}

      
        </>
      )}

      {account && <RewardAndDiscounts account={account} catalog={catalog} cart={cart} />}

      {timing && <TimingFields t={timing} />}

      <div className="mt-4 grid gap-3">
        <label className="block">
          <span className="text-sm font-semibold">{inGroup ? 'Tu nombre (así sabe cada uno qué es suyo)' : 'A nombre de'}</span>
          <input
            value={name}
            onChange={(e) => onName(e.target.value.slice(0, 40))}
            className="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2.5 text-base font-semibold outline-none focus:border-ink/50 focus:bg-card focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-ink)_8%,transparent)]"
          />
        </label>
        {!inGroup && <label className="block">
          <span className="text-sm font-semibold">¿Alguna aclaración?</span>
          <input
            value={note}
            onChange={(e) => onNote(e.target.value.slice(0, 200))}
            placeholder="Alergias, cortalo al medio, bien tostado…"
            className="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2.5 text-base outline-none placeholder:text-muted/70 focus:border-ink/50 focus:bg-card focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-ink)_8%,transparent)]"
          />
        </label>}
      </div>
    </Screen>
  )
}

// ---------------------------------------------------------------------------

function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md bg-gradient-to-t from-paper via-paper/95 to-paper/0 px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  )
}

function Centered({ children }: { children: ReactNode }) {
  return <div className="grid min-h-dvh place-items-center px-8 text-center"><div>{children}</div></div>
}

function SandwichArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 120" aria-hidden className={className}>
      <path d="M14 58c0-26 30-40 66-40s66 14 66 40z" fill="#f6d29c" />
      <g fill="#fff" opacity=".7"><ellipse cx="52" cy="36" rx="3" ry="1.6" /><ellipse cx="80" cy="30" rx="3" ry="1.6" /><ellipse cx="106" cy="38" rx="3" ry="1.6" /><ellipse cx="68" cy="44" rx="3" ry="1.6" /></g>
      <path d="M8 64c10-6 18 6 28 0s18 6 28 0 18 6 28 0 18 6 28 0 18 6 30 0v8H8z" fill="#7cc04f" />
      <rect x="10" y="72" width="140" height="10" rx="5" fill="#ffd34d" />
      <rect x="12" y="82" width="136" height="11" rx="5" fill="#9b4318" />
      <path d="M14 94h132c0 10-8 16-20 16H34c-12 0-20-6-20-16z" fill="#f6d29c" />
    </svg>
  )
}

/**
 * Promo en "Tu pedido": si el sánguche vale lo mismo que el de un combo
 * ($6.500 → Clásico + bebida, $8.000 → Premium + bebida), se ofrece sumarle la bebida a precio de combo.
 */
function ComboOffer({ catalog, line, onAccept }: {
  catalog: Catalog
  line: Extract<CartLine, { type: 'sandwich' }>
  onAccept: (c: Combo) => void
}) {
  const combo = comboForSandwich(catalog, line.optionIds)
  if (!combo) return null
  const plus = combo.price - sandwichPrice(catalog, line.optionIds)
  // En segundo plano: un enlace más, en amarillo.
  return (
    <button
      onClick={() => onAccept(combo)}
      className="rounded-full border-[1.5px] border-dashed border-[var(--accent)]/60 px-3 py-1 text-sm font-bold whitespace-nowrap text-[var(--accent)]"
    >
      Hacelo combo + {formatPrice(plus)}
    </button>
  )
}



/** Arriba del menú, solo con cuenta: la tarjeta de sellos y las promos. Sin cuenta no se muestra nada. */
/** Una promo (solo la ven los clientes con cuenta; el descuento se aplica solo en Tu pedido). */
function OfferCard({ o }: { o: Offer }) {
  return (
    <div className="mt-4 flex items-center gap-4 rounded-3xl bg-[var(--accent)] p-5 text-[var(--on-accent)]">
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-bold tracking-[.12em] opacity-70">SOLO CLIENTES</span>
        <span className="mt-1 block titulo text-[1.45rem] leading-tight">{o.title}</span>
        {o.body && <span className="mt-1 block text-sm font-semibold opacity-80">{o.body}</span>}
      </span>
      {o.percent > 0 && (
        <span className="grid size-20 shrink-0 place-items-center rounded-full bg-[var(--on-accent)] text-center font-display text-[var(--accent)]">
          <span className="leading-none"><span className="block text-2xl font-black">{o.percent}%</span><span className="text-xs font-bold">OFF</span></span>
        </span>
      )}
    </div>
  )
}

function AccountStrip({ me }: { me: CustomerMe }) {
  return (
    <>
      <Link to="/cuenta" className="mt-4 block rounded-2xl bg-card p-4 ring-1 ring-line">
        <span className="mb-2.5 flex items-baseline justify-between gap-3">
          <span className="font-semibold">{me.rewards > 0 ? '¡Tenés un clásico gratis!' : 'Tus sellos'}</span>
          <span className="text-xs text-muted">{me.rewards > 0 ? 'Se descuenta en Tu pedido' : `${me.stamps % 5} de 5`}</span>
        </span>
        <Sellos stamps={me.stamps} rewards={me.rewards} compact />
      </Link>
      {me.offers.map((o) => <OfferCard key={o.id} o={o} />)}
    </>
  )
}

/** En "Tu pedido": usar el premio y ver los descuentos. */
function RewardAndDiscounts({ account, catalog, cart }: {
  account: { me: CustomerMe | null; useReward: boolean; setUseReward: (v: boolean) => void; discounts: Discount[] }
  catalog: Catalog
  cart: CartLine[]
}) {
  const { me, discounts } = account
  const canReward = !!me?.rewards && !!bestRewardLine(catalog, cart)
  if (!canReward && !discounts.length) return null
  return (
    <div className="mt-1 border-t border-line pt-3.5">
      {canReward && (
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0">
            <span className="block font-semibold">Usar mi clásico gratis</span>
            <span className="text-xs text-muted">Si el sánguche es más caro, pagás la diferencia.</span>
          </span>
          <Toggle checked={account.useReward} onChange={account.setUseReward} label="Usar mi clásico gratis" />
        </div>
      )}
      {discounts.length > 0 && (
        <div className={`${canReward ? 'mt-3 border-t border-line pt-3' : ''} space-y-1 text-sm`}>
          {discounts.map((d) => (
            <p key={d.label} className="flex justify-between gap-3 font-semibold">
              <span>{d.label}</span><span className="shrink-0 tabular-nums text-[var(--accent)]">− {formatPrice(d.amount)}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Dibujo de cada producto (hasta que el local cargue fotos): fondo de color con el sánguche,
 * el combo (sánguche + bebida) o la bebida. El color sale del id, así cada uno es distinto.
 */
const ART_BG = ['#3a2a1c', '#2c2a1a', '#33231f', '#262b22', '#2d2620']
function ItemArt({ kind, seed, className = '' }: { kind: 'sandwich' | 'combo' | 'drink'; seed: string; className?: string }) {
  const bg = ART_BG[[...seed].reduce((a, ch) => a + ch.charCodeAt(0), 0) % ART_BG.length]
  return (
    <span className={`relative grid place-items-center overflow-hidden ${className}`} style={{ background: `radial-gradient(circle at 30% 25%, ${bg}, #161412)` }} aria-hidden>
      {kind === 'drink'
        ? <Icon name="drink" className="size-1/2 text-[var(--accent)]" strokeWidth={1.6} />
        : <SandwichArt className="w-[78%]" />}
      {kind === 'combo' && (
        <span className="absolute right-1.5 bottom-1.5 grid size-[38%] place-items-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] ring-2 ring-[#161412]">
          <Icon name="drink" className="size-1/2" strokeWidth={2} />
        </span>
      )}
    </span>
  )
}

/** Renglón del menú: texto a la izquierda, dibujo a la derecha con el "+" encima (como las apps de delivery). */
function MenuRow({ title, tag, text, price, before, warn, art, added, disabled, onAdd, onOpen }: {
  title: string; tag?: string | null; text: string; price: number; before?: number | null; warn?: string | null
  art: ReactNode; added: boolean; disabled: boolean; onAdd: () => void; onOpen?: () => void
}) {
  return (
    <div className="flex items-start gap-4 py-4">
      <button onClick={onOpen ?? (disabled ? undefined : onAdd)} className="min-w-0 flex-1 text-left">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-display text-lg font-bold leading-tight">{title}</span>
          {tag && <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">{tag}</span>}
        </span>
        {text && <span className="mt-1 line-clamp-2 block text-sm leading-snug text-muted">{text}</span>}
        <span className="mt-2 flex items-center gap-2">
          <span className="font-semibold tabular-nums">{formatPrice(price)}</span>
          {before ? <span className="text-xs tabular-nums text-muted line-through">{formatPrice(before)}</span> : null}
        </span>
        {warn && <span className="mt-2 block text-sm font-medium text-amber-500">{warn}</span>}
      </button>
      <span className="relative shrink-0">
        {art}
        <span className="absolute -right-2 -bottom-2"><RoundAdd added={added} disabled={disabled} label={`Agregar ${title}`} onClick={onAdd} /></span>
      </span>
    </div>
  )
}

/** Hoja de un sánguche de la casa: ¿lo hacés combo?, cambiarle ingredientes y cuántos. */
function PresetSheet({ catalog, preset, onClose, onCustomize, onAdd }: {
  catalog: Catalog; preset: Preset; onClose: () => void; onCustomize: () => void
  onAdd: (qty: number, combo: Combo | null, productId: string | null) => void
}) {
  const [qty, setQty] = useState(1)
  const [drink, setDrink] = useState<string | null>(null)
  const base = sandwichPrice(catalog, preset.optionIds)
  const combo = comboForSandwich(catalog, preset.optionIds)
  const choices = combo ? comboChoices(catalog, combo.productIds[0]).filter((p) => p.available) : []
  const price = combo && drink ? combo.price : base
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={preset.name}>
      <button className="absolute inset-0 bg-black/60" onClick={onClose} aria-label="Cerrar" />
      <div className="relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[1.75rem] bg-paper pb-28 text-ink">
        <div className="relative">
          <ItemArt kind={drink ? 'combo' : 'sandwich'} seed={preset.id} className="h-48 w-full" />
          <button onClick={onClose} aria-label="Cerrar" className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-black/60 text-cream">
            <Icon name="x" className="size-5" />
          </button>
        </div>
        <div className="px-5 pt-4">
          <h2 className="titulo text-2xl">{preset.name}</h2>
          {preset.description && <p className="mt-1 text-sm text-muted">{preset.description}</p>}
          <p className="mt-1 text-lg font-semibold tabular-nums">{formatPrice(base)}</p>

          {combo && choices.length > 0 && (
            <fieldset className="mt-4">
              <legend className="-mx-5 flex w-[calc(100%+2.5rem)] justify-between bg-card px-5 py-2.5 text-sm font-semibold">
                ¿Lo hacés combo? <span className="font-normal text-muted">Opcional</span>
              </legend>
              {[null, ...choices.map((p) => p.id)].map((id) => {
                const p = id ? catalog.products.find((x) => x.id === id) : null
                const on = drink === id
                return (
                  <label key={id ?? 'solo'} className="flex cursor-pointer items-center gap-3 border-b border-line py-3.5">
                    <input type="radio" name="combo" className="sr-only" checked={on} onChange={() => setDrink(id)} />
                    <span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-[var(--accent)]' : 'border-muted'}`}>
                      {on && <span className="size-2.5 rounded-full bg-[var(--accent)]" />}
                    </span>
                    <span className="flex-1">{p ? `Con ${p.name.toLowerCase()}` : 'Solo el sánguche'}</span>
                    {p && <span className="text-sm tabular-nums text-muted">+ {formatPrice(combo.price - base)}</span>}
                  </label>
                )
              })}
            </fieldset>
          )}

          <button onClick={onCustomize} className="mt-4 inline-flex items-center gap-2 py-2 font-semibold text-[var(--accent)]">
            <Icon name="edit" className="size-4" /> Cambiarle ingredientes
          </button>
        </div>
        <div className="fixed inset-x-0 bottom-0 mx-auto flex max-w-md items-center gap-3 bg-gradient-to-t from-paper via-paper to-transparent px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <Qty value={qty} onChange={(v) => setQty(Math.max(1, v))} label={preset.name} />
          <button onClick={() => onAdd(qty, drink ? combo : null, drink)} className="flex-1 rounded-2xl bg-[var(--accent)] py-4 font-bold text-[var(--on-accent)] active:scale-[.99]">
            Agregar · {formatPrice(price * qty)}
          </button>
        </div>
      </div>
    </div>
  )
}

/** "+" redondo chico, encima del dibujo (como en las apps de delivery). */
function RoundAdd({ added, disabled, label, onClick }: { added: boolean; disabled: boolean; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`grid size-10 place-items-center rounded-full shadow-[0_6px_14px_-6px_rgba(0,0,0,.8)] ring-[3px] ring-paper transition active:scale-90 disabled:opacity-30 ${added ? 'bg-primary text-on-primary' : 'bg-[var(--accent)] text-[var(--on-accent)]'}`}
    >
      <Icon name={added ? 'check' : 'plus'} className="size-5" strokeWidth={2.4} />
    </button>
  )
}


/**
 * Junta las líneas iguales en un renglón con cantidad (los sánguches y combos se guardan uno
 * por línea; las bebidas ya tienen cantidad). Mantiene el orden del pedido.
 */
function groupLines(cart: CartLine[]): CartLine[][] {
  const out = new Map<string, CartLine[]>()
  for (const l of cart) {
    const sig = l.type === 'product'
      ? `p:${l.key}`
      : JSON.stringify([l.type, l.type === 'combo' ? l.comboId : null, l.presetId ?? null, [...(l.optionIds ?? [])].sort(), l.type === 'combo' ? l.productIds ?? null : null, l.who ?? ''])
    const g = out.get(sig)
    if (g) g.push(l)
    else out.set(sig, [l])
  }
  return [...out.values()]
}

/** − cantidad +, compacto. Con "−" en 1 se quita (con Deshacer). */
function Qty({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex shrink-0 items-center rounded-full ring-[1.5px] ring-line" data-no-tap>
      <button onClick={() => onChange(value - 1)} aria-label={value === 1 ? `Quitar ${label}` : `Uno menos de ${label}`} className="grid size-8 place-items-center text-lg font-extrabold text-[var(--accent)]">−</button>
      <span className="min-w-5 text-center text-sm font-bold tabular-nums" aria-live="polite">{value}</span>
      <button onClick={() => onChange(Math.min(20, value + 1))} aria-label={`Uno más de ${label}`} className="grid size-8 place-items-center text-lg font-extrabold text-[var(--accent)]">+</button>
    </div>
  )
}

/**
 * Renglón del pedido: se toca para cambiarlo y se desliza a la izquierda para quitarlo.
 * Los controles de adentro (cantidad, bebida, "Hacelo combo") llevan `data-no-tap`.
 */
function SwipeRow({ children, label, onDelete, onTap }: { children: ReactNode; label: string; onDelete: () => void; onTap?: () => void }) {
  const [dx, setDx] = useState(0)
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ x: number; y: number; moved: boolean; locked: 'x' | 'y' | null } | null>(null)
  const LIMIT = 96
  const onDown = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-no-tap], button, [role="listbox"]')) return
    start.current = { x: e.clientX, y: e.clientY, moved: false, locked: null }
  }
  const onMove = (e: ReactPointerEvent) => {
    const s = start.current
    if (!s) return
    const mx = e.clientX - s.x, my = e.clientY - s.y
    if (!s.locked && (Math.abs(mx) > 8 || Math.abs(my) > 8)) s.locked = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
    if (s.locked !== 'x') return
    s.moved = true
    setDragging(true)
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    setDx(Math.max(-LIMIT * 1.6, Math.min(0, mx)))
  }
  const onUp = () => {
    const s = start.current
    start.current = null
    setDragging(false)
    if (!s) return
    if (!s.moved) { if (s.locked === null) onTap?.(); return }
    if (dx < -LIMIT * 0.75) { setDx(-400); setTimeout(onDelete, 160) } else setDx(0)
  }
  return (
    <li className="relative overflow-hidden rounded-2xl bg-red-700">
      <button onClick={onDelete} className="absolute inset-y-0 right-0 w-24 font-bold text-white" aria-label={`Quitar ${label}`} tabIndex={-1}>Quitar</button>
      <div
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => { start.current = null; setDragging(false); setDx(0) }}
        style={{ transform: `translateX(${dx}px)`, touchAction: 'pan-y' }}
        className={`relative cursor-pointer rounded-2xl bg-card p-3.5 ring-1 ring-line select-none ${dragging ? '' : 'transition-transform duration-200'}`}
      >
        {children}
      </div>
    </li>
  )
}
