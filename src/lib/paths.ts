/** Rutas del front. El local es uno solo: el menú está en la raíz. */
export const paths = {
  menu: '/',
  order: (id: string) => `/pedido/${id}`,
  group: (id: string) => `/grupo/${id}`,
  board: '/llamador',
  login: '/login',
  admin: '/admin',
  caja: '/caja',
  cocina: '/cocina',
}
