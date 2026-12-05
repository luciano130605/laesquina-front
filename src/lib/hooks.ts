import { useEffect, useRef, useState } from 'react'

/**
 * Ejecuta `fn` ahora y cada `ms`. Se pausa con la pestaña oculta y
 * vuelve a consultar apenas se muestra. Con `ms` en 0 la ejecuta una sola vez
 * (lo demás llega por WebSocket).
 */
export function usePolling(fn: () => void | Promise<void>, ms: number, deps: unknown[] = []) {
  const ref = useRef(fn)
  ref.current = fn

  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      if (!alive) return
      if (document.visibilityState === 'visible' || ms <= 0) {
        try { await ref.current() } catch { /* se reintenta en el próximo tick */ }
      }
      if (ms > 0) timer = setTimeout(tick, ms)
    }
    if (ms <= 0) {
      void tick()
      return () => { alive = false }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') { clearTimeout(timer); tick() }
    }
    tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, ...deps])
}

/** Re-renderiza cada `ms` para que los "hace 3 min" se actualicen. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

/** Título de la pestaña del navegador. */
export function useTitle(title: string | null | undefined) {
  useEffect(() => {
    if (title) document.title = title
  }, [title])
}
