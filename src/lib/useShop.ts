import { useEffect, useState } from 'react'
import { store } from './store'
import type { Shop } from './types'

/** Los datos del local (nombre, logo, color) para las pantallas del cliente que no son el menú. */
let cache: Shop | null = null

export function useShop() {
  const [shop, setShop] = useState<Shop | null>(cache)
  useEffect(() => {
    if (cache) return
    store.getPublicCatalog().then((c) => { cache = c.shop; setShop(c.shop) }).catch(() => {})
  }, [])
  return shop
}
