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

/** Quién soy en ese grupo: mi id y mi clave (con eso solo yo toco lo mío). */
export type GroupMe = { memberId: string; key: string }

export function groupMe(groupId: string): GroupMe | null {
  try {
    const saved = JSON.parse(localStorage.getItem(groupKey(groupId)) ?? 'null') as GroupMe | null
    if (saved?.memberId && saved.key) return saved
  } catch { /* datos viejos */ }
  return null
}

export function saveGroupMe(groupId: string, me: GroupMe) {
  try { localStorage.setItem(groupKey(groupId), JSON.stringify(me)) } catch { /* sin espacio */ }
  return me
}
