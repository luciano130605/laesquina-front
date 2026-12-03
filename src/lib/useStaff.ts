import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ApiError, store } from './store'
import type { CajaMethod, Cook, Order, OrderStatus, Shop } from './types'
import { usePolling } from './hooks'
import { pollMs, useLive } from './live'

/** Para caja y cocina: el local, los pedidos de hoy y el equipo, en tiempo real. */
export function useStaff() {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const [shop, setShop] = useState<Shop | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [cooks, setCooks] = useState<Cook[]>([])
  const [error, setError] = useState<string | null>(null)

  const toLogin = useCallback(() => nav(`/login?volver=${encodeURIComponent(pathname)}`, { replace: true }), [nav, pathname])
  const handle = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) return toLogin()
    if (e instanceof ApiError && e.code === 'demo') return
    setError((e as Error).message)
  }, [toLogin])

  useEffect(() => {
    ;(async () => {
      const session = await store.getSession()
      if (!session) return toLogin()
      const [c, team] = await Promise.all([store.getCatalog(), store.listCooks()])
      setShop(c.shop)
      setCooks(team)
    })().catch(handle)
  }, [toLogin, handle])

  const refresh = useCallback(async () => {
    if (!shop) return
    setOrders(await store.listTodayOrders())
  }, [shop])

  const refreshTeam = useCallback(async () => {
    if (!shop) return
    setCooks(await store.listCooks())
  }, [shop])

  // Los avisos (ej. "El cliente canceló este pedido") se ven unos segundos.
  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(null), 6000)
    return () => clearTimeout(t)
  }, [error])

  const live = useLive(() => { refresh().catch(handle); refreshTeam().catch(() => {}) }, ['changed', 'team'], !!shop)
  useLive(() => { store.getCatalog().then((c) => setShop(c.shop)).catch(() => {}) }, ['catalog'], !!shop)
  usePolling(refresh, pollMs(live), [refresh])

  const setStatus = useCallback(
    async (id: string, status: OrderStatus, method?: CajaMethod) => {
      const now = new Date().toISOString()
      // Optimista: la pantalla responde al toque.
      setOrders((list) =>
        list.map((o) =>
          o.id === id
            ? {
                ...o, status,
                paidAt: status === 'paid' && !o.paidAt ? now : o.paidAt,
                ...(method ? { paidVia: 'caja' as const, payMethod: method } : {}),
                readyAt: status === 'ready' ? now : o.readyAt,
              }
            : o,
        ),
      )
      try {
        await store.setOrderStatus(id, status, method)
        await refresh()
      } catch (e) {
        await refresh().catch(() => {})
        handle(e)
      }
    },
    [refresh, handle],
  )

  const assign = useCallback(
    async (id: string, cookId: string | null) => {
      const cook = cooks.find((c) => c.id === cookId)
      setOrders((list) => list.map((o) => (o.id === id ? { ...o, cookId, cookName: cook?.name ?? null } : o)))
      try {
        await store.assignOrder(id, cookId)
      } catch (e) {
        handle(e)
      }
      await refresh().catch(() => {})
    },
    [cooks, refresh, handle],
  )

  const toggleCook = useCallback(
    async (id: string, active: boolean) => {
      setCooks((list) => list.map((c) => (c.id === id ? { ...c, active } : c)))
      try {
        await store.updateCook(id, { active })
      } catch (e) {
        handle(e)
      }
      await Promise.all([refreshTeam(), refresh()]).catch(() => {})
    },
    [refresh, refreshTeam, handle],
  )

  return { shop, orders, cooks, error, setStatus, assign, toggleCook, live }
}
