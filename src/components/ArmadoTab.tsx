import Select from './Select'
import { useConfirm } from './Confirm'
import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { store } from '../lib/store'
import type { Catalog, CatalogTable, Combo, Group, Option, Preset, Product } from '../lib/types'
import { formatPrice, maskMoney, parseMoney, showMoney } from '../lib/format'
import { comboProblem, comboRegularPrice, extraLabel, ruleLabel, sandwichPrice, validateSandwich } from '../lib/pricing'
import { Button, Field, Icon, IconButton, Modal, Toggle, inputClass } from './ui'

type Props = {
  catalog: Catalog
  setCatalog: Dispatch<SetStateAction<Catalog | null>>
  onError: (e: unknown) => void
}

const uid = () => crypto.randomUUID()
const nextPos = (list: { position: number }[]) => Math.max(-1, ...list.map((x) => x.position)) + 1

/** Input que guarda al salir del campo o con Enter. */
function Inline({ value, onCommit, money, className = '', ...rest }: {
  value: string | number
  onCommit: (v: string) => void
  money?: boolean
  className?: string
  placeholder?: string
  'aria-label'?: string
}) {
  const initial = money ? showMoney(Number(value)) : String(value)
  const [v, setV] = useState(initial)
  const [prev, setPrev] = useState(initial)
  if (prev !== initial) { setPrev(initial); setV(initial) }
  return (
    <input
      {...rest}
      value={v}
      inputMode={money ? 'decimal' : undefined}
      onChange={(e) => setV(money ? maskMoney(e.target.value) : e.target.value)}
      onBlur={() => v !== initial && onCommit(v)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') { setV(initial); e.currentTarget.blur() }
      }}
      className={`min-w-0 rounded-lg bg-transparent px-2 py-1.5 outline-none hover:bg-ink/[.04] focus:bg-card focus:ring-1 focus:ring-line ${className}`}
    />
  )
}

export default function ArmadoTab({ catalog, setCatalog, onError }: Props) {
  const ask = useConfirm()
  const { shop, groups, options, presets, products, combos } = catalog
  const [editingPreset, setEditingPreset] = useState<Preset | null>(null)
  const [editingCombo, setEditingCombo] = useState<Combo | null>(null)
  const [newGroup, setNewGroup] = useState('')
  const [newProduct, setNewProduct] = useState('')

  const patch = (fn: (c: Catalog) => Catalog) => setCatalog((c) => (c ? fn(c) : c))
  const save = (p: Promise<void>) => p.catch(onError)

  function put<K extends 'groups' | 'options' | 'presets' | 'products' | 'combos'>(key: K, item: Catalog[K][number]) {
    patch((c) => {
      const list = c[key] as { id: string; position: number }[]
      const exists = list.some((x) => x.id === item.id)
      const next = exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]
      return { ...c, [key]: next.sort((a, b) => a.position - b.position) }
    })
  }

  function move<T extends { id: string; position: number }>(table: CatalogTable, list: T[], index: number, dir: -1 | 1) {
    const j = index + dir
    if (j < 0 || j >= list.length) return
    const copy = [...list]
    ;[copy[index], copy[j]] = [copy[j], copy[index]]
    const rows = copy.map((x, i) => ({ id: x.id, position: i }))
    const pos = new Map(rows.map((r) => [r.id, r.position]))
    patch((c) => ({
      ...c,
      [table]: (c[table] as unknown as T[]).map((x) => (pos.has(x.id) ? { ...x, position: pos.get(x.id)! } : x)).sort((a, b) => a.position - b.position),
    }))
    save(store.savePositions(table, rows))
  }

  // ---------- grupos ----------
  const saveGroup = (g: Group) => { put('groups', g); save(store.saveGroup(g)) }

  function addGroup(e: FormEvent) {
    e.preventDefault()
    if (!newGroup.trim()) return
    saveGroup({ id: uid(), name: newGroup.trim(), minSelect: 0, maxSelect: 0, position: nextPos(groups) })
    setNewGroup('')
  }

  async function deleteGroup(g: Group) {
    const n = options.filter((o) => o.groupId === g.id).length
    if (!(await ask({ title: `¿Borrar el paso "${g.name}"?`, message: n ? `Se borran también sus ${n} opciones y se sacan de los sánguches de la casa.` : undefined, confirmLabel: 'Borrar', danger: true }))) return
    const gone = new Set(options.filter((o) => o.groupId === g.id).map((o) => o.id))
    patch((c) => ({
      ...c,
      groups: c.groups.filter((x) => x.id !== g.id),
      options: c.options.filter((o) => o.groupId !== g.id),
      presets: c.presets.map((p) => ({ ...p, optionIds: p.optionIds.filter((id) => !gone.has(id)) })),
    }))
    save(store.deleteGroup(g.id))
  }

  // ---------- opciones ----------
  const saveOption = (o: Option) => { put('options', o); save(store.saveOption(o)) }

  async function deleteOption(o: Option) {
    const used = presets.filter((p) => p.optionIds.includes(o.id))
    if (!(await ask({
      title: `¿Borrar "${o.name}"?`,
      message: used.length ? <>Se usa en <b className="text-ink">{used.map((p) => p.name).join(', ')}</b>. Se va a sacar de esos sánguches.</> : undefined,
      confirmLabel: 'Borrar',
      danger: true,
    }))) return
    patch((c) => ({
      ...c,
      options: c.options.filter((x) => x.id !== o.id),
      presets: c.presets.map((p) => ({ ...p, optionIds: p.optionIds.filter((id) => id !== o.id) })),
    }))
    save(store.deleteOption(o.id))
  }

  // ---------- de la casa / productos ----------
  const savePreset = (p: Preset) => { put('presets', p); save(store.savePreset(p)) }
  const saveProduct = (p: Product) => { put('products', p); save(store.saveProduct(p)) }
  const saveCombo = (c: Combo) => { put('combos', c); save(store.saveCombo(c)) }

  function addProduct(e: FormEvent) {
    e.preventDefault()
    if (!newProduct.trim()) return
    saveProduct({ id: uid(), name: newProduct.trim(), price: 0, available: true, position: nextPos(products) })
    setNewProduct('')
  }

  const agotadas = options.filter((o) => !o.available).length

  return (
    <div className="space-y-14">
      {/* Precio base */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-card p-5 ring-1 ring-line">
        <div>
          <h2 className="font-display text-xl font-bold">Precio base del sánguche</h2>
        </div>
        <div className="flex items-center rounded-xl bg-paper px-2 ring-1 ring-line">
          <span className="pl-1 text-muted">$</span>
          <Inline
            aria-label="Precio base"
            money
            value={shop.basePrice}
            onCommit={(v) => {
              const basePrice = parseMoney(v)
              patch((c) => ({ ...c, shop: { ...c.shop, basePrice } }))
              save(store.updateShop({ basePrice }))
            }}
            className="w-28 text-lg font-semibold tabular-nums"
          />
        </div>
      </section>

      {/* Pasos del armado */}
      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl font-bold">Pasos del armado</h2>
          {agotadas > 0 && <p className="text-sm text-amber-700">{agotadas} {agotadas === 1 ? 'ingrediente agotado' : 'ingredientes agotados'}</p>}
        </div>
        <p className="mt-1 text-sm text-muted">El cliente los recorre en este orden. Apagá un ingrediente cuando se acabe.</p>

        <div className="mt-5 space-y-5">
          {groups.map((g, gi) => {
            const opts = options.filter((o) => o.groupId === g.id)
            return (
              <div key={g.id} className="rounded-2xl bg-card ring-1 ring-line">
                <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-3">
                  <Inline aria-label="Nombre del paso" value={g.name} onCommit={(name) => name.trim() && saveGroup({ ...g, name: name.trim() })} className="flex-1 font-display text-lg font-bold" />
                  <RuleEditor group={g} onChange={saveGroup} />
                  <ExtraEditor group={g} onChange={saveGroup} />
                  <div className="flex">
                    <IconButton label="Subir paso" onClick={() => move('groups', groups, gi, -1)} disabled={gi === 0}><Icon name="up" /></IconButton>
                    <IconButton label="Bajar paso" onClick={() => move('groups', groups, gi, 1)} disabled={gi === groups.length - 1}><Icon name="down" /></IconButton>
                    <IconButton label="Borrar paso" onClick={() => deleteGroup(g)} className="hover:!text-red-700"><Icon name="trash" /></IconButton>
                  </div>
                </div>

                <ul className="divide-y divide-line">
                  {opts.map((o, oi) => (
                    <li key={o.id} className={`flex items-center gap-1 px-3 py-1.5 ${o.available ? '' : 'bg-paper/60'}`}>
                      <Inline aria-label="Ingrediente" value={o.name} onCommit={(name) => name.trim() && saveOption({ ...o, name: name.trim() })} className={`flex-1 ${o.available ? '' : 'text-muted line-through'}`} />
                      <span className="text-sm text-muted">+$</span>
                      <Inline aria-label={`Precio de ${o.name}`} money value={o.price} placeholder="0" onCommit={(v) => saveOption({ ...o, price: parseMoney(v) })} className="w-20 text-right tabular-nums" />
                      <Toggle checked={o.available} onChange={(available) => saveOption({ ...o, available })} label={o.available ? `Marcar ${o.name} como agotado` : `Marcar ${o.name} como disponible`} />
                      <div className="hidden sm:flex">
                        <IconButton label="Subir" onClick={() => move('options', opts, oi, -1)} disabled={oi === 0}><Icon name="up" /></IconButton>
                        <IconButton label="Bajar" onClick={() => move('options', opts, oi, 1)} disabled={oi === opts.length - 1}><Icon name="down" /></IconButton>
                      </div>
                      <IconButton label={`Borrar ${o.name}`} onClick={() => deleteOption(o)} className="hover:!text-red-700"><Icon name="trash" /></IconButton>
                    </li>
                  ))}
                </ul>
                <AddRow
                  placeholder={`Agregar a ${g.name.toLowerCase()}…`}
                  onAdd={(name) => saveOption({ id: uid(), groupId: g.id, name, price: 0, available: true, position: nextPos(opts) })}
                />
              </div>
            )
          })}
        </div>

        <form onSubmit={addGroup} className="mt-5 flex gap-2 rounded-2xl border-2 border-dashed border-line p-2">
          <input value={newGroup} onChange={(e) => setNewGroup(e.target.value)} placeholder="Nuevo paso (ej: Aderezos)" className="min-w-0 flex-1 bg-transparent px-3 outline-none" />
          <Button type="submit" disabled={!newGroup.trim()}>Agregar paso</Button>
        </form>
      </section>

      {/* De la casa */}
      <section>
        <h2 className="font-display text-2xl font-bold">De la casa</h2>
        <p className="mt-1 text-sm text-muted">Sánguches ya armados. El cliente los agrega con un toque o los modifica.</p>
        <ul className="mt-5 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
          {presets.map((p, pi) => {
            const err = validateSandwich(groups, options, p.optionIds)
            return (
              <li key={p.id} className="flex items-center gap-2 px-4 py-3">
                <button onClick={() => setEditingPreset(p)} className="min-w-0 flex-1 text-left">
                  <p className={`font-semibold ${p.available ? '' : 'text-muted line-through'}`}>{p.name}</p>
                  <p className="truncate text-sm text-muted">
                    {formatPrice(sandwichPrice(catalog, p.optionIds))}
                    {err && <span className="text-amber-700"> · {err}</span>}
                  </p>
                </button>
                <Toggle checked={p.available} onChange={(available) => savePreset({ ...p, available })} label="Disponible" />
                <div className="hidden sm:flex">
                  <IconButton label="Subir" onClick={() => move('presets', presets, pi, -1)} disabled={pi === 0}><Icon name="up" /></IconButton>
                  <IconButton label="Bajar" onClick={() => move('presets', presets, pi, 1)} disabled={pi === presets.length - 1}><Icon name="down" /></IconButton>
                </div>
                <IconButton label="Editar" onClick={() => setEditingPreset(p)}><Icon name="edit" /></IconButton>
                <IconButton
                  label="Borrar"
                  className="hover:!text-red-700"
                  onClick={async () => {
                    const inCombos = combos.filter((x) => x.presetId === p.id).length
                    if (!(await ask({ title: `¿Borrar "${p.name}"?`, message: inCombos ? `También se borra${inCombos > 1 ? 'n' : ''} ${inCombos} combo${inCombos > 1 ? 's' : ''} que lo usa${inCombos > 1 ? 'n' : ''}.` : undefined, confirmLabel: 'Borrar', danger: true }))) return
                    patch((c) => ({ ...c, presets: c.presets.filter((x) => x.id !== p.id), combos: c.combos.filter((x) => x.presetId !== p.id) }))
                    save(store.deletePreset(p.id))
                  }}
                >
                  <Icon name="trash" />
                </IconButton>
              </li>
            )
          })}
        </ul>
        <button
          onClick={() => setEditingPreset({ id: uid(), name: '', description: '', optionIds: [], available: true, position: nextPos(presets) })}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-[var(--accent)]"
        >
          <Icon name="plus" /> Nuevo sánguche de la casa
        </button>
      </section>

      {/* Combos */}
      <section>
        <h2 className="font-display text-2xl font-bold">Combos</h2>
        <p className="mt-1 text-sm text-muted">Un sánguche de la casa + bebida, a precio cerrado. El cliente ve cuánto se ahorra.</p>
        {combos.length > 0 && (
          <ul className="mt-5 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
            {combos.map((c, ci) => {
              const regular = comboRegularPrice(catalog, c)
              const problem = comboProblem(catalog, { ...c, available: true })
              return (
                <li key={c.id} className="flex items-center gap-2 px-4 py-3">
                  <button onClick={() => setEditingCombo(c)} className="min-w-0 flex-1 text-left">
                    <p className={`font-semibold ${c.available ? '' : 'text-muted line-through'}`}>{c.name}</p>
                    <p className="truncate text-sm text-muted">
                      {formatPrice(c.price)}
                      {regular > c.price && <span> · ahorra {formatPrice(regular - c.price)}</span>}
                      {regular <= c.price && <span className="text-amber-700"> · no tiene descuento</span>}
                      {problem && <span className="text-amber-700"> · {problem}</span>}
                    </p>
                  </button>
                  <Toggle checked={c.available} onChange={(available) => saveCombo({ ...c, available })} label="Disponible" />
                  <div className="hidden sm:flex">
                    <IconButton label="Subir" onClick={() => move('combos', combos, ci, -1)} disabled={ci === 0}><Icon name="up" /></IconButton>
                    <IconButton label="Bajar" onClick={() => move('combos', combos, ci, 1)} disabled={ci === combos.length - 1}><Icon name="down" /></IconButton>
                  </div>
                  <IconButton label="Editar" onClick={() => setEditingCombo(c)}><Icon name="edit" /></IconButton>
                  <IconButton
                    label="Borrar"
                    className="hover:!text-red-700"
                    onClick={async () => {
                      if (!(await ask({ title: `¿Borrar "${c.name}"?`, confirmLabel: 'Borrar', danger: true }))) return
                      patch((x) => ({ ...x, combos: x.combos.filter((y) => y.id !== c.id) }))
                      save(store.deleteCombo(c.id))
                    }}
                  >
                    <Icon name="trash" />
                  </IconButton>
                </li>
              )
            })}
          </ul>
        )}
        <button
          onClick={() =>
            setEditingCombo({
              id: uid(), name: '', description: '', presetId: presets[0]?.id ?? '',
              productIds: [], price: 0, available: true, position: nextPos(combos),
            })
          }
          disabled={!presets.length}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-[var(--accent)] disabled:opacity-40"
        >
          <Icon name="plus" /> Nuevo combo
        </button>
        {!presets.length && <p className="text-sm text-muted">Primero creá un sánguche de la casa.</p>}
      </section>

      {/* Acompañamientos */}
      <section>
        <h2 className="font-display text-2xl font-bold">Bebidas</h2>
        <p className="mt-1 text-sm text-muted">Gaseosas, aguas, cervezas. Se piden por cantidad.</p>
        <ul className="mt-5 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
          {products.map((p, pi) => (
            <li key={p.id} className="flex items-center gap-1 px-3 py-1.5">
              <Inline aria-label="Producto" value={p.name} onCommit={(name) => name.trim() && saveProduct({ ...p, name: name.trim() })} className={`flex-1 ${p.available ? '' : 'text-muted line-through'}`} />
              <span className="text-sm text-muted">$</span>
              <Inline aria-label={`Precio de ${p.name}`} money value={p.price} placeholder="0" onCommit={(v) => saveProduct({ ...p, price: parseMoney(v) })} className="w-24 text-right tabular-nums" />
              <Toggle checked={p.available} onChange={(available) => saveProduct({ ...p, available })} label="Disponible" />
              <div className="hidden sm:flex">
                <IconButton label="Subir" onClick={() => move('products', products, pi, -1)} disabled={pi === 0}><Icon name="up" /></IconButton>
                <IconButton label="Bajar" onClick={() => move('products', products, pi, 1)} disabled={pi === products.length - 1}><Icon name="down" /></IconButton>
              </div>
              <IconButton
                label={`Borrar ${p.name}`}
                className="hover:!text-red-700"
                onClick={async () => {
                  if (!(await ask({ title: `¿Borrar "${p.name}"?`, confirmLabel: 'Borrar', danger: true }))) return
                  patch((c) => ({
                    ...c,
                    products: c.products.filter((x) => x.id !== p.id),
                    combos: c.combos.map((x) => ({ ...x, productIds: x.productIds.filter((id) => id !== p.id) })),
                  }))
                  save(store.deleteProduct(p.id))
                }}
              >
                <Icon name="trash" />
              </IconButton>
            </li>
          ))}
          <li>
            <form onSubmit={addProduct} className="flex gap-2 p-2">
              <input value={newProduct} onChange={(e) => setNewProduct(e.target.value)} placeholder="Agregar producto…" className="min-w-0 flex-1 bg-transparent px-2 outline-none" />
              {newProduct.trim() && <Button type="submit" className="py-1.5">Agregar</Button>}
            </form>
          </li>
        </ul>
      </section>

      <ComboForm
        combo={editingCombo}
        catalog={catalog}
        onClose={() => setEditingCombo(null)}
        onSave={(c) => { saveCombo(c); setEditingCombo(null) }}
      />
      <PresetForm
        preset={editingPreset}
        catalog={catalog}
        onClose={() => setEditingPreset(null)}
        onSave={(p) => { savePreset(p); setEditingPreset(null) }}
      />
    </div>
  )
}

function AddRow({ placeholder, onAdd }: { placeholder: string; onAdd: (name: string) => void }) {
  const [v, setV] = useState('')
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onAdd(v.trim()); setV('') } }}
      className="flex items-center gap-2 border-t border-line px-3 py-2"
    >
      <Icon name="plus" className="size-4 text-muted" />
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent py-1 text-sm outline-none" />
      {v.trim() && <Button type="submit" className="px-3 py-1.5">Agregar</Button>}
    </form>
  )
}

function RuleEditor({ group, onChange }: { group: Group; onChange: (g: Group) => void }) {
  const nums = [0, 1, 2, 3, 4, 5]
  return (
    <div className="flex items-center gap-1.5 text-sm text-muted" title={ruleLabel(group)}>
      <label className="flex items-center gap-1">
        Mín.
        <Select
          size="sm"
          label={`Mínimo de ${group.name}`}
          value={group.minSelect}
          onChange={(minSelect) => onChange({ ...group, minSelect, maxSelect: group.maxSelect && group.maxSelect < minSelect ? minSelect : group.maxSelect })}
          options={nums.map((n) => ({ value: n, label: String(n), hint: n === 0 ? 'Opcional' : undefined }))}
        />
      </label>
      <label className="flex items-center gap-1">
        Máx.
        <Select
          size="sm"
          label={`Máximo de ${group.name}`}
          value={group.maxSelect}
          onChange={(maxSelect) => onChange({ ...group, maxSelect, minSelect: maxSelect && group.minSelect > maxSelect ? maxSelect : group.minSelect })}
          options={[{ value: 0, label: '∞', hint: 'Sin límite' }, ...nums.slice(1).map((n) => ({ value: n, label: String(n) }))]}
        />
      </label>
    </div>
  )
}

/** Cuántos van sin cargo y cuánto suma cada uno de más (ej. 2 toppings; después $1.000 c/u). */
function ExtraEditor({ group, onChange }: { group: Group; onChange: (g: Group) => void }) {
  const included = group.included ?? 0
  return (
    <div className="flex items-center gap-1.5 text-sm text-muted" title={extraLabel(group) ?? 'Todos sin cargo'}>
      <label className="flex items-center gap-1">
        Sin cargo
        <Select
          size="sm"
          label={`Cuántos van sin cargo en ${group.name}`}
          value={included}
          onChange={(n) => onChange({ ...group, included: n, extraPrice: n ? group.extraPrice ?? 0 : 0 })}
          options={[{ value: 0, label: 'Todos' }, ...[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))]}
        />
      </label>
      {included > 0 && (
        <label className="flex items-center gap-1">
          después +$
          <Inline aria-label={`Extra de cada uno en ${group.name}`} money value={group.extraPrice ?? 0} placeholder="0" onCommit={(v) => onChange({ ...group, extraPrice: parseMoney(v) })} className="w-16 text-right tabular-nums" />
          c/u
        </label>
      )}
    </div>
  )
}

function PresetForm({ preset, catalog, onClose, onSave }: {
  preset: Preset | null
  catalog: Catalog
  onClose: () => void
  onSave: (p: Preset) => void
}) {
  const [draft, setDraft] = useState<Preset | null>(preset)
  const [prev, setPrev] = useState(preset)
  if (prev !== preset) { setPrev(preset); setDraft(preset) }
  if (!draft) return <Modal open={false} onClose={onClose} title="">{null}</Modal>

  const err = validateSandwich(catalog.groups, catalog.options, draft.optionIds)
  const toggle = (o: Option, g: Group) => {
    const on = draft.optionIds.includes(o.id)
    let ids = draft.optionIds
    if (on) ids = ids.filter((x) => x !== o.id)
    else if (g.maxSelect === 1) ids = [...ids.filter((x) => catalog.options.find((y) => y.id === x)?.groupId !== g.id), o.id]
    else ids = [...ids, o.id]
    setDraft({ ...draft, optionIds: ids })
  }

  return (
    <Modal open onClose={onClose} title={draft.name ? draft.name : 'Nuevo de la casa'}>
      <form
        onSubmit={(e) => { e.preventDefault(); onSave({ ...draft, name: draft.name.trim(), description: draft.description.trim() }) }}
        className="space-y-4"
      >
        <Field label="Nombre">
          <input required autoFocus value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputClass} placeholder="Jamón y queso" />
        </Field>
        <Field label="Descripción">
          <input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className={inputClass} placeholder="Jamón cocido, tybo y mayo" />
        </Field>
        {catalog.groups.map((g) => (
          <fieldset key={g.id}>
            <legend className="mb-1.5 text-sm font-medium">
              {g.name} <span className="font-normal text-muted">· {ruleLabel(g)}</span>
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {catalog.options.filter((o) => o.groupId === g.id).map((o) => {
                const on = draft.optionIds.includes(o.id)
                return (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(o, g)}
                    className={`rounded-full px-3 py-1 text-sm font-medium ring-1 transition ${on ? 'bg-ink text-paper ring-ink' : 'bg-card ring-line hover:ring-muted/50'} ${o.available ? '' : 'opacity-50'}`}
                  >
                    {o.name}
                  </button>
                )
              })}
            </div>
          </fieldset>
        ))}
        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          <div>
            <p className="font-display text-2xl font-bold tabular-nums">{formatPrice(sandwichPrice(catalog, draft.optionIds))}</p>
            {err && <p className="text-sm text-amber-700">{err}</p>}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={!draft.name.trim()}>Guardar</Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

function ComboForm({ combo, catalog, onClose, onSave }: {
  combo: Combo | null
  catalog: Catalog
  onClose: () => void
  onSave: (c: Combo) => void
}) {
  const [draft, setDraft] = useState<Combo | null>(combo)
  const [price, setPrice] = useState(showMoney(combo?.price ?? 0))
  const [prev, setPrev] = useState(combo)
  if (prev !== combo) { setPrev(combo); setDraft(combo); setPrice(showMoney(combo?.price ?? 0)) }
  if (!draft) return <Modal open={false} onClose={onClose} title="">{null}</Modal>

  const regular = comboRegularPrice(catalog, draft)
  const value = parseMoney(price)
  const preset = catalog.presets.find((p) => p.id === draft.presetId)
  const toggleProduct = (id: string) =>
    setDraft({ ...draft, productIds: draft.productIds.includes(id) ? draft.productIds.filter((x) => x !== id) : [...draft.productIds, id] })

  return (
    <Modal open onClose={onClose} title={draft.name || 'Nuevo combo'}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSave({ ...draft, name: draft.name.trim(), description: draft.description.trim(), price: value })
        }}
        className="space-y-4"
      >
        <Field label="Nombre">
          <input required autoFocus value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputClass} placeholder="Combo Jamón y queso" />
        </Field>
        <Field label="Sánguche">
          <Select
            label="Sánguche del combo"
            value={draft.presetId}
            onChange={(presetId) => setDraft({ ...draft, presetId })}
            className="w-full"
            options={catalog.presets.map((p) => ({ value: p.id, label: p.name, hint: formatPrice(sandwichPrice(catalog, p.optionIds)) }))}
          />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Viene con</legend>
          <div className="flex flex-wrap gap-1.5">
            {catalog.products.map((p) => {
              const on = draft.productIds.includes(p.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleProduct(p.id)}
                  className={`rounded-full px-3 py-1 text-sm font-medium ring-1 transition ${on ? 'bg-ink text-paper ring-ink' : 'bg-card ring-line hover:ring-muted/50'}`}
                >
                  {p.name} <span className="opacity-60">{formatPrice(p.price)}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 items-end gap-3">
          <Field label="Precio del combo">
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">$</span>
              <input required inputMode="decimal" value={price} onChange={(e) => setPrice(maskMoney(e.target.value))} className={`${inputClass} pl-7 tabular-nums`} />
            </div>
          </Field>
          <div className="pb-2 text-sm">
            <p className="text-muted">Por separado: <span className="tabular-nums">{formatPrice(regular)}</span></p>
            {value > 0 && (
              <p className={`font-semibold ${regular > value ? 'text-emerald-700' : 'text-amber-700'}`}>
                {regular > value ? `Ahorra ${formatPrice(regular - value)} (${Math.round((1 - value / regular) * 100)}%)` : 'No tiene descuento'}
              </p>
            )}
          </div>
        </div>
        {preset && <p className="text-xs text-muted">Lleva: {preset.optionIds.map((id) => catalog.options.find((o) => o.id === id)?.name).filter(Boolean).join(', ')}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={!draft.name.trim() || !draft.presetId || value <= 0}>Guardar</Button>
        </div>
      </form>
    </Modal>
  )
}
