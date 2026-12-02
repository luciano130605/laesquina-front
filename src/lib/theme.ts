import type { CSSProperties } from 'react'

/** Color de texto legible sobre el color del local (negro sobre amarillo, blanco sobre rojo). */
export function onAccent(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return '#ffffff'
  const n = parseInt(m[1], 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  // Contraste contra blanco vs. contra casi negro (#1d1a17).
  return (1.05 / (lum + 0.05)) >= ((lum + 0.05) / 0.0631) ? '#ffffff' : '#1d1a17'
}

/** Variables CSS del color del local: --accent y --on-accent. */
export const accentVars = (hex: string, extra: Record<string, string> = {}): CSSProperties =>
  ({ ['--accent' as string]: hex, ['--on-accent' as string]: onAccent(hex), ...extra }) as CSSProperties
