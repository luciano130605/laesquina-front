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
| `/` | Cliente (el QR abre `/?qr=1`) | Nombre → combos, "de la casa" o armado paso a paso → confirmar. Sin el QR (a distancia): solo con cuenta y pagando con Mercado Pago |
| `/entrar` · `/cuenta` | Cliente | Entrar con el mail (código, sin contraseña) · Mi cuenta: sellos, clásico gratis, promos, avisos, borrar la cuenta |
| `/volve/:token` | Cliente | "¿Por qué dejaste de venir?" (lo abre el aviso o el mail) |
| `/pedido/:id` | Cliente | Comprobante en vivo: pagar con Mercado Pago o en caja → pagado → ¡listo! → calificar |
| `/grupo/:id` | Cliente | Pedido de grupo: cada uno suma lo suyo y se paga todo junto |
| `/llamador` | Tele del local | "Preparando" y "Retirá tu pedido" |
| `/login` | Dueño y empleados | Ingreso |
| `/admin` | Dueño (pide **PIN del panel**) | Ingredientes y precios, **Equipo**, **Clientes** (sellos, promos, "¿por qué no vienen?"), Opiniones, Local (horarios, anticipación, redes, **PIN**, vaciar para entregar), QR y llamador |
| `/caja` | Cajero (pide **PIN de la caja**) | Por cobrar, en cocina (con quién lo arma), listos, pedidos y datos (CSV) |
| `/cocina` | Cocina | Tablet compartida: “¿Quién está cocinando?” → cada uno ve su casilla (`/cocina/<id>`), con “Listo”, “Pasar” y “Cambiar de persona”. `/cocina/todas`: todas las casillas |

## Primer uso

| Qué | Dato |
|---|---|
| Cuenta de prueba | **admin@laesquina.local** / **admin123** |
| PIN del panel y de la caja (modo prueba) | **1234** |

1. **Modo prueba.** Si la base no tiene ninguna cuenta (base nueva, o después de *Vaciar para entregar*), se crea sola la cuenta de prueba. Con ella se recorre todo (panel, caja y cocina), pero:
   - el local figura **cerrado** y no toma pedidos (ni para ahora ni para más tarde),
   - **no hay QR**,
   - cualquier cambio (guardar, cobrar, abrir el local…) abre **"Creá tu cuenta"**.
2. **Crear la cuenta.** Se eligen el correo, la contraseña (mínimo 10 caracteres) y **los dos PIN** (4 números): uno para el **panel** y otro para la **caja**. Al crearla se cierra la sesión, se vuelve al login con el correo puesto y desde ahí el local se puede abrir. El 1234 deja de servir.
3. **PIN.** El panel (`/admin`) y la caja (`/caja`) piden su PIN para entrar; la cocina no. En **Panel → Local → PIN del panel y la caja** se elige cuándo se vuelve a pedir en cada dispositivo:
   - **Cada vez que abre el local** (por defecto): con horario automático, a la hora de apertura; a mano, cuando se toca "Abrir".
   - **Cada cierto tiempo**: 15 o 30 minutos, 1, 2, 4 u 8 horas.
   - **Todos los días a una hora** (por ejemplo, 09:00).
   - **Nunca**: solo la primera vez en ese dispositivo.

   Ahí mismo se cambian los PIN. Cuando cambian, todos los dispositivos los vuelven a pedir.
4. **Vaciar para entregar** (Panel → Local): borra pedidos, opiniones y todas las cuentas, vuelve a la cuenta de prueba y los PIN vuelven a 1234. Opcional: también el equipo y el menú.

Nombre, dirección, logo y color del local son fijos (La Esquina · Av. Belgrano 1500 · #e8b04b): el panel no los cambia.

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

## Velocidad en los celulares (Speed Insights)

**Panel:** https://vercel.com/luciano-de-la-penas-projects/laesquina-front/speed-insights

La app manda, desde el celular de cada cliente, cuánto tardó en abrir y en responder (`<SpeedInsights />` en `src/main.tsx`). No guarda datos personales.

**Cómo leerlo (mini tutorial):**

1. Entrá al link de arriba y arriba a la izquierda elegí **Mobile** (casi todos piden desde el celular) y **Production**.
2. Mirá el puntaje general (**Real Experience Score**): más de **90** está bien; entre 50 y 90, mejorable; menos de 50, lento.
3. Abajo, en **Routes**, ves cada pantalla: `/` es el menú, `/pedido/[id]` el comprobante. La que más importa es `/`.
4. Los números que más pesan:
   - **LCP** (cuánto tarda en verse lo principal): bueno si es menos de **2,5 s**.
   - **INP** (cuánto tarda en reaccionar al tocar): bueno si es menos de **200 ms**.
   - **CLS** (si la pantalla "salta" mientras carga): bueno si es menos de **0,1**.
   - **TTFB** (cuánto tarda el servidor en responder): bueno si es menos de **0,8 s**.
5. Cambiá el período arriba a la derecha (por ejemplo **Last 7 Days**) para comparar antes y después de un cambio.

Los datos aparecen recién cuando entran clientes (pueden tardar un rato). Si no ves nada, abrí la app desde el celular en `https://laesquina.lucianodelapena.com` y navegá un poco. En el plan gratis de Vercel hay un límite de eventos por mes: alcanza de sobra para el local.

## Código compartido

`src/shared/` es igual en el back. Si cambiás algo, copialo:

```bash
cp -r src/shared/* ../laesquina-back/src/shared/
```
