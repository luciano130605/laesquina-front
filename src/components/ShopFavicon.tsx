import { useCallback, useEffect, useState } from 'react'
import { apiAsset, store } from '../lib/store'
import { useLive } from '../lib/live'

/** Cambia el ícono de la pestaña (y el de "agregar a inicio") por el logo del local, si lo subieron. */
export default function ShopFavicon() {
  const [logo, setLogo] = useState<string | null>(null)

  const load = useCallback(() => {
    store.getPublicCatalog().then((c) => setLogo(apiAsset(c.shop.logoUrl))).catch(() => {})
  }, [])
  useEffect(load, [load])
  // Si lo cambian desde el panel, se actualiza al toque.
  useLive(load, ['catalog'])

  useEffect(() => {
    const set = (rel: string, href: string, type?: string) => {
      let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
      if (!el) {
        el = document.createElement('link')
        el.rel = rel
        document.head.appendChild(el)
      }
      el.href = href
      if (type) el.type = type
      else el.removeAttribute('type')
    }
    if (logo) {
      set('icon', logo)
      set('apple-touch-icon', logo)
    } else {
      set('icon', '/favicon.svg', 'image/svg+xml')
      set('apple-touch-icon', '/icon-180.png')
    }
  }, [logo])

  return null
}
