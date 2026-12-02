import type { ReactNode } from 'react'

/**
 * Pantalla completa para el celular: encabezado arriba, botón abajo y el
 * contenido en el medio. La página nunca scrollea; solo el medio, y solo
 * si el contenido no entra.
 */
export default function Screen({
  top,
  bottom,
  children,
  className = '',
}: {
  top?: ReactNode
  bottom?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className="flex h-dvh flex-col">
      {top && <div className="shrink-0">{top}</div>}
      <main className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${className}`}>{children}</main>
      {bottom && (
        <footer className="shrink-0 border-t border-line/70 bg-paper px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          {bottom}
        </footer>
      )}
    </div>
  )
}
