import { apiAsset } from '../lib/store'
import { createPortal } from 'react-dom'
import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Add01Icon, Alert02Icon, ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon, ArrowUp01Icon, Cancel01Icon,
  Cash01Icon, CashierIcon, CheckmarkCircle02Icon, ChefHatIcon, Clock01Icon, Comment01Icon, Copy01Icon,
  Delete02Icon, DeliveryBox01Icon, Download04Icon, DrinkIcon, FrenchFries02Icon, Invoice01Icon, LinkSquare02Icon,
  Logout01Icon, MinusSignIcon, Notification03Icon, PencilEdit02Icon, PrinterIcon, QrCodeIcon, RefreshIcon,
  SandwichIcon, Search01Icon, Settings02Icon, ShoppingBag01Icon, SmartPhone01Icon, StarIcon, Store01Icon,
  Tick02Icon, Tv01Icon, Undo02Icon, UserIcon, DiscountTag01Icon,
  Timer02Icon, PackageIcon, ViewIcon, ViewOffSlashIcon, Tablet01Icon, FullScreenIcon, InstagramIcon, UserGroupIcon,
  PinIcon,
  GoogleMapsIcon,
  RepeatIcon,
} from '@hugeicons/core-free-icons'

export const inputClass =
  'w-full rounded-xl border border-line bg-card px-3 py-2.5 text-[15px] outline-none transition placeholder:text-muted/70 focus:border-ink/50 focus:bg-card focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-ink)_8%,transparent)]'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'destructive'

const variants: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary/85',
  secondary: 'bg-card text-ink ring-1 ring-line hover:ring-muted/50',
  ghost: 'text-ink hover:bg-ink/5',
  danger: 'text-red-700 hover:bg-red-50',
  destructive: 'bg-red-700 text-white hover:bg-red-800',
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${variants[variant]} ${className}`}
    />
  )
}

export function IconButton({
  label,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`grid size-8 place-items-center rounded-lg text-muted transition hover:bg-ink/5 hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent ${className}`}
    >
      {children}
    </button>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-10 shrink-0 rounded-full transition ${checked ? 'bg-emerald-600' : 'bg-line'}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition ${checked ? 'translate-x-4' : ''}`}
      />
    </button>
  )
}

/**
 * Casilla propia (en vez de la del navegador). Por dentro sigue siendo un checkbox de verdad,
 * así que anda con teclado, con lector de pantalla y tocando el texto.
 */
export function Checkbox({ checked, onChange, disabled = false, children, className = '' }: {
  checked: boolean
  /** `shift`: si lo tocaron con Shift apretado (para marcar o desmarcar todos de una). */
  onChange: (v: boolean, opts: { shift: boolean }) => void
  disabled?: boolean
  children?: ReactNode
  className?: string
}) {
  return (
    <label className={`inline-flex items-center gap-2 select-none ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${className}`}>
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        // El cambio de una casilla viene de un clic (o de la barra espaciadora): ahí se ve si había Shift.
        onChange={(e) => onChange(e.target.checked, { shift: (e.nativeEvent as MouseEvent).shiftKey === true })}
      />
      <span
        aria-hidden
        className="grid size-5 shrink-0 place-items-center rounded-md border-2 border-line bg-card transition peer-checked:border-[var(--accent)] peer-checked:bg-[var(--accent)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink peer-active:scale-90"
      >
        {/* El tilde dibujado con dos bordes: sin íconos. */}
        <span className={`mb-0.5 h-2.5 w-1.5 rotate-45 border-r-2 border-b-2 border-[var(--on-accent)] transition-transform duration-150 ${checked ? 'scale-100' : 'scale-0'}`} />
      </span>
      {children}
    </label>
  )
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  if (!open) return null
  // Se dibuja en <body>: así ningún contenedor de la página (encabezados, QR) le queda encima.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal aria-label={title}>
      <div className="animate-fade absolute inset-0 bg-ink/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="animate-sheet relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-paper p-6 text-ink shadow-2xl sm:max-w-lg sm:rounded-3xl">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="font-display text-2xl font-bold">{title}</h2>
          <IconButton label="Cerrar" onClick={onClose}>
            <Icon name="x" />
          </IconButton>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

const ICONS = {
  up: ArrowUp01Icon,
  down: ArrowDown01Icon,
  edit: PencilEdit02Icon,
  trash: Delete02Icon,
  x: Cancel01Icon,
  plus: Add01Icon,
  minus: MinusSignIcon,
  ext: LinkSquare02Icon,
  check: Tick02Icon,
  back: ArrowLeft01Icon,
  next: ArrowRight01Icon,
  search: Search01Icon,
  store: Store01Icon,
  chef: ChefHatIcon,
  tv: Tv01Icon,
  phone: SmartPhone01Icon,
  qr: QrCodeIcon,
  cash: Cash01Icon,
  cashier: CashierIcon,
  clock: Clock01Icon,
  alert: Alert02Icon,
  sandwich: SandwichIcon,
  fries: FrenchFries02Icon,
  drink: DrinkIcon,
  receipt: Invoice01Icon,
  Pin: PinIcon,
  star: StarIcon,
  comment: Comment01Icon,
  bell: Notification03Icon,
  undo: Undo02Icon,
  bag: ShoppingBag01Icon,
  user: UserIcon,
  logout: Logout01Icon,
  download: Download04Icon,
  print: PrinterIcon,
  copy: Copy01Icon,
  done: CheckmarkCircle02Icon,
  delivered: DeliveryBox01Icon,
  refresh: RefreshIcon,
  repeat: RepeatIcon,
  settings: Settings02Icon,
  promo: DiscountTag01Icon,
  timer: Timer02Icon,
  combo: PackageIcon,
  eye: ViewIcon,
  eyeOff: ViewOffSlashIcon,
  tablet: Tablet01Icon,
  fullscreen: FullScreenIcon,
  instagram: InstagramIcon,
  google: GoogleMapsIcon,
  group: UserGroupIcon,
} as const

export type IconName = keyof typeof ICONS

export function Icon({
  name,
  className = 'size-4',
  strokeWidth = 1.8,
  filled = false,
}: {
  name: IconName
  className?: string
  strokeWidth?: number
  /** Relleno con el color actual (para estrellas). */
  filled?: boolean
}) {
  return (
    <HugeiconsIcon
      icon={ICONS[name]}
      className={className}
      strokeWidth={strokeWidth}
      fill={filled ? 'currentColor' : 'none'}
      aria-hidden
    />
  )
}

/** Campo de contraseña con botón para verla. */
export function PasswordInput({ className = '', ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className={`${inputClass} pr-11 ${className}`} />
      <button
        type="button"
        onClick={() => setVisible(!visible)}
        aria-label={visible ? 'Ocultar contraseña' : 'Ver contraseña'}
        aria-pressed={visible}
        title={visible ? 'Ocultar contraseña' : 'Ver contraseña'}
        className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-ink/5 hover:text-ink"
      >
        <Icon name={visible ? 'eyeOff' : 'eye'} className="size-5" />
      </button>
    </div>
  )
}

/** Puntito "En vivo" para las pantallas que se actualizan solas. */
export function LiveBadge({ live, dark = false }: { live: boolean; dark?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold normal-case tracking-normal ${dark ? 'text-white/60' : 'text-muted'}`}
      title={live ? 'Conectado: los pedidos aparecen al instante' : 'Actualizando cada pocos segundos'}
    >
      <span className={`size-2 rounded-full ${live ? 'animate-pulse bg-emerald-500' : dark ? 'bg-white/30' : 'bg-line'}`} />
      {live ? 'En vivo' : 'Actualizando'}
    </span>
  )
}

/** Logo del local; si no tiene, la inicial sobre el color del local. */
export function ShopLogo({ url, name, className = 'size-12', initialClass = 'text-2xl rounded-xl' }: {
  url?: string | null
  name: string
  className?: string
  /** Tamaño y forma de la inicial cuando no hay logo. */
  initialClass?: string
}) {
  if (url) return <img src={apiAsset(url)!} alt={`Logo de ${name}`} className={`shrink-0 object-contain ${className}`} />
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center bg-[var(--accent)] font-display font-extrabold text-[var(--on-accent)] ${className} ${initialClass}`}>
      {name.trim().charAt(0).toUpperCase() || '·'}
    </span>
  )
}

/** Botón "Aa" para el modo accesible (letra grande y más contraste). */
export function A11yToggle({ on, onToggle, tone = 'light', iconOnly = false }: { on: boolean; onToggle: () => void; tone?: 'light' | 'dark'; iconOnly?: boolean }) {
  // Solo el ícono, redondo y con el fondo desenfocado (para ir arriba de una foto o un dibujo).
  if (iconOnly)
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={on}
        aria-label={on ? 'Volver a la letra normal' : 'Letra más grande y más contraste'}
        title={on ? 'Volver a la letra normal' : 'Letra más grande y más contraste'}
        className={`grid size-9 shrink-0 place-items-center rounded-full ring-1 backdrop-blur-md transition ${
          on ? 'bg-[var(--accent)] text-[var(--on-accent)] ring-[var(--accent)]' : 'bg-black/35 text-white ring-white/20'
        }`}
      >
        <span aria-hidden className="font-display leading-none font-bold"><span className="text-[0.7rem]">A</span><span className="text-[0.95rem]">A</span></span>
      </button>
    )
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      title={on ? 'Volver a la letra normal' : 'Letra más grande y más contraste'}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold ring-1 transition ${
        on
          ? 'bg-ink text-paper ring-ink'
          : tone === 'dark' ? 'text-white ring-white/40' : 'bg-card text-ink ring-line'
      }`}
    >
      <span aria-hidden className="font-display leading-none"><span className="text-xs">A</span><span className="text-base">A</span></span>
      <span>{on ? 'Letra grande' : 'Letra'}</span>
    </button>
  )
}
