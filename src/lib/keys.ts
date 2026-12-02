// Lo que guarda el celular del cliente (no hace falta cuenta).

const P = 'laesquina'
export const NAME_KEY = `${P}:nombre`
/** Carrito en curso (se borra al cerrar la pestaña). */
export const cartKey = () => `${P}:carrito`
/** Último pedido confirmado, para mostrar "Tu pedido #3" al volver. */
export const lastOrderKey = () => `${P}:ultimo`
/** Lo último que se pidió, para "Repetir mi último pedido" y "Cancelar y corregir". */
export const lastCartKey = () => `${P}:ultimo-carrito`

/** Pedido de grupo: quién soy en ese grupo (y el token si lo organizo). */
export const groupKey = (groupId: string) => `${P}:grupo:${groupId}`
/** Lo que estoy armando para sumar a un grupo (aparte de mi carrito normal). */
export const groupCartKey = (groupId: string) => `${P}:carrito:grupo:${groupId}`

export type GroupMe = { memberId: string; hostToken?: string }

/** Mi identidad en el grupo; la crea si no existe. */
export function groupMe(groupId: string): GroupMe {
  try {
    const saved = JSON.parse(localStorage.getItem(groupKey(groupId)) ?? 'null') as GroupMe | null
    if (saved?.memberId) return saved
  } catch { /* datos viejos */ }
  const me = { memberId: crypto.randomUUID() }
  try { localStorage.setItem(groupKey(groupId), JSON.stringify(me)) } catch { /* sin espacio */ }
  return me
}

export function saveGroupHost(groupId: string, hostToken: string) {
  const me = { memberId: crypto.randomUUID(), hostToken }
  try { localStorage.setItem(groupKey(groupId), JSON.stringify(me)) } catch { /* sin espacio */ }
  return me
}
