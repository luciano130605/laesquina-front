import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

// Dominios de túneles (VS Code dev tunnels, ngrok, cloudflared) para probar desde el celular.
const TUNNELS = ['.devtunnels.ms', '.ngrok-free.app', '.ngrok.app', '.trycloudflare.com']

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // En desarrollo, /api va a la API local. Así, con un solo túnel (el del front) anda todo:
  // la sesión queda en el mismo dominio y el WebSocket pasa por el mismo lado.
  const api = env.API_PROXY_TARGET || 'http://localhost:3000'
  return {
    plugins: [react(), tailwindcss()],
    build: {
      rolldownOptions: {
        output: {
          // React y el router cambian poco: van aparte, así después de cada deploy
          // el celular vuelve a bajar solo lo nuestro (lo de React queda guardado).
          codeSplitting: {
            groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ }],
          },
        },
      },
    },
    // host: true → se puede abrir desde el celular con la IP de la compu (misma WiFi).
    server: {
      host: true,
      port: 5173,
      strictPort: true,
      allowedHosts: TUNNELS,
      proxy: {
        '/api': { target: api, changeOrigin: true, ws: true, rewrite: (p) => p.replace(/^\/api/, '') },
      },
    },
    preview: { host: true, port: 4173, allowedHosts: TUNNELS },
  }
})
