import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ConfirmProvider } from './components/Confirm'
import { SpeedInsights } from '@vercel/speed-insights/react'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfirmProvider>
      <App />
      {/* Mide cuánto tarda en abrir en los celulares de los clientes (panel de Vercel → Speed Insights). */}
      <SpeedInsights />
    </ConfirmProvider>
  </StrictMode>,
)

// Guarda la app y el menú en el celular (ver public/sw.js). En desarrollo no, para no pisar los cambios.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}) })
}
