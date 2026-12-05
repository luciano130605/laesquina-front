import { useState } from 'react'
import type { Catalog, Group } from '../lib/types'
import { extraLabel, isModified, ruleLabel, sandwichPrice, validateSandwich } from '../lib/pricing'
import { formatDelta, formatPrice } from '../lib/format'
import { useTitle } from '../lib/hooks'
import { Icon } from './ui'
import Screen from './Screen'
import { useConfirm } from './Confirm'

type Props = {
  catalog: Catalog
  initial: { presetId: string | null; optionIds: string[]; editKey: string | null }
  onCancel: () => void
  onDone: (optionIds: string[], presetId: string | null) => void
  /** Aviso arriba (ej. "Para el Clásico + bebida: un sánguche de $6.500"). */
  note?: string
}

/**
 * Armado paso a paso: un grupo por pantalla (Pan → Fiambre → … ) y al
 * final "Revisá tu sánguche", donde se ve todo junto y se puede volver a
 * cualquier paso. Si viene de un "de la casa", arranca con todo cargado.
 */
export default function Builder({ catalog, initial, onCancel, onDone, note }: Props) {
  const groups = catalog.groups.filter((g) => catalog.options.some((o) => o.groupId === g.id))
  const reviewStep = groups.length
  const [step, setStep] = useState(0)
  const [backToReview, setBackToReview] = useState(false)
  const [ids, setIds] = useState<string[]>(() => {
    // Sacamos lo que se agotó desde que se armó.
    const ok = new Set(catalog.options.filter((o) => o.available).map((o) => o.id))
    return initial.optionIds.filter((id) => ok.has(id))
  })

  const ask = useConfirm()
  const editing = !!initial.editKey
  /** La cruz: si ya eligió algo, pregunta antes de tirar lo armado. */
  const close = async () => {
    const changed = editing ? isModified(initial.optionIds, ids) : ids.length > 0
    if (changed) {
      const ok = await ask({
        title: editing ? '¿Descartar los cambios?' : '¿Salir sin agregar el sánguche?',
        message: editing ? 'Tu sánguche queda como estaba antes de editarlo.' : 'Se pierde lo que fuiste armando.',
        confirmLabel: editing ? 'Descartar' : 'Salir',
        cancelLabel: 'Seguir armando',
        danger: true,
      })
      if (!ok) return
    }
    onCancel()
  }

  const price = sandwichPrice(catalog, ids)
  const preset = initial.presetId ? catalog.presets.find((p) => p.id === initial.presetId) : null
  const modified = preset ? isModified(preset.optionIds, ids) : false
  const title = preset ? preset.name : 'Tu sánguche'

  useTitle(`${step === reviewStep ? 'Revisá tu sánguche' : groups[step]?.name ?? 'Armá tu sánguche'} · ${catalog.shop.name}`)

  const optionsOf = (g: Group) => catalog.options.filter((o) => o.groupId === g.id)

  const goTo = (i: number, fromReview = false) => {
    setBackToReview(fromReview)
    setStep(i)
  }

  const top = (backLabel: string, onBack: () => void, caption: string) => (
    <header className="px-5 pt-4 pb-3">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="-ml-2 flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-muted">
          <Icon name="back" /> {backLabel}
        </button>
        <button onClick={close} aria-label="Cancelar" className="grid size-9 place-items-center rounded-full text-muted hover:bg-ink/5">
          <Icon name="x" />
        </button>
      </div>
      <div className="mt-2.5 flex gap-1" aria-hidden>
        {[...groups, null].map((g, i) => (
          <span key={g?.id ?? 'rev'} className={`h-1.5 flex-1 rounded-full transition ${i <= step ? 'bg-[var(--accent)]' : 'bg-line'}`} />
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">{caption}</p>
      {note && <p className="mt-2 rounded-lg bg-[var(--accent)]/15 px-3 py-1.5 text-xs font-semibold ring-1 ring-[var(--accent)]/40">{note}</p>}
    </header>
  )

  // ---------- Último paso: revisión ----------
  if (step === reviewStep) {
    const err = validateSandwich(catalog.groups, catalog.options, ids)
    return (
      <Screen
        top={top(groups[reviewStep - 1]?.name ?? 'Volver', () => goTo(reviewStep - 1), `${title}${modified ? ' (modificado)' : ''} · último paso`)}
        bottom={
          <button
            onClick={() => !err && onDone(ids, initial.presetId)}
            disabled={!!err}
            className="flex w-full items-center justify-between rounded-2xl bg-[var(--accent)] px-5 py-4 font-bold text-[var(--on-accent)] transition disabled:opacity-40"
          >
            <span>{initial.editKey ? 'Guardar cambios' : 'Agregar al pedido'}</span>
            {price > 0 && <span className="tabular-nums">{formatPrice(price)}</span>}
          </button>
        }
        className="px-5 pb-4"
      >
        <h1 className="titulo text-[1.6rem]">Revisá tu sánguche</h1>
        <p className="mt-0.5 text-sm text-muted">Tocá un paso para cambiarlo</p>

        <ul className="mt-4 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
          {groups.map((g, i) => {
            const chosen = optionsOf(g).filter((o) => ids.includes(o.id))
            return (
              <li key={g.id}>
                <button onClick={() => goTo(i, true)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <span className="w-20 shrink-0 text-sm text-muted">{g.name}</span>
                  <span className={`min-w-0 flex-1 ${chosen.length ? 'font-semibold' : 'text-muted'}`}>
                    {chosen.length ? chosen.map((o) => o.name).join(', ') : 'Nada'}
                  </span>
                  <Icon name="edit" className="size-4 shrink-0 text-muted" />
                </button>
              </li>
            )
          })}
        </ul>
        {err && <p className="mt-3 text-sm font-medium text-[var(--accent)]">{err}</p>}
      </Screen>
    )
  }

  // ---------- Un paso por grupo ----------
  const group = groups[step]
  const options = optionsOf(group)
  const chosenHere = options.filter((o) => ids.includes(o.id))
  const single = group.maxSelect === 1
  const full = group.maxSelect > 0 && chosenHere.length >= group.maxSelect
  const missing = Math.max(0, group.minSelect - chosenHere.length)
  // Con muchas opciones usamos dos columnas para que entren sin scrollear.
  const twoCols = options.length > 6
  // Pasado lo que va sin cargo, cada uno suma el extra (ej. 2 toppings; el 3.º, +$1.000).
  const extra = group.extraPrice && group.included ? group.extraPrice : 0
  const pickedHere = ids.filter((id) => options.some((o) => o.id === id))
  const deltaOf = (id: string, price: number) => {
    if (!extra) return price
    const at = pickedHere.indexOf(id)
    return price + ((at === -1 ? pickedHere.length : at) >= group.included! ? extra : 0)
  }

  function toggle(id: string) {
    if (ids.includes(id)) return setIds(ids.filter((x) => x !== id))
    if (single) return setIds([...ids.filter((x) => !options.some((o) => o.id === x)), id])
    if (full) return
    setIds([...ids, id])
  }

  function next() {
    if (missing > 0) return
    goTo(backToReview ? reviewStep : step + 1)
  }

  const nextLabel =
    missing > 0
      ? `Elegí ${single ? 'una opción' : missing}`
      : backToReview
        ? 'Listo'
        : chosenHere.length === 0 && group.minSelect === 0
          ? 'Saltear'
          : 'Siguiente'

  return (
    <Screen
      top={top(
        backToReview ? 'Revisión' : step === 0 ? 'Volver' : groups[step - 1].name,
        () => (backToReview ? goTo(reviewStep) : step === 0 ? close() : goTo(step - 1)),
        `${title}${modified ? ' (modificado)' : ''} · paso ${step + 1} de ${groups.length + 1}`,
      )}
      bottom={
        <button
          onClick={next}
          disabled={missing > 0}
          className="flex w-full items-center justify-between rounded-2xl bg-[var(--accent)] px-5 py-4 font-bold text-[var(--on-accent)] transition disabled:opacity-40"
        >
          <span className="flex items-center gap-1.5">{nextLabel}</span>
          {price > 0 && <span className="tabular-nums">{formatPrice(price)}</span>}
        </button>
      }
      className="px-5 pb-4"
    >
      <h1 className="flex items-center gap-3 text-[1.6rem]">
        <span className="paso text-[1.1rem]">{step + 1}</span>
        <span className="titulo">{group.name}</span>
      </h1>
      <p className={`mt-1.5 text-sm font-medium ${missing > 0 ? 'text-[var(--accent)]' : 'text-muted'}`}>
        {ruleLabel(group)}
        {extraLabel(group) && <span className="text-muted"> · {extraLabel(group)}</span>}
      </p>
      <ul
        className={`mt-4 ${twoCols ? 'grid grid-cols-2 gap-2' : 'space-y-2'}`}
        role={single ? 'radiogroup' : 'group'}
        aria-label={group.name}
      >
        {options.map((o) => {
          const on = ids.includes(o.id)
          const disabled = !o.available || (!on && full && !single)
          return (
            <li key={o.id}>
              <button
                role={single ? 'radio' : 'checkbox'}
                aria-checked={on}
                disabled={disabled}
                onClick={() => toggle(o.id)}
                className={`flex w-full items-center gap-3 rounded-2xl text-left transition active:scale-[.99] ${
                  twoCols ? 'h-full min-h-14 px-3 py-2.5' : 'px-4 py-3'
                } ${on ? 'bg-card ring-2 ring-[var(--accent)]' : 'bg-card ring-1 ring-line'} ${disabled ? 'opacity-40' : ''}`}
              >
                <span
                  className={`grid size-5 shrink-0 place-items-center border-2 ${single ? 'rounded-full' : 'rounded-md'} ${
                    on ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-line'
                  }`}
                >
                  {on && <Icon name="check" className="size-3 text-[var(--on-accent)]" strokeWidth={3} />}
                </span>
                <span className={`min-w-0 flex-1 ${twoCols ? 'leading-tight' : ''}`}>
                  <span className={`block font-semibold ${twoCols ? 'text-[15px]' : 'text-base'}`}>{o.name}</span>
                  {twoCols && (
                    <span className={`block text-xs tabular-nums ${on ? 'text-[var(--accent)]' : 'text-muted'}`}>
                      {!o.available ? 'Agotado' : formatDelta(deltaOf(o.id, o.price)) || 'Sin cargo'}
                    </span>
                  )}
                </span>
                {!twoCols && (
                  <span className={`text-sm tabular-nums ${on ? 'text-[var(--accent)]' : 'text-muted'}`}>
                    {!o.available ? 'Agotado' : formatDelta(deltaOf(o.id, o.price))}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </Screen>
  )
}
