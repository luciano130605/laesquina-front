/* Service worker de La Esquina: muestra la notificación de "pedido listo". */

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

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
