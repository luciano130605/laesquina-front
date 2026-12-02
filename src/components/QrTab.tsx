import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import QRCode from 'qrcode'
import type { Shop } from '../lib/types'
import { Button, Checkbox, Icon } from './ui'
import PrintSheet, { LAYOUTS, type PrintLayout } from './PrintSheet'

const LAYOUT_KEY = 'sanguche:print-layout'
const LINK_KEY = 'sanguche:print-link'
/** Ancho de la vista previa en pantalla (la hoja real mide 210 mm ≈ 794 px). */
const PREVIEW_W = 300
const SCALE = PREVIEW_W / ((210 / 25.4) * 96)

const isLocal = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host)

export default function QrTab({ shop }: { shop: Shop }) {
  // Dirección que va en el QR: la actual, la IP de la compu en la red, o una
  // que escribas vos (ej. un túnel https://xxxx.devtunnels.ms). Se recuerda.
  const BASE_KEY = 'sanguche:qr-base'
  const [lanOptions, setLanOptions] = useState<string[]>([])
  const [base, setBase] = useState(() => localStorage.getItem(BASE_KEY) || location.origin)
  const [custom, setCustom] = useState('')
  const [png, setPng] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [layout, setLayout] = useState<PrintLayout>(() => (localStorage.getItem(LAYOUT_KEY) as PrintLayout) || 'cartel')
  const [showLink, setShowLink] = useState(() => localStorage.getItem(LINK_KEY) !== '0')

  function pickLayout(l: PrintLayout) { setLayout(l); localStorage.setItem(LAYOUT_KEY, l) }
  function toggleLink(v: boolean) { setShowLink(v); localStorage.setItem(LINK_KEY, v ? '1' : '0') }

  useEffect(() => {
    fetch('/__demo/net')
      .then((r) => (r.ok ? r.json() : { urls: [] }))
      .then(({ urls }: { urls: string[] }) => setLanOptions(urls.map((u) => u.replace(/\/$/, ''))))
      .catch(() => {})
  }, [])

  function choose(value: string) {
    const clean = value.trim().replace(/\/+$/, '')
    try { new URL(clean) } catch { return }
    setBase(clean)
    localStorage.setItem(BASE_KEY, clean)
  }

  const options = [...new Set([location.origin, ...lanOptions, base])]

  const url = `${base}/`
  const unreachable = (() => { try { return isLocal(new URL(base).hostname) } catch { return false } })()

  useEffect(() => {
    QRCode.toDataURL(url, {
      width: 1200,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#1d1a17', light: '#ffffff' },
    }).then(setPng)
  }, [url])

  async function copy() {
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="grid items-start gap-8 md:grid-cols-[300px_minmax(0,1fr)] md:gap-12">
      {/* Vista previa de la hoja tal como sale impresa */}
      <div className="mx-auto w-[300px] shrink-0 md:sticky md:top-6">
        <div
          className="overflow-hidden rounded-md bg-white shadow-md ring-1 ring-line"
          style={{ width: PREVIEW_W, height: PREVIEW_W * (297 / 210) }}
          aria-label="Vista previa de la impresión"
        >
          {png ? (
            <div style={{ transform: `scale(${SCALE})`, transformOrigin: 'top left' }}>
              <PrintSheet layout={layout} name={shop.name} accent={shop.accent} png={png} url={url} showLink={showLink} logo={shop.logoUrl} />
            </div>
          ) : (
            <div className="size-full animate-pulse bg-line/40" />
          )}
        </div>
        <p className="mt-2 text-center text-xs text-muted">Vista previa · hoja A4</p>
      </div>

      {png && createPortal(
        <div className="print-root">
          <PrintSheet layout={layout} name={shop.name} accent={shop.accent} png={png} url={url} showLink={showLink} logo={shop.logoUrl} />
        </div>,
        document.body,
      )}

      <div className="min-w-0 space-y-5 md:pl-2">
        <div>
          <h2 className="font-display text-2xl font-bold">Tu QR</h2>
          <p className="mt-1 text-muted">
            Imprimilo y ponelo en el mostrador. Si cambiás precios o ingredientes, el QR sigue siendo el mismo.
          </p>
        </div>

        <div className="rounded-xl bg-card p-4 ring-1 ring-line">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><Icon name="qr" /> Dirección del QR</p>
          <div className="mt-2 flex flex-col gap-1.5">
            {options.map((o) => (
              <label key={o} className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="radio" name="qr-base" checked={base === o} onChange={() => choose(o)} className="accent-[var(--accent)]" />
                <span className="truncate font-medium">{o}</span>
                <span className="shrink-0 text-xs text-muted">
                  {o === location.origin ? 'esta pestaña' : lanOptions.includes(o) ? 'misma WiFi' : 'personalizada'}
                </span>
              </label>
            ))}
          </div>
          <form
            onSubmit={(e) => { e.preventDefault(); choose(custom); setCustom('') }}
            className="mt-3 flex gap-2"
          >
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="Otra: https://xxxx-5173.brs.devtunnels.ms"
              className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-ink/50 focus:bg-card focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-ink)_8%,transparent)]"
            />
            <Button type="submit" variant="secondary" className="py-2" disabled={!custom.trim()}>Usar</Button>
          </form>
        </div>
        {unreachable && (
          <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 ring-1 ring-amber-200">
            <p className="flex items-center gap-1.5 font-semibold"><Icon name="alert" /> El celular no puede abrir “localhost”</p>
            <p className="mt-0.5">Elegí la dirección de la WiFi o tu túnel para probar desde el celular. Localhost solo sirve en esta compu.</p>
          </div>
        )}

        <fieldset className="rounded-xl bg-card p-4 ring-1 ring-line">
          <legend className="sr-only">Formato de impresión</legend>
          <p className="flex items-center gap-1.5 text-sm font-semibold"><Icon name="print" /> Formato para imprimir</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {LAYOUTS.map((l) => (
              <label
                key={l.id}
                className="cursor-pointer rounded-lg px-3 py-2 ring-1 ring-line has-checked:bg-[var(--accent)]/10 has-checked:ring-2 has-checked:ring-[var(--accent)]"
              >
                <input type="radio" name="print-layout" className="sr-only" checked={layout === l.id} onChange={() => pickLayout(l.id)} />
                <span className="block text-sm font-semibold">{l.label}</span>
                <span className="block text-xs text-muted">{l.detail}</span>
              </label>
            ))}
          </div>
          <Checkbox className="mt-3 flex text-sm" checked={showLink} onChange={(v) => toggleLink(v)}>
            Mostrar el link debajo (por si a alguien no le anda la cámara)
          </Checkbox>
        </fieldset>

        <div className="rounded-xl bg-card px-3 py-2.5 ring-1 ring-line">
          <p className="text-xs text-muted">Link</p>
          <p className="truncate font-medium">{url}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {png && (
            <a
              href={png}
              download={'qr-laesquina.png'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-paper hover:bg-ink/85"
            >
              <Icon name="download" /> Descargar PNG
            </a>
          )}
          <Button variant="secondary" onClick={() => window.print()} disabled={!png}><Icon name="print" /> Imprimir</Button>
          <Button variant="secondary" onClick={copy}><Icon name={copied ? 'check' : 'copy'} /> {copied ? '¡Copiado!' : 'Copiar link'}</Button>
        </div>

        <p className="text-xs text-muted">
          Al imprimir, dejá la escala en 100 % y los márgenes en “Ninguno”. Para tener un PDF, elegí “Guardar como PDF” en la impresora.
        </p>

        <div className="rounded-xl bg-card px-4 py-3 text-sm ring-1 ring-line">
          <p className="flex items-center gap-1.5 font-semibold"><Icon name="tv" /> Llamador para la tele</p>
          <p className="mt-0.5 text-muted">Abrí este link en un Smart TV o una compu conectada a la tele, en pantalla completa:</p>
          <a href={`${base}/llamador`} target="_blank" rel="noreferrer" className="mt-1 block truncate font-medium text-[var(--accent)] underline underline-offset-2">
            {base}/llamador
          </a>
        </div>
      </div>
    </div>
  )
}
