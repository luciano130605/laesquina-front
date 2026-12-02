import type { ReactNode } from 'react'

/**
 * Contenido que se despliega con animación (altura + fundido), sin medir nada:
 * la grilla pasa de 0fr a 1fr. Cerrado no se puede enfocar ni lo lee el lector de pantalla.
 */
export default function Collapse({ open, children, id }: { open: boolean; children: ReactNode; id?: string }) {
  return (
    <div id={id} className={`collapse-box ${open ? 'is-open' : ''}`} aria-hidden={!open} inert={!open}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  )
}
