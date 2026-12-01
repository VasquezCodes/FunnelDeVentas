/**
 * Las marcas de las fuentes de datos, en SVG dentro del propio código: sin
 * descargas ni dependencias. Son versiones simplificadas para verse a 24 px,
 * no los ficheros oficiales de cada marca.
 */

import type { Fuente } from '@/lib/reales/fuentes'

type Logo = (props: { className?: string }) => React.ReactElement

const Google: Logo = ({ className }) => (
  <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
    <path
      fill="#FFC107"
      d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"
    />
    <path
      fill="#FF3D00"
      d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
    />
    <path
      fill="#4CAF50"
      d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
    />
    <path
      fill="#1976D2"
      d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"
    />
  </svg>
)

const Meta: Logo = ({ className }) => (
  <svg viewBox="0 0 34 26" aria-hidden="true" className={className}>
    {/* Color liso y no degradado: un id de degradado se repite en cada copia
        del logo, y si la primera está oculta el trazo sale en blanco. */}
    <path
      d="M4 15c0-5.5 2.6-10 6.2-10 3.2 0 5.3 3.6 7.8 8s4.6 8 7.8 8c2.4 0 4.2-2.3 4.2-6 0-5.5-2.6-10-6.2-10-3.2 0-5.3 3.6-7.8 8s-4.6 8-7.8 8C5.8 21 4 18.7 4 15z"
      fill="none"
      stroke="#0072F0"
      strokeWidth="3.4"
      strokeLinejoin="round"
    />
  </svg>
)

/** Tres flechas que suben, como su marca. */
const HighLevel: Logo = ({ className }) => {
  const flecha = (x: number, arriba: number, color: string) => (
    <g fill={color}>
      <path d={`M${x - 3.4} ${arriba + 4.2}L${x} ${arriba}l3.4 4.2z`} />
      <rect x={x - 1.4} y={arriba + 3.6} width="2.8" height={21 - arriba - 3.6} rx="0.6" />
    </g>
  )
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      {flecha(5, 8, '#FFBC00')}
      {flecha(12, 3, '#188BF6')}
      {flecha(19, 8, '#37CA37')}
    </svg>
  )
}

const Odoo: Logo = ({ className }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <circle cx="12" cy="12" r="6.5" fill="none" stroke="#714B67" strokeWidth="3.6" />
  </svg>
)

/** Una fuente puede traer datos de varias marcas: la publicidad es Meta y Google. */
export const LOGOS: Record<Fuente, Logo[]> = {
  ghl: [HighLevel],
  publicidad: [Meta, Google],
  odoo: [Odoo],
}

/**
 * Las marcas en monedas blancas que se solapan. Blancas también en el modo
 * oscuro: los colores de cada marca están pensados sobre blanco.
 */
export function PilaDeLogos({ logos, tamano = 'size-6' }: { logos: Logo[]; tamano?: string }) {
  return (
    <span className="flex -space-x-1.5">
      {logos.map((Logo, i) => (
        <span
          key={i}
          className={`${tamano} flex shrink-0 items-center justify-center rounded-full bg-white`}
          style={{ boxShadow: '0 0 0 2.5px var(--background), 0 1px 2px rgba(0,0,0,0.12)' }}
        >
          <Logo className="size-[62%]" />
        </span>
      ))}
    </span>
  )
}
