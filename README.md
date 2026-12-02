# La Esquina · Front

Pedidos por QR para **La Esquina** (Av. Belgrano 1500). El cliente escanea, arma su sánguche desde el celular y paga en la caja o con Mercado Pago. La cocina lo recibe en la casilla de quien lo arma, y el comprobante y la tele avisan cuando está listo.

La API está en [`laesquina-back`](https://github.com/luciano130605/laesquina-back).

**Stack:** Vite · React 19 · TypeScript · Tailwind v4 · Hugeicons.

## Correrlo en tu compu

Primero levantá el back (`npm run dev` en `laesquina-back`). Después:

```bash
npm install
cp .env.example .env     # VITE_API_URL=/api (Vite lo pasa a localhost:3000)
npm run dev              # http://localhost:5173
```

Usuario de prueba (con la base en memoria del back): **admin@laesquina.local / laesquina123**.

### Probar desde el celular (dev tunnels)

Reenviá solo el puerto **5173** en VS Code (Puertos → visibilidad **Public**) y abrí esa URL en el celular. Las llamadas a la API van por el mismo túnel a `/api`, así que la sesión y el tiempo real funcionan sin tocar nada.


## Pruebas

```bash
npm test          # la suite de pruebas
npm run check     # todo lo que corre antes de cada commit (lint, tipos y pruebas)
```

Hay un **hook de git** (husky) que corre `npm run check` antes de cada `git commit`: si algo falla, el commit no se hace. Se activa solo con `npm install`. En GitHub, el mismo control corre en cada push y en cada PR (Actions → CI).

## Pantallas

| Ruta | Quién | Qué hace |
|---|---|---|
| `/` | Cliente (lo abre el QR) | Nombre → combos, "de la casa" o armado paso a paso → confirmar |
| `/pedido/:id` | Cliente | Comprobante en vivo: pagar con Mercado Pago o en caja → pagado → ¡listo! → calificar |
| `/grupo/:id` | Cliente | Pedido de grupo: cada uno suma lo suyo y se paga todo junto |
| `/llamador` | Tele del local | "Preparando" y "Retirá tu pedido" |
| `/login` | Dueño y empleados | Ingreso |
| `/admin` | Dueño | Ingredientes y precios, **Equipo**, Opiniones, Local (nombre, dirección, horarios), QR y llamador |
| `/caja` | Cajero | Por cobrar, en cocina (con quién lo arma), listos, pedidos y datos (CSV) |
| `/cocina` | Cocina | Tablet compartida: “¿Quién está cocinando?” → cada uno ve su casilla (`/cocina/<id>`), con “Listo”, “Pasar” y “Cambiar de persona”. `/cocina/todas`: todas las casillas |

## Estructura

```
src/
  pages/        una pantalla por ruta
  components/   piezas (armado, pestañas del panel, tickets…)
  lib/
    store.ts    cliente de la API (cookies httpOnly, nunca guarda tokens)
    live.ts     WebSocket compartido, con reconexión
    useStaff.ts datos de caja y cocina en tiempo real
    theme.ts    color del local y texto legible encima
  shared/       tipos y reglas de precio, IGUALES en el back
public/
  deli-pattern.svg  el "papel" negro con quesos y fiambres
```


Front y API comparten dominio (`*.lucianodelapena.com`), así que la cookie de sesión `SameSite=Lax` funciona sin cookies de terceros.

## Código compartido

`src/shared/` es igual en el back. Si cambiás algo, copialo:

```bash
cp -r src/shared/* ../laesquina-back/src/shared/
```
