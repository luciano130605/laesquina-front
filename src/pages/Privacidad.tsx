import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Brand from '../components/Brand'
import { Icon } from '../components/ui'
import { useCustomer } from '../lib/cuenta'
import { useTitle } from '../lib/hooks'
import { accentVars } from '../lib/theme'
import { useShop } from '../lib/useShop'

/** Cuándo se actualizó este texto por última vez. */
const UPDATED = '4 de diciembre de 2026'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="titulo text-lg">{title}</h2>
      <div className="mt-2 space-y-2 leading-relaxed text-ink/85">{children}</div>
    </section>
  )
}

const Li = ({ children }: { children: ReactNode }) => (
  <li className="flex gap-2.5"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden /><span>{children}</span></li>
)

/**
 * Política de privacidad (Ley 25.326 de Protección de los Datos Personales): qué datos se
 * guardan, para qué, con quién se comparten, cuánto tiempo y cómo verlos, corregirlos o borrarlos.
 */
export default function Privacidad() {
  const shop = useShop()
  const me = useCustomer()
  const nav = useNavigate()
  const name = shop?.name ?? 'el local'
  useTitle(`Privacidad · ${shop?.name ?? ''}`)

  return (
    <div style={shop ? accentVars(shop.accent) : undefined} className="mx-auto min-h-dvh max-w-2xl bg-paper pb-16">
      <div className="deli-bg rounded-b-[2rem] px-5 pt-4 pb-7 text-cream">
        <div className="flex items-center justify-between gap-3">
          <button onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} className="-ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-cream/75">
            <Icon name="back" /> Volver
          </button>
          {shop && <Brand name={shop.name} logoUrl={shop.logoUrl} light sub className="text-[1.2rem]" />}
        </div>
        <h1 className="mt-5 titulo text-[1.7rem]">Privacidad</h1>
        <p className="mt-1 text-cream/65">Qué datos tuyos guardamos y para qué. Actualizado el {UPDATED}.</p>
      </div>

      <main className="px-5">
        <Section title="En corto">
          <ul className="space-y-1.5">
            <Li>Para pedir alcanza con un nombre. La cuenta con mail es opcional.</Li>
            <Li>Usamos tus datos solo para tus pedidos, tus sellos y, si querés, promos por mail.</Li>
            <Li>No vendemos ni le pasamos tus datos a nadie para publicidad.</Li>
            <Li>Podés ver, cambiar o borrar tus datos cuando quieras.</Li>
          </ul>
        </Section>

        <Section title="Quién es responsable">
          <p>
            Los datos los guarda <strong>{name}</strong>{shop?.address ? <>, {shop.address}</> : null}, que es responsable de la base de datos de
            clientes de esta app, según la Ley 25.326 de Protección de los Datos Personales.
          </p>
        </Section>

        <Section title="Qué datos guardamos y para qué">
          <ul className="space-y-2">
            <Li><strong>Tu nombre y tu pedido</strong> (lo que pediste, la aclaración, el horario de retiro y cómo pagaste): para prepararlo, llamarte por nombre y número en la tele y darte el comprobante.</Li>
            <Li><strong>Si creás una cuenta, tu mail</strong>: para mandarte el código para entrar, guardar tus sellos y premios, y mostrarte tus pedidos.</Li>
            <Li><strong>Promos por mail</strong>: solo si lo aceptás. Lo podés apagar en tu cuenta o desde cualquier mail.</Li>
            <Li><strong>Avisos en el celular</strong>: si los activás, guardamos el permiso del navegador para avisarte cuando tu pedido está listo.</Li>
            <Li><strong>Tu opinión</strong>: si calificás un pedido, la usamos para mejorar.</Li>
            <Li><strong>Pedidos de grupo</strong>: el resto del grupo ve tu nombre, lo que elegiste y si pagaste.</Li>
          </ul>
          <p>
            Los pagos los hace <strong>Mercado Pago</strong>: nosotros nunca vemos ni guardamos los datos de tu tarjeta.
          </p>
          <p>
            Darnos tus datos es voluntario. Sin mail igual podés pedir; lo que no vas a tener son los sellos, el historial y las promos de la cuenta.
          </p>
        </Section>

        <Section title="En tu celular">
          <p>
            El navegador guarda tu nombre, tu carrito y el último pedido para no preguntarte de nuevo. Si entrás con tu cuenta, queda una cookie
            de sesión. No usamos cookies de publicidad. Medimos qué tan rápido carga la app (Vercel Speed Insights) sin datos que te identifiquen.
          </p>
        </Section>

        <Section title="Con quién se comparten">
          <p>Solo con los servicios que hacen funcionar la app, y solo para eso:</p>
          <ul className="space-y-1.5">
            <Li>Vercel y Northflank (donde corre la app) y MongoDB Atlas (la base de datos).</Li>
            <Li>Resend, que manda los mails (el código para entrar y las promos).</Li>
            <Li>Mercado Pago, para cobrar.</Li>
            <Li>El servicio de avisos de tu navegador (Google, Apple o Mozilla), si activás los avisos.</Li>
          </ul>
          <p>Algunos de estos servicios guardan los datos en servidores fuera de la Argentina.</p>
        </Section>

        <Section title="Cuánto tiempo">
          <p>
            Los sellos duran un año. Los pedidos quedan guardados para tu historial y las cuentas del local. Si borrás tu cuenta, se borran tu mail y
            tus datos de la cuenta; los pedidos quedan sin estar asociados a vos.
          </p>
        </Section>

        <Section title="Tus derechos">
          <p>
            Podés pedir ver tus datos, corregirlos, actualizarlos o borrarlos. Desde tu cuenta podés cambiar tu nombre, apagar las promos y
            borrar la cuenta en un toque. Para cualquier otro pedido, consultá en la caja{shop?.instagram ? <> o escribinos por Instagram</> : null}.
          </p>
          {me ? (
            <Link to="/cuenta" className="inline-block rounded-2xl bg-[var(--accent)] px-4 py-2.5 font-bold text-[var(--on-accent)]">Ir a mi cuenta</Link>
          ) : null}
          <p className="rounded-2xl bg-card p-4 text-sm text-muted ring-1 ring-line">
            El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no
            inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la
            Ley N° 25.326. La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la
            atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las
            normas vigentes en materia de protección de datos personales.
          </p>
        </Section>
      </main>
    </div>
  )
}
