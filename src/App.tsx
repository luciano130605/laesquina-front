import { lazy, Suspense, useEffect, useLayoutEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import ShopFavicon from './components/ShopFavicon'
import DemoGate from './components/DemoGate'
import PinGate from './components/PinGate'
import Pedir from './pages/Pedir'

/*
 * Solo el menú (Pedir) viene en el primer archivo. El resto se baja cuando hace falta:
 * el cliente no carga el panel, la caja ni la cocina.
 */
const loadComprobante = () => import('./pages/Comprobante')
const loadCuenta = () => import('./pages/Cuenta')
const loadEntrar = () => import('./pages/Entrar')
const Comprobante = lazy(loadComprobante)
const Cuenta = lazy(loadCuenta)
const Entrar = lazy(loadEntrar)
const Grupo = lazy(() => import('./pages/Grupo'))
const GrupoNuevo = lazy(() => import('./pages/GrupoNuevo'))
const Privacidad = lazy(() => import('./pages/Privacidad'))
const Volve = lazy(() => import('./pages/Volve'))
const PagoPrueba = lazy(() => import('./pages/PagoPrueba'))
const PagoPruebaGrupo = lazy(() => import('./pages/PagoPrueba').then((m) => ({ default: m.PagoPruebaGrupo })))
const Llamador = lazy(() => import('./pages/Llamador'))
const Login = lazy(() => import('./pages/Login'))
const Admin = lazy(() => import('./pages/Admin'))
const Caja = lazy(() => import('./pages/Caja'))
const Cocina = lazy(() => import('./pages/Cocina'))

/** Pantallas del cliente: van con los colores de la carta (negro y amarillo). */
const CLIENT = /^\/($|pedido\/|grupo\/|pago-prueba\/|cuenta|entrar|privacidad|volve\/)/

function CartaTheme() {
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('carta', CLIENT.test(pathname))
  }, [pathname])
  return null
}

/** Con el menú ya abierto, en un rato libre baja lo que el cliente usa después (el comprobante y la cuenta). */
function PrefetchClient() {
  const { pathname } = useLocation()
  useEffect(() => {
    if (!CLIENT.test(pathname)) return
    const run = () => { void loadComprobante(); void loadCuenta(); void loadEntrar() }
    // Safari no tiene requestIdleCallback.
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(run, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = setTimeout(run, 2500)
    return () => clearTimeout(id)
  }, [pathname])
  return null
}

/** Mientras baja una pantalla: fondo vacío del mismo color, sin saltos. */
const Loading = () => <div className="min-h-dvh" aria-busy="true" />

export default function App() {
  return (
    <BrowserRouter>
      <CartaTheme />
      <ShopFavicon />
      <DemoGate />
      <PrefetchClient />
      <Suspense fallback={<Loading />}>
      <Routes>
        {/* Cliente (lo abre el QR) */}
        <Route path="/" element={<Pedir />} />
        <Route path="/pedido/:id" element={<Comprobante />} />
        <Route path="/grupo/nuevo" element={<GrupoNuevo />} />
        <Route path="/grupo/:id" element={<Grupo />} />
        {/* Cuenta del cliente (sellos, premio, promos) */}
        <Route path="/cuenta" element={<Cuenta />} />
        <Route path="/privacidad" element={<Privacidad />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/volve/:token" element={<Volve />} />
        {/* Solo en localhost sin credenciales de Mercado Pago */}
        <Route path="/pago-prueba/grupo/:id" element={<PagoPruebaGrupo />} />
        <Route path="/pago-prueba/:id" element={<PagoPrueba />} />
        {/* Tele del local */}
        <Route path="/llamador" element={<Llamador />} />

        {/* Dueño y empleados */}
        <Route path="/login" element={<Login />} />
        <Route path="/admin" element={<PinGate area="admin"><Admin /></PinGate>} />
        <Route path="/caja" element={<PinGate area="caja"><Caja /></PinGate>} />
        <Route path="/cocina" element={<Cocina />} />
        {/* La pantalla de cada persona de la cocina (para su tablet) */}
        <Route path="/cocina/:cookId" element={<Cocina />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
