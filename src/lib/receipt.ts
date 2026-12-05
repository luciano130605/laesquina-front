import type { PublicOrder } from './types'
import { formatPrice } from './format'
import { groupOrderLines, ingredientsText, lineTitle } from '../components/OrderLines'

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-AR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    timeZone: 'America/Argentina/Buenos_Aires',
  })

const estado = (o: PublicOrder) =>
  o.status === 'cancelled' ? 'Cancelado' : ['paid', 'ready', 'delivered'].includes(o.status) ? 'Pagado' : 'A pagar'

/** El comprobante en texto, para copiar y pegar (WhatsApp, mail, rendición de gastos). */
export function receiptText(o: PublicOrder) {
  const lines = groupOrderLines(o.lines).flatMap(({ who, items }) => [
    ...(who ? [`Para ${who}`] : []),
    ...items.flatMap((l) => {
      const qty = l.type === 'product' && l.qty > 1 ? `${l.qty} × ` : ''
      const out = [`• ${qty}${lineTitle(l)} — ${formatPrice(l.price)}`]
      const ing = l.type === 'product' ? '' : ingredientsText(l)
      if (ing) out.push(`   ${ing}`)
      return out
    }),
  ])
  return [
    `${o.shop.name.toUpperCase()}${o.shop.address ? ` · ${o.shop.address}` : ''}`,
    `Pedido #${o.number} · ${o.customerName}`,
    fecha(o.createdAt),
    '',
    ...lines,
    ...(o.note ? ['', `Aclaración: ${o.note}`] : []),
    '',
    `Total: ${formatPrice(o.total)} · ${estado(o)}`,
  ].join('\n')
}

/** Copia el texto. Devuelve false si el navegador no deja. */
export async function copyReceipt(o: PublicOrder) {
  const text = receiptText(o)
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Navegadores viejos o sin permiso: el truco del textarea.
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

/** Corta un texto en renglones que entren en `max` píxeles. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const words = text.split(' ')
  const out: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (ctx.measureText(next).width > max && cur) {
      out.push(cur)
      cur = w
    } else cur = next
  }
  if (cur) out.push(cur)
  return out
}

/**
 * Dibuja el comprobante como imagen (con los colores de la carta) y la descarga.
 * Se hace en el navegador con un canvas: no hace falta ninguna librería ni el servidor.
 */
export async function downloadReceipt(o: PublicOrder, accent = '#e8b04b') {
  await document.fonts?.ready
  const W = 720, P = 56, S = 2
  const display = '"Montserrat", system-ui, sans-serif'
  const body = '"Instrument Sans", system-ui, sans-serif'
  const ink = '#f4eee3', muted = '#a39a8d', bg = '#0e0d0c', card = '#1a1816', line = '#3a3530'

  // Primero se mide todo para saber el alto.
  const probe = document.createElement('canvas').getContext('2d')!
  type Row = { title: string; price: string; sub: string[]; who?: string }
  probe.font = `500 22px ${body}`
  const rows: Row[] = groupOrderLines(o.lines).flatMap(({ who, items }) => items.map((l, i) => ({
    title: `${l.type === 'product' && l.qty > 1 ? `${l.qty} × ` : ''}${lineTitle(l)}`,
    price: formatPrice(l.price),
    sub: l.type === 'product' ? [] : wrap(probe, ingredientsText(l), W - P * 2 - 150),
    who: i === 0 ? who : undefined,
  })))
  const note = o.note ? wrap(probe, `Aclaración: ${o.note}`, W - P * 2) : []
  const rowsH = rows.reduce((h, r) => h + 38 + r.sub.length * 30 + (r.who ? 28 : 0) + 18, 0)
  const H = 420 + rowsH + (note.length ? note.length * 30 + 24 : 0) + 110

  const canvas = document.createElement('canvas')
  canvas.width = W * S
  canvas.height = H * S
  const ctx = canvas.getContext('2d')!
  ctx.scale(S, S)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = card
  ctx.beginPath()
  ctx.roundRect(24, 24, W - 48, H - 48, 28)
  ctx.fill()

  const center = (text: string, y: number, font: string, color: string, spacing = 0) => {
    ctx.font = font
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`
    ctx.fillText(text, W / 2, y)
    ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px'
  }
  const rule = (y: number, dashed = true) => {
    ctx.strokeStyle = line
    ctx.lineWidth = 2
    ctx.setLineDash(dashed ? [10, 8] : [])
    ctx.beginPath()
    ctx.moveTo(P, y)
    ctx.lineTo(W - P, y)
    ctx.stroke()
    ctx.setLineDash([])
  }

  // Marca como en la carta: LA ESQUINA / ——— FIAMBRERÍA ———
  let y = 108
  center(o.shop.name.toUpperCase(), y, `700 46px ${display}`, ink, 4)
  y += 34
  center('FIAMBRERÍA', y, `600 15px ${display}`, accent, 6)
  ctx.strokeStyle = accent
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(W / 2 - 190, y - 5); ctx.lineTo(W / 2 - 92, y - 5)
  ctx.moveTo(W / 2 + 92, y - 5); ctx.lineTo(W / 2 + 190, y - 5)
  ctx.stroke()
  if (o.shop.address) center(o.shop.address, y + 34, `500 18px ${body}`, muted)

  y += 120
  center(`#${o.number}`, y, `800 88px ${display}`, ink)
  y += 44
  center(`${o.customerName} · ${fecha(o.createdAt)}`, y, `600 20px ${body}`, muted)
  y += 34
  rule(y)
  y += 46

  ctx.textAlign = 'left'
  for (const r of rows) {
    if (r.who) {
      ctx.font = `700 15px ${display}`
      ctx.fillStyle = accent
      ctx.fillText(`PARA ${r.who.toUpperCase()}`, P, y)
      y += 28
    }
    ctx.font = `700 24px ${body}`
    ctx.fillStyle = ink
    ctx.textAlign = 'left'
    ctx.fillText(r.title, P, y)
    ctx.textAlign = 'right'
    ctx.fillText(r.price, W - P, y)
    ctx.textAlign = 'left'
    y += 8
    ctx.font = `500 20px ${body}`
    ctx.fillStyle = muted
    for (const s of r.sub) {
      y += 30
      ctx.fillText(s, P, y)
    }
    y += 48
  }
  if (note.length) {
    ctx.font = `500 20px ${body}`
    ctx.fillStyle = muted
    for (const n of note) {
      ctx.fillText(n, P, y)
      y += 30
    }
    y += 24
  }

  rule(y - 14)
  y += 44
  ctx.font = `700 26px ${body}`
  ctx.fillStyle = ink
  ctx.fillText('Total', P, y)
  ctx.textAlign = 'right'
  ctx.font = `800 40px ${display}`
  ctx.fillText(formatPrice(o.total), W - P, y + 4)
  y += 40
  ctx.font = `700 18px ${display}`
  ctx.fillStyle = estado(o) === 'Pagado' ? accent : muted
  ctx.fillText(estado(o).toUpperCase(), W - P, y)

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
  if (!blob) throw new Error('No se pudo generar la imagen')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `comprobante-${o.shop.name.toLowerCase().replace(/\s+/g, '-')}-${o.number}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
