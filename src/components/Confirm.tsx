import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { type IconName } from './ui'

/**
 * Diálogo de confirmación propio (reemplaza al `confirm()` del navegador).
 *
 *   const confirm = useConfirm()
 *   if (!(await confirm({ title: '¿Borrar "Salame"?', confirmLabel: 'Borrar', danger: true }))) return
 */
export type ConfirmOptions = {
  title: string
  message?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  /** Acción que borra o no se puede deshacer: botón rojo. */
  danger?: boolean
  icon?: IconName
}

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void }

const ConfirmContext = createContext<((o: ConfirmOptions) => Promise<boolean>) | null>(null)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null)

  const confirm = useCallback(
    (o: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setPending((prev) => {
          prev?.resolve(false) // si había otro abierto, se cancela
          return { ...o, resolve }
        })
      }),
    [],
  )

  const close = (ok: boolean) => {
    pending?.resolve(ok)
    setPending(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && <ConfirmDialog {...pending} onClose={close} />}
    </ConfirmContext.Provider>
  )
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm tiene que estar dentro de <ConfirmProvider>')
  return ctx
}

function ConfirmDialog({ title, message, confirmLabel = 'Confirmar', cancelLabel = 'Volver', danger, icon: _icon, onClose }: ConfirmOptions & { onClose: (ok: boolean) => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    // El foco arranca en "Volver": un Enter apurado no borra nada.
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(false) }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-3 sm:items-center" role="alertdialog" aria-modal aria-labelledby="confirm-title" aria-describedby={message ? 'confirm-text' : undefined}>
      <div className="animate-fade absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={() => onClose(false)} />
      <div className="animate-sheet relative w-full max-w-sm rounded-3xl bg-paper p-6 text-ink shadow-2xl ring-1 ring-line">
        <h2 id="confirm-title" className="mt-4 font-display text-xl leading-tight font-bold">{title}</h2>
        {message && <div id="confirm-text" className="mt-2 text-[15px] leading-snug text-muted">{message}</div>}
        <div className="mt-6 grid grid-cols-2 gap-2">
          <button
            ref={cancelRef}
            onClick={() => onClose(false)}
            className="rounded-2xl bg-card py-3 font-semibold ring-1 ring-line hover:ring-muted/50"
          >
            {cancelLabel}
          </button>
          <button
            onClick={() => onClose(true)}
            className={`rounded-2xl py-3 font-bold ${danger ? 'bg-[#b42318] text-white hover:bg-[#9a1d13]' : 'bg-primary text-on-primary hover:bg-primary/85'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
