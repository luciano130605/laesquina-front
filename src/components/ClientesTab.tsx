import { useCallback, useEffect, useMemo, useState } from 'react'
import { store, type PromoInput } from '../lib/store'
import { useLive } from '../lib/live'
import type { CustomerRow, MailLog, Promo, WinbackAnswer } from '../lib/loyalty'
import { STAMPS_FOR_REWARD, WINBACK_DAYS, WINBACK_MIN_ORDERS } from '../lib/loyalty'
import { useConfirm } from './Confirm'
import Select from './Select'
import { Button, Checkbox, Field, inputClass } from './ui'

type Section = 'clientes' | 'promos' | 'respuestas' | 'mails'

const ago = (iso: string | null) => {
  if (!iso) return 'Sin compras'
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86400_000)
  return d <= 0 ? 'Compró hoy' : d === 1 ? 'Compró ayer' : `Última compra hace ${d} días`
}
const fmt = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** Clientes con cuenta: sellos, promos, "¿por qué dejaste de venir?". */
export default function ClientesTab({ onError, demo }: { onError: (e: unknown) => void; demo: boolean }) {
  const [section, setSection] = useState<Section>('clientes')
  const [customers, setCustomers] = useState<CustomerRow[] | null>(null)
  const [promos, setPromos] = useState<Promo[] | null>(null)
  const [answers, setAnswers] = useState<WinbackAnswer[] | null>(null)
  const [mails, setMails] = useState<MailLog[]>([])
  const [toast, setToast] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [c, p, a, m] = await Promise.all([store.listCustomers(), store.listPromos(), store.listWinback(), store.listMails()])
    setCustomers(c); setPromos(p); setAnswers(a); setMails(m)
  }, [])
  useEffect(() => { load().catch(onError) }, [load, onError])
  // En vivo: clientes nuevos, sellos que se suman al cobrar, respuestas y promos.
  useLive(() => { load().catch(() => {}) }, ['customers', 'promos'])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(t)
  }, [toast])

  const run = async (fn: () => Promise<unknown>, msg?: string) => {
    try {
      await fn()
      if (msg) setToast(msg)
      await load()
    } catch (e) {
      onError(e)
    }
  }

  const sections: { id: Section; label: string; n?: number }[] = [
    { id: 'clientes', label: 'Clientes', n: customers?.length },
    { id: 'promos', label: 'Promos', n: promos?.length },
    { id: 'respuestas', label: '¿Por qué no vienen?', n: answers?.length },
    ...(mails.length ? [{ id: 'mails' as const, label: 'Mails de prueba', n: mails.length }] : []),
  ]

  return (
    <div>
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1" role="tablist">
        {sections.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={section === s.id}
            onClick={() => setSection(s.id)}
            className="shrink-0 rounded-full bg-card px-3.5 py-1.5 text-sm font-semibold ring-1 ring-line aria-selected:bg-ink aria-selected:text-paper aria-selected:ring-ink"
          >
            {s.label}{s.n ? <span className="ml-1.5 tabular-nums opacity-60">{s.n}</span> : null}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {section === 'clientes' && <Clientes list={customers} run={run} demo={demo} />}
        {section === 'promos' && <Promos list={promos} run={run} demo={demo} />}
        {section === 'respuestas' && <Respuestas list={answers} />}
        {section === 'mails' && <Mails list={mails} />}
      </div>

      {toast && (
        <div role="status" className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-2xl bg-ink px-4 py-3 text-sm text-paper shadow-xl">{toast}</div>
      )}
    </div>
  )
}

type Run = (fn: () => Promise<unknown>, msg?: string) => Promise<void>

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-line px-6 py-12 text-center">
      <p className="font-display text-xl font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">{text}</p>
    </div>
  )
}

function Clientes({ list, run, demo }: { list: CustomerRow[] | null; run: Run; demo: boolean }) {
  const ask = useConfirm()
  const [q, setQ] = useState('')
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (list ?? []).filter((c) => !t || c.name.toLowerCase().includes(t) || c.email.includes(t))
  }, [list, q])
  if (!list) return <p className="text-muted">Cargando…</p>
  if (!list.length)
    return <Empty title="Todavía no hay clientes con cuenta" text="Después de su primer pedido, en “¡Buen provecho!” les aparece la invitación para crear la cuenta y sumar sellos." />

  const total = list.length
  const withReward = list.filter((c) => c.rewards > 0).length
  const withPush = list.filter((c) => c.push).length

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Con cuenta', value: total },
          { label: 'Con premio para usar', value: withReward },
          { label: 'Con avisos', value: withPush },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl bg-card p-3 ring-1 ring-line">
            <p className="font-display text-2xl font-extrabold tabular-nums">{k.value}</p>
            <p className="text-xs text-muted">{k.label}</p>
          </div>
        ))}
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o mail" className={inputClass} />
      <ul className="space-y-2">
        {shown.map((c) => (
          <li key={c.id} className="rounded-2xl bg-card p-4 ring-1 ring-line">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{c.name}</p>
                <p className="truncate text-sm text-muted">{c.email}</p>
                <p className="mt-1 text-xs text-muted">
                  {c.orders} {c.orders === 1 ? 'compra' : 'compras'} · {ago(c.lastOrderAt)} · {c.push ? 'con avisos' : 'sin avisos'}{c.promos ? '' : ' · no quiere promos por mail'}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  ¿Por qué no viene?: {c.winbackAsked ? 'ya se le preguntó' : c.winbackAt ? `se le pregunta solo el ${new Date(c.winbackAt).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })} si no vuelve` : `se pregunta solo desde la compra ${WINBACK_MIN_ORDERS}`}
                </p>
              </div>
              <div className="text-right">
                <p className="font-display text-xl font-extrabold tabular-nums">{c.stamps} {c.stamps === 1 ? 'sello' : 'sellos'}</p>
                <p className="text-xs text-muted">{c.rewards > 0 ? `${c.rewards} ${c.rewards === 1 ? 'premio' : 'premios'} para usar` : `Le faltan ${STAMPS_FOR_REWARD - (c.stamps % STAMPS_FOR_REWARD)} para el premio`}</p>
              </div>
            </div>
            {!demo && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="secondary" className="py-1.5" onClick={() => run(() => store.adjustStamps(c.id, 'add'), `Le sumaste un sello a ${c.name}`)}>+ 1 sello</Button>
                <Button variant="secondary" className="py-1.5" disabled={c.stamps < 1} onClick={() => run(() => store.adjustStamps(c.id, 'remove'), `Le sacaste un sello a ${c.name}`)}>− 1 sello</Button>
                {c.rewards > 0 && (
                  <Button variant="secondary" className="py-1.5" onClick={async () => {
                    if (await ask({ title: `¿Canjear el premio de ${c.name}?`, message: 'Usalo si le diste el clásico gratis en la caja. Se descuentan 5 sellos.', confirmLabel: 'Canjear' }))
                      await run(() => store.adjustStamps(c.id, 'redeem'), 'Premio canjeado')
                  }}>Canjear premio</Button>
                )}
                <Button variant="ghost" className="py-1.5" onClick={async () => {
                  if (await ask({ title: `¿Preguntarle a ${c.name} por qué dejó de venir?`, message: c.push ? 'Le llega un mail y un aviso al celular.' : 'Le llega un mail (no tiene avisos activados).', confirmLabel: 'Preguntar' }))
                    await run(async () => { const r = await store.sendWinback(c.id); return r }, 'Listo, le preguntamos')
                }}>{c.winbackAsked ? 'Volver a preguntar por qué no viene' : 'Preguntar ya por qué no viene'}</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        A quien compró {WINBACK_MIN_ORDERS} veces o más y hace {WINBACK_DAYS} días que no compra, se le pregunta solo (una vez), por mail y con un aviso al celular si lo tiene activado.
      </p>
    </div>
  )
}

const DURATIONS = [
  { value: 'hoy', label: 'Solo hoy' },
  { value: '3', label: '3 días' },
  { value: '7', label: 'Una semana' },
  { value: '30', label: 'Un mes' },
  { value: 'sin', label: 'Hasta que la borre' },
] as const
type Duration = (typeof DURATIONS)[number]['value']
const PERCENTS = [0, 5, 10, 15, 20, 25, 30, 40, 50]

function endOf(d: Duration): string | null {
  if (d === 'sin') return null
  if (d === 'hoy') {
    // Fin del día en Argentina (UTC-3).
    const ar = new Date(Date.now() - 3 * 3600_000)
    return new Date(Date.UTC(ar.getUTCFullYear(), ar.getUTCMonth(), ar.getUTCDate() + 1, 3, 0, 0) - 1000).toISOString()
  }
  return new Date(Date.now() + Number(d) * 86400_000).toISOString()
}

function Promos({ list, run, demo }: { list: Promo[] | null; run: Run; demo: boolean }) {
  const ask = useConfirm()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [percent, setPercent] = useState(10)
  const [duration, setDuration] = useState<Duration>('7')
  const [via, setVia] = useState<Record<string, { push: boolean; mail: boolean }>>({})
  if (!list) return <p className="text-muted">Cargando…</p>
  const now = Date.now()

  async function create() {
    const input: PromoInput = { title: title.trim(), body: body.trim(), percent, startsAt: new Date().toISOString(), endsAt: endOf(duration) }
    await run(() => store.createPromo(input), 'Promo creada. Ahora elegí cuándo mandarla.')
    setTitle(''); setBody('')
  }

  return (
    <div className="space-y-6">
      {!demo && (
        <section className="rounded-2xl bg-card p-5 ring-1 ring-line">
          <h3 className="font-display text-lg font-bold">Nueva promo</h3>
          <p className="text-sm text-muted">Solo para clientes con cuenta. La ven en el menú y en su cuenta, y el descuento se aplica solo al pedir.</p>
          <div className="mt-4 grid gap-3">
            <Field label="Título"><input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 60))} placeholder="Jueves de clientes" className={inputClass} /></Field>
          
            <div className="grid grid-cols-2 gap-3">
              <Field label="Descuento">
                <Select label="Descuento" value={percent} onChange={setPercent} options={PERCENTS.map((p) => ({ value: p, label: p ? `${p}%` : 'Sin descuento (solo aviso)' }))} />
              </Field>
              <Field label="Dura">
                <Select label="Cuánto dura" value={duration} onChange={setDuration} options={DURATIONS.map((d) => ({ value: d.value, label: d.label }))} />
              </Field>
            </div>
            <div><Button disabled={!title.trim()} onClick={create}>Crear promo</Button></div>
          </div>
        </section>
      )}

      {!list.length ? (
        <Empty title="Sin promos" text="Creá una y elegí cuándo y por dónde mandarla: aviso al celular, mail o los dos." />
      ) : (
        <ul className="space-y-3">
          {list.map((p) => {
            const live = Date.parse(p.startsAt) <= now && (!p.endsAt || Date.parse(p.endsAt) > now)
            const v = via[p.id] ?? { push: true, mail: true }
            return (
              <li key={p.id} className="rounded-2xl bg-card p-4 ring-1 ring-line">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{p.title}{p.percent > 0 && <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-extrabold text-[var(--on-accent)]">{p.percent}% off</span>}</p>
                    {p.body && <p className="text-sm text-muted">{p.body}</p>}
                    <p className="mt-1 text-xs text-muted">
                      {live ? 'Vigente' : 'Terminó'}{p.endsAt ? ` · hasta ${fmt(p.endsAt)}` : ''}
                      {p.sentAt ? ` · mandada ${fmt(p.sentAt)} por ${p.sentVia.join(' y ')} a ${p.sentCount}` : ' · todavía no se mandó'}
                    </p>
                  </div>
                  {!demo && <Button variant="danger" className="py-1.5" onClick={async () => {
                    if (await ask({ title: `¿Borrar "${p.title}"?`, message: 'Deja de verse y de descontar.', confirmLabel: 'Borrar', danger: true }))
                      await run(() => store.deletePromo(p.id), 'Promo borrada')
                  }}>Borrar</Button>}
                </div>
                {!demo && live && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3">
                    <span className="text-sm font-semibold">Mandar por</span>
                    <Checkbox checked={v.push} onChange={(x) => setVia({ ...via, [p.id]: { ...v, push: x } })} className="text-sm">Aviso al celular</Checkbox>
                    <Checkbox checked={v.mail} onChange={(x) => setVia({ ...via, [p.id]: { ...v, mail: x } })} className="text-sm">Mail</Checkbox>
                    <Button className="ml-auto py-1.5" disabled={!v.push && !v.mail} onClick={async () => {
                      if (await ask({ title: `¿Mandar "${p.title}" ahora?`, message: 'Le llega a todos los clientes con cuenta. Por mail, a los que aceptaron promos; si elegiste solo aviso, a los que no tienen avisos (iPhone) les llega por mail.', confirmLabel: 'Mandar' }))
                        await run(async () => { const r = await store.sendPromo(p.id, v); return r }, 'Promo mandada')
                    }}>Mandar ahora</Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function Respuestas({ list }: { list: WinbackAnswer[] | null }) {
  if (!list) return <p className="text-muted">Cargando…</p>
  if (!list.length) return <Empty title="Todavía no hay respuestas" text={`Cuando un cliente que compraba seguido deja de venir ${WINBACK_DAYS} días, le preguntamos por qué. Las respuestas aparecen acá.`} />
  const counts = new Map<string, number>()
  for (const a of list) counts.set(a.reason, (counts.get(a.reason) ?? 0) + 1)
  const max = Math.max(...counts.values())
  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-card p-5 ring-1 ring-line">
        <ul className="space-y-2">
          {[...counts].sort((a, b) => b[1] - a[1]).map(([r, n]) => (
            <li key={r} className="grid grid-cols-[10rem_1fr_2rem] items-center gap-3 text-sm">
              <span className="truncate font-semibold">{r}</span>
              <span className="h-2.5 rounded-full bg-ink/[.06]"><span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${(n / max) * 100}%` }} /></span>
              <span className="text-right tabular-nums text-muted">{n}</span>
            </li>
          ))}
        </ul>
      </section>
      <ul className="space-y-2">
        {list.map((a) => (
          <li key={a.id} className="rounded-2xl bg-card p-4 ring-1 ring-line">
            <p className="flex justify-between gap-3"><span className="font-semibold">{a.name}</span><span className="text-xs text-muted">{fmt(a.at)}</span></p>
            <p className="text-sm">{a.reason}</p>
            {a.comment && <p className="mt-1 text-sm text-muted">“{a.comment}”</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Solo en localhost: los mails no salen, quedan acá para ver cómo se ven. */
function Mails({ list }: { list: MailLog[] }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">En tu compu no se mandan mails de verdad (falta la clave de Resend): quedan acá para ver qué le llegaría a cada uno.</p>
      {list.map((m) => (
        <article key={m.id} className="rounded-2xl bg-card p-4 ring-1 ring-line">
          <p className="flex justify-between gap-3 text-xs text-muted"><span className="truncate">Para {m.to}</span><span className="shrink-0">{fmt(m.at)}</span></p>
          <p className="mt-1 font-semibold">{m.subject}</p>
          <p className="mt-2 text-sm whitespace-pre-line text-muted">{m.text}</p>
        </article>
      ))}
    </div>
  )
}
