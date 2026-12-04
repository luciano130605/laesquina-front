import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * El link de un pedido de grupo (/grupo/...) se ve distinto al compartirlo (WhatsApp, etc.):
 * arma dist/grupo.html, igual a index.html pero con otra imagen, título y descripción.
 * vercel.json manda /grupo/* a ese archivo.
 */
function grupoPreview(): Plugin {
  const swap: [RegExp, string][] = [
    [/<title>.*?<\/title>/, '<title>Pedido de grupo · La Esquina</title>'],
    [/(property="og:title" content=")[^"]*/, '$1¿Pedimos juntos? · La Esquina'],
    [/(property="og:description" content=")[^"]*/, '$1Cada uno elige lo suyo desde el celular y sale todo en un pedido.'],
    [/(name="description" content=")[^"]*/, '$1Pedido de grupo en La Esquina: cada uno elige lo suyo desde el celular.'],
    [/og-app\.jpg/g, 'og-grupo.jpg'],
    [/(property="og:image:alt" content=")[^"]*/, '$1¿Pedimos juntos? Pedido de grupo en La Esquina'],
    [/(property="og:url" content=")[^"]*/, '$1https://laesquina.lucianodelapena.com/grupo'],
  ]
  return {
    name: 'grupo-preview',
    apply: 'build',
    writeBundle(opts) {
      const dir = opts.dir ?? 'dist'
      let html = readFileSync(join(dir, 'index.html'), 'utf8')
      for (const [re, to] of swap) html = html.replace(re, to)
      writeFileSync(join(dir, 'grupo.html'), html)
    },
  }
}

// Dominios de túneles (VS Code dev tunnels, ngrok, cloudflared) para probar desde el celular.
const TUNNELS = ['.devtunnels.ms', '.ngrok-free.app', '.ngrok.app', '.trycloudflare.com']

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // En desarrollo, /api va a la API local. Así, con un solo túnel (el del front) anda todo:
  // la sesión queda en el mismo dominio y el WebSocket pasa por el mismo lado.
  const api = env.API_PROXY_TARGET || 'http://localhost:3000'
  return {
    plugins: [react(), tailwindcss(), grupoPreview()],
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
