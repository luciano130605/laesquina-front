/**
 * Prepara el logo en el navegador antes de subirlo: lo achica a 512 px como máximo
 * (manteniendo la proporción) y lo pasa a WebP, que pesa poco y conserva la transparencia.
 */
export async function prepareLogo(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Elegí una imagen (PNG, JPG o WebP).')
  if (file.size > 20_000_000) throw new Error('La imagen es demasiado grande (máximo 20 MB).')

  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('No pudimos abrir esa imagen. Probá con otra.'))
      i.src = url
    })
    const w = img.naturalWidth || 512
    const h = img.naturalHeight || 512
    const scale = Math.min(1, 512 / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

    // WebP si el navegador lo sabe hacer; si no, PNG. Si el PNG queda pesado, JPG.
    let out = canvas.toDataURL('image/webp', 0.9)
    if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/png')
    if (out.length > 1_200_000) out = canvas.toDataURL('image/jpeg', 0.85)
    return out
  } finally {
    URL.revokeObjectURL(url)
  }
}
