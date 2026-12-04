/*
 * Service worker de La Esquina.
 * 1) Guarda la app, las letras, los íconos y el menú en el celular: la segunda vez abre al
 *    instante y, con poca señal, igual muestra el menú.
 * 2) Muestra la notificación de "pedido listo".
 *
 * Qué se guarda y cómo:
 * - /assets/* (los archivos de la app, con el hash en el nombre): del celular primero, nunca cambian.
 * - La página (index.html): de internet primero; si tarda más de 3 s o no hay señal, la guardada.
 * - El menú (/public/catalog): de internet primero (precios al día); si tarda más de 2,5 s o no
 *   hay señal, el último guardado, y se actualiza solo cuando llega.
 * - Letras (Google Fonts) e íconos: del celular primero (la hoja de las letras se renueva sola).
 * Nunca se guardan pedidos, la cuenta, el panel ni nada que no sea GET.
 */

const VERSION = 'v1'
const SHELL = `le-shell-${VERSION}`
const ASSETS = `le-assets-${VERSION}`
const STATIC = `le-static-${VERSION}`
const MENU = `le-menu-${VERSION}`
const KEEP = [SHELL, ASSETS, STATIC, MENU]
const MAX_ASSETS = 80

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(precache().catch(() => {}))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter((n) => n.startsWith('le-') && !KEEP.includes(n)).map((n) => caches.delete(n)))
    await self.clients.claim()
  })())
})

/** Baja la página y los archivos que usa de entrada (así ya la primera vez queda todo guardado). */
async function precache() {
  const res = await fetch('/', { cache: 'no-store' })
  if (!res.ok) return
  const html = await res.clone().text()
  await (await caches.open(SHELL)).put('/', res)
  const files = [...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]))]
  const assets = await caches.open(ASSETS)
  await Promise.all(files.map((f) => assets.add(f).catch(() => {})))
  const icons = await caches.open(STATIC)
  await Promise.all(['/favicon.svg', '/icon-192.png', '/badge-96.png', '/deli-pattern.svg'].map((f) => icons.add(f).catch(() => {})))
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // La página (cualquier ruta de la app es la misma index.html).
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(page(event))
    return
  }
  // El menú.
  if (url.pathname.endsWith('/public/catalog')) {
    event.respondWith(menu(event))
    return
  }
  // Archivos de la app: tienen el hash en el nombre, no cambian nunca.
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(req, ASSETS, true))
    return
  }
  // Letras de Google: los archivos de letra no cambian; la hoja de estilos se renueva sola.
  if (url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(req, STATIC))
    return
  }
  if (url.hostname === 'fonts.googleapis.com') {
    event.respondWith(staleWhileRevalidate(event, STATIC))
    return
  }
  // Íconos e imágenes propios.
  if (url.origin === self.location.origin && /\.(?:svg|png|ico|webp|jpg)$/.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event, STATIC))
  }
})

const timeout = (ms) => new Promise((resolve) => setTimeout(() => resolve(null), ms))

/** Internet primero con tiempo límite; si no, lo guardado. Lo que llega tarde igual se guarda. */
async function networkFirst(event, cacheName, key, ms) {
  const cache = await caches.open(cacheName)
  const network = fetch(event.request).then(async (res) => {
    if (res.ok) await cache.put(key, res.clone())
    return res
  })
  event.waitUntil(network.catch(() => {}))
  const fast = await Promise.race([network.catch(() => null), timeout(ms)])
  if (fast) return fast
  const saved = await cache.match(key)
  if (saved) return saved
  return network // no hay nada guardado: esperamos lo que diga internet (o el error)
}

const page = (event) => networkFirst(event, SHELL, '/', 3000)
const menu = (event) => networkFirst(event, MENU, 'catalog', 2500)

async function cacheFirst(req, cacheName, trim = false) {
  const cache = await caches.open(cacheName)
  const saved = await cache.match(req)
  if (saved) return saved
  const res = await fetch(req)
  if (res.ok) {
    await cache.put(req, res.clone())
    if (trim) trimCache(cache)
  }
  return res
}

async function staleWhileRevalidate(event, cacheName) {
  const cache = await caches.open(cacheName)
  const saved = await cache.match(event.request)
  const network = fetch(event.request).then(async (res) => {
    // La hoja de Google llega "opaca" (no se ve si salió bien): se guarda igual y se renueva en cada visita.
    if (res.ok || res.type === 'opaque') await cache.put(event.request, res.clone())
    return res
  })
  event.waitUntil(network.catch(() => {}))
  return saved || network
}

/** Los archivos viejos de otros deploys se van borrando (quedan los últimos 80). */
async function trimCache(cache) {
  const keys = await cache.keys()
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_ASSETS))) await cache.delete(k)
}

/* ——— Avisos ——— */

self.addEventListener('push', (event) => {
  let d = {}
  try {
    d = event.data ? event.data.json() : {}
  } catch {
    d = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(d.title || '¡Tu pedido está listo!', {
      body: d.body || 'Retiralo en el mostrador.',
      tag: d.tag || 'pedido',
      renotify: true,
      requireInteraction: true,
      icon: d.icon || '/icon-192.png',
      badge: '/badge-96.png',
      vibrate: d.vibrate === false ? [] : [300, 120, 300, 120, 600],
      silent: d.silent === true,
      data: { url: d.url || '/' },
    }),
  )
})

// Al tocar la notificación: abre (o trae al frente) el comprobante.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const same = all.find((c) => c.url === url)
      if (same) return same.focus()
      if (all[0] && 'navigate' in all[0]) {
        await all[0].navigate(url).catch(() => {})
        return all[0].focus()
      }
      return self.clients.openWindow(url)
    })(),
  )
})
