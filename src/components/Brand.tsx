import { ShopLogo } from './ui'

/**
 * Marca del local como en la carta: el nombre en mayúsculas, grueso y espaciado,
 * y abajo "FIAMBRERÍA" entre dos líneas finas amarillas. Si subieron un logo
 * (Panel → Local) va al lado. Sale del nombre configurado: si lo cambian se ve al toque.
 */
export default function Brand({ name, logoUrl, className = 'text-2xl', light = false, sub = false }: {
  name: string
  logoUrl?: string | null
  className?: string
  light?: boolean
  /** Mostrar "FIAMBRERÍA" debajo (para los tamaños grandes). */
  sub?: boolean
}) {
  return (
    <span className={`inline-flex items-center gap-[0.4em] font-display leading-none font-bold ${light ? 'text-cream' : 'text-ink'} ${className}`}>
      {/* El logo acompaña al tamaño del nombre. */}
      {logoUrl && <ShopLogo url={logoUrl} name={name} className={`${sub ? 'size-[1.7em]' : 'size-[1.3em]'} rounded-[0.25em] bg-white/90 p-[0.08em]`} />}
      <span className="inline-flex flex-col items-stretch">
        <span className="tracking-[0.08em] uppercase">{name}</span>
        {sub && (
          <span className="mt-[0.3em] flex items-center gap-[0.6em] text-[max(0.24em,0.6rem)] font-semibold tracking-[0.35em] text-[var(--accent)] uppercase">
            <span className="h-px flex-1 bg-current" />
            Fiambrería
            <span className="h-px flex-1 bg-current" />
          </span>
        )}
      </span>
    </span>
  )
}
