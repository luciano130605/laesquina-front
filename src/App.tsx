import { useLayoutEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Admin from './pages/Admin'
import ShopFavicon from './components/ShopFavicon'
import DemoGate from './components/DemoGate'
import PinGate from './components/PinGate'
import Caja from './pages/Caja'
import Cocina from './pages/Cocina'
import Comprobante from './pages/Comprobante'
import Grupo from './pages/Grupo'
import Llamador from './pages/Llamador'
import Login from './pages/Login'
import Pedir from './pages/Pedir'
import PagoPrueba from './pages/PagoPrueba'
import Cuenta from './pages/Cuenta'
import Entrar from './pages/Entrar'
import Volve from './pages/Volve'

/** Pantallas del cliente: van con los colores de la carta (negro y amarillo). */
const CLIENT = /^\/($|pedido\/|grupo\/|pago-prueba\/|cuenta|entrar|volve\/)/

function CartaTheme() {
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('carta', CLIENT.test(pathname))
  }, [pathname])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <CartaTheme />
      <ShopFavicon />
      <DemoGate />
      <Routes>
        {/* Cliente (lo abre el QR) */}
        <Route path="/" element={<Pedir />} />
        <Route path="/pedido/:id" element={<Comprobante />} />
        <Route path="/grupo/:id" element={<Grupo />} />
        {/* Cuenta del cliente (sellos, premio, promos) */}
        <Route path="/cuenta" element={<Cuenta />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/volve/:token" element={<Volve />} />
        {/* Solo en localhost sin credenciales de Mercado Pago */}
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
    </BrowserRouter>
  )
}
