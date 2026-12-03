import type { CSSProperties } from 'react'
import { Icon } from './ui'

export type PrintLayout = 'cartel' | 'mesa' | 'stickers'

export const LAYOUTS: { id: PrintLayout; label: string; detail: string }[] = [
  { id: 'cartel', label: 'Cartel', detail: '1 por hoja, para el mostrador o la vidriera' },
  { id: 'mesa', label: 'Mesa', detail: '4 por hoja, para mesas o la barra' },
  { id: 'stickers', label: 'Stickers', detail: '12 por hoja, para pegar' },
]

type Props = {
  layout: PrintLayout
  name: string
  accent: string
  png: string
  url: string
  showLink: boolean
  logo?: string | null
}

const exact: CSSProperties = { printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }
/** El link sin https:// para que entre y se lea bien. */
const shortUrl = (url: string) => url.replace(/^https?:\/\//, '')

/** Una hoja A4 lista para imprimir (210 × 297 mm). */
export default function PrintSheet(p: Props) {
  return (
    <div className="print-page relative overflow-hidden bg-white text-[#1d1a17]" style={{ width: '210mm', height: '297mm', ...exact }}>
      {p.layout === 'cartel' && <Cartel {...p} />}
      {p.layout === 'mesa' && <Grid cols={2} rows={2}>{(i) => <Mesa key={i} {...p} />}</Grid>}
      {p.layout === 'stickers' && <Grid cols={3} rows={4}>{(i) => <Sticker key={i} {...p} />}</Grid>}
    </div>
  )
}

function Grid({ cols, rows, children }: { cols: number; rows: number; children: (i: number) => React.ReactNode }) {
  return (
    <div className="grid size-full" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
      {Array.from({ length: cols * rows }, (_, i) => (
        // Línea punteada de corte entre piezas
        <div key={i} className="relative overflow-hidden" style={{ outline: '0.2mm dashed #c9c2b8', outlineOffset: '-0.1mm' }}>
          {children(i)}
        </div>
      ))}
    </div>
  )
}

function Steps({ accent, size }: { accent: string; size: 'lg' | 'sm' }) {
  const steps = ['Escaneá el QR', 'Armá tu sánguche', 'Pagás en caja o con Mercado Pago']
  const lg = size === 'lg'
  return (
    <ol className="flex justify-center" style={{ gap: lg ? '8mm' : '3mm' }}>
      {steps.map((s, i) => (
        <li key={s} className="flex flex-col items-center text-center font-semibold" style={{ width: lg ? '42mm' : '24mm', fontSize: lg ? '13pt' : '7.5pt', lineHeight: 1.2 }}>
          <span
            className="mb-[1.5mm] grid place-items-center rounded-full font-display font-extrabold text-white"
            style={{ background: accent, width: lg ? '11mm' : '6mm', height: lg ? '11mm' : '6mm', fontSize: lg ? '16pt' : '9pt', ...exact }}
          >
            {i + 1}
          </span>
          {s}
        </li>
      ))}
    </ol>
  )
}

function Cartel({ name, accent, png, url, showLink, logo }: Props) {
  return (
    <div className={`flex size-full flex-col items-center px-[18mm] pb-[16mm] text-center ${logo ? 'pt-[14mm]' : 'pt-[20mm]'}`}>
      <div className="absolute inset-x-0 top-0" style={{ height: '6mm', background: accent, ...exact }} />
      {logo && <img src={logo} alt="" className="mb-[4mm] object-contain" style={{ width: '26mm', height: '26mm' }} />}
      <p className="font-display font-extrabold leading-[1.05]" style={{ fontSize: name.length > 22 ? '34pt' : '46pt' }}>{name}</p>
      <p className="mt-[5mm] font-display font-bold" style={{ fontSize: '24pt', color: accent }}>Pedí desde tu celular</p>
      <div className="mt-[8mm] rounded-[6mm] p-[4mm]" style={{ border: `1.2mm solid ${accent}`, ...exact }}>
        <img src={png} alt="" style={{ width: logo ? '122mm' : '140mm', height: logo ? '122mm' : '140mm', display: 'block' }} />
      </div>
      <div className="mt-[12mm]"><Steps accent={accent} size="lg" /></div>
      <div className="mt-auto">
        {showLink && <p className="font-semibold" style={{ fontSize: '12pt' }}>¿No te anda la cámara? Entrá a <span style={{ color: accent }}>{shortUrl(url)}</span></p>}
      </div>
    </div>
  )
}

function Mesa({ name, accent, png, url, showLink, logo }: Props) {
  return (
    <div className="flex size-full flex-col items-center justify-center px-[8mm] text-center">
      {logo && <img src={logo} alt="" className="mb-[2mm] object-contain" style={{ width: '13mm', height: '13mm' }} />}
      <p className="font-display font-extrabold leading-tight" style={{ fontSize: name.length > 22 ? '14pt' : '18pt' }}>{name}</p>
      <div className="mt-[1.5mm] rounded-full" style={{ width: '12mm', height: '1.2mm', background: accent, ...exact }} />
      <img src={png} alt="" className="mt-[4mm]" style={{ width: '68mm', height: '68mm' }} />
      <p className="mt-[3mm] flex items-center gap-[1.5mm] font-bold" style={{ fontSize: '12pt' }}>
        <Icon name="sandwich" className="size-[5mm]" /> Escaneá y armá tu sánguche
      </p>
      <p className="mt-[1mm]" style={{ fontSize: '9pt', color: '#6b645c' }}>Pedís desde el celular y pagás en caja</p>
      {showLink && <p className="mt-[2.5mm] font-semibold break-all" style={{ fontSize: '8pt', color: accent }}>{shortUrl(url)}</p>}
    </div>
  )
}

function Sticker({ name, accent, png, url, showLink, logo }: Props) {
  return (
    <div className="flex size-full flex-col items-center justify-center px-[4mm] text-center">
      <img src={png} alt="" style={{ width: '46mm', height: '46mm' }} />
      <p className="mt-[1.5mm] flex items-center justify-center gap-[1.5mm] font-display font-extrabold leading-tight" style={{ fontSize: '10pt' }}>
        {logo && <img src={logo} alt="" className="object-contain" style={{ width: '6mm', height: '6mm' }} />}
        {name}
      </p>
      <p className="font-semibold" style={{ fontSize: '7.5pt', color: accent }}>Escaneá y pedí</p>
      {showLink && <p className="mt-[0.5mm] break-all" style={{ fontSize: '5.5pt', color: '#6b645c' }}>{shortUrl(url)}</p>}
    </div>
  )
}
