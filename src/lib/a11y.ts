import { useEffect, useState, useSyncExternalStore } from 'react'

const KEY = 'sanguche:a11y'
const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

/**
 * Modo accesible del cliente: letra más grande y más contraste.
 * La clase se pone en <html> solo mientras está abierta una pantalla del cliente,
 * así no agranda el panel si el dueño lo prueba en la misma compu.
 */
export function useA11y(): [boolean, () => void] {
  const [on, setOn] = useState(read)
  useEffect(() => {
    document.documentElement.classList.toggle('a11y', on)
    return () => document.documentElement.classList.remove('a11y')
  }, [on])
  const toggle = () => {
    const v = !on
    setOn(v)
    try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* sin espacio */ }
  }
  return [on, toggle]
}

const subscribe = (cb: () => void) => {
  const obs = new MutationObserver(cb)
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => obs.disconnect()
}

/** Si el modo accesible está prendido ahora (para pantallas que no reciben el `a11y` por props). */
export function useA11yOn() {
  return useSyncExternalStore(subscribe, () => document.documentElement.classList.contains('a11y'), () => false)
}
