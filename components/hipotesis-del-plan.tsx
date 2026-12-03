'use client'

/**
 * Las hipótesis del plan, dibujadas como en el libro: cada canal es un
 * embudo pequeño que acaba en leads, y los leads entran en el embudo de
 * ventas. Cada tasa se teclea sobre la flecha que gobierna.
 *
 * Las cifras de los óvalos no se teclean: son lo que hace falta de cada cosa
 * para UNA venta con las tasas de ahora. Así una tasa se entiende sola: un
 * 1 % de CTR son tantas impresiones por venta.
 */

import { Fragment } from 'react'

import { Casilla } from '@/components/casilla-del-plan'
import { ICONO_CANAL } from '@/components/iconos-canal'
import type { VariableDelPlan } from '@/lib/plan/calculo'
import { CANALES, colorDeCanal, NOMBRE_CANAL, type Canal } from '@/lib/tipos'
import { cn } from '@/lib/utils'

type Variables = Record<VariableDelPlan, number>
type Formato = 'porcentaje' | 'moneda' | 'numero'

/** Un paso del dibujo: la flecha con su tasa y la etapa a la que llega. */
interface Paso {
  variable: VariableDelPlan
  nombre: string
  formato: Formato
  llega: string
}

/** El embudo de ventas, de los leads a la venta. */
const EMBUDO: { inicio: string; pasos: Paso[] } = {
  inicio: 'Engaged leads',
  pasos: [
    { variable: 'CVR_Llamada', nombre: 'Conversión a llamada', formato: 'porcentaje', llega: 'Llamadas iniciales' },
    { variable: 'CVR_Cualificación', nombre: 'Cualificación', formato: 'porcentaje', llega: 'Discoveries' },
    { variable: 'CVR_Propuestas', nombre: 'Propuestas', formato: 'porcentaje', llega: 'Propuestas' },
    { variable: 'CVR_Cierre', nombre: 'Cierre', formato: 'porcentaje', llega: 'Venta' },
  ],
}

/** Cada canal, de su materia prima a los leads. Cada etapa es la anterior por la tasa. */
const CANALES_DIBUJADOS: Array<{ canal: Canal; inicio: string; pasos: Paso[] }> = [
  {
    canal: 'publicidad',
    inicio: 'Impresiones',
    pasos: [
      { variable: 'CVR_LinkCTR', nombre: 'Link CTR', formato: 'porcentaje', llega: 'Clics' },
      { variable: 'CVR_Publicidad', nombre: 'CVR publicidad', formato: 'porcentaje', llega: 'Leads' },
    ],
  },
  {
    canal: 'prospeccion',
    inicio: 'Contactos',
    pasos: [{ variable: 'CVR_Prospección', nombre: 'CVR prospección', formato: 'porcentaje', llega: 'Leads' }],
  },
  {
    canal: 'referidos',
    inicio: 'Reactivaciones',
    pasos: [
      { variable: 'CVR_Referidos_Reactiv', nombre: 'Contactos por reactivación', formato: 'numero', llega: 'Contactos' },
      { variable: 'CVR_Referidos', nombre: 'CVR referidos', formato: 'porcentaje', llega: 'Leads' },
    ],
  },
  {
    canal: 'afiliados',
    inicio: 'Reactivaciones',
    pasos: [
      { variable: 'CVR_Afiliados_Reactiv', nombre: 'Contactos por reactivación', formato: 'numero', llega: 'Contactos' },
      { variable: 'CVR_Afiliados', nombre: 'CVR afiliados', formato: 'porcentaje', llega: 'Leads' },
    ],
  },
  {
    canal: 'contenido',
    inicio: 'Contenidos largos',
    pasos: [
      { variable: 'CVR_VisitasContenidoLargo', nombre: 'Visitas por contenido', formato: 'numero', llega: 'Visitas' },
      { variable: 'CVR_Contenido', nombre: 'CVR contenido', formato: 'porcentaje', llega: 'Leads' },
    ],
  },
  {
    canal: 'newsletter',
    inicio: 'Emails enviados',
    pasos: [
      { variable: 'CVR_Apertura', nombre: 'Apertura', formato: 'porcentaje', llega: 'Aperturas' },
      { variable: 'CVR_Newsletter', nombre: 'CVR newsletter', formato: 'porcentaje', llega: 'Leads' },
    ],
  },
]

/** Lo que no es un embudo: precios, recurrencia y el punto de partida. */
const GRUPOS: Array<{ titulo: string; deMesAnterior?: true; variables: Array<[VariableDelPlan, string, Formato]> }> = [
  {
    titulo: 'Precios',
    variables: [
      ['Setup', 'Setup FLECHA', 'moneda'],
      ['Mensualidad', 'Mensualidad FLECHA', 'moneda'],
      ['SetupARCO', 'Setup ARCO', 'moneda'],
      ['MensualidadARCO', 'Mensualidad ARCO', 'moneda'],
    ],
  },
  {
    titulo: 'Recurrencia',
    variables: [
      ['Churn', 'Churn FLECHA', 'porcentaje'],
      ['ARCOCada', '1 venta ARCO cada… ventas FLECHA', 'numero'],
      ['OtrosIngresos', 'Otros ingresos, sobre ARCO + FLECHA', 'porcentaje'],
      ['OtrosIngresosComisión', 'Comisión de ventas en otros ingresos', 'porcentaje'],
    ],
  },
  {
    titulo: 'Mes anterior al plan',
    deMesAnterior: true,
    variables: [
      ['Mens_Anterior', 'Mensualidades FLECHA', 'numero'],
      ['Setup_Anterior', 'Ventas FLECHA', 'numero'],
      ['MensARCO_Anterior', 'Mensualidades ARCO', 'numero'],
      ['SetupARCO_Anterior', 'Ventas ARCO', 'numero'],
    ],
  },
  // El modelo de equipos del libro. El alta de Hypertide no se enseña: es una
  // cuota fija que se acaba en enero de 2027.
  {
    titulo: 'SDR de prospección',
    variables: [
      ['SDRO_Leads', 'Contactos que lleva un SDR al mes', 'numero'],
      ['SDRO_Fijo', 'Fijo, sus tres primeros meses', 'moneda'],
      ['SDRO_Fijo2', 'Fijo, después', 'moneda'],
      ['SDRO_Variable', 'Variable, sobre el setup de sus ventas', 'porcentaje'],
      ['SDRO_VariablePorVenta', 'Comisión por venta, sobre el setup', 'porcentaje'],
      ['Contratación_EV', 'Coste de contratar uno', 'moneda'],
      ['Contratación_EV_MesesAntes', 'Se contrata… meses antes', 'numero'],
    ],
  },
  {
    titulo: 'Especialista outbound',
    variables: [
      ['EO_Fijo', 'Fijo al mes', 'moneda'],
      ['EO_Variable', 'Variable por cada tramo de contactos', 'moneda'],
      ['EO_VariableCada', 'Contactos por tramo', 'numero'],
      ['EO_NuevasCampañas', 'Nuevas campañas', 'moneda'],
      ['EO_NuevasCampañasCada', 'Nuevas campañas cada… meses', 'numero'],
    ],
  },
  {
    titulo: 'Otros gastos de captación',
    variables: [
      ['Herramientas_Prospeccion', 'Herramientas de prospección al mes', 'moneda'],
      ['MB_CosteMens', 'Media buyer al mes', 'moneda'],
      ['Referidos_ComVenta', 'Comisión por venta de referidos', 'moneda'],
      ['Afiliados_ComVenta', 'Comisión por venta de afiliados', 'moneda'],
      ['Contenido_CosteMens', 'Contenido al mes (agencia SEO y Streamyard)', 'moneda'],
    ],
  },
]

const SUFIJO: Record<Formato, string> = { porcentaje: '%', moneda: '€', numero: '' }

const NUMERO = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1, useGrouping: true })
const NUMERO_ENTERO = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: true })
const EUROS = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 })
const EUROS_ENTEROS = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const PORCENTAJE = new Intl.NumberFormat('es-ES', { style: 'percent', maximumSignificantDigits: 3 })

// Una tasa a cero da infinito: se enseña la raya, no «∞».
const cantidad = (x: number) => (Number.isFinite(x) ? (x < 10 ? NUMERO : NUMERO_ENTERO).format(x) : '—')
const euros = (x: number) => (Number.isFinite(x) ? (x < 100 ? EUROS : EUROS_ENTEROS).format(x) : '—')
const porcentaje = (x: number) => (Number.isFinite(x) ? PORCENTAJE.format(x) : '—')

/** De la última etapa hacia atrás: cada etapa es la siguiente dividida por su tasa. */
function hacia(final: number, pasos: Paso[], v: Variables): number[] {
  const valores = [final]
  for (const paso of [...pasos].reverse()) valores.unshift(valores[0] / v[paso.variable])
  return valores
}

export interface HipotesisDelPlanProps {
  variables: Variables
  /** El mes anterior al primero del plan, ya escrito: «Diciembre 2025». */
  mesAnterior: string
  onCambio: (variable: VariableDelPlan, valor: number) => void
}

export function HipotesisDelPlan({ variables: v, mesAnterior, onCambio }: HipotesisDelPlanProps) {
  // Lo que pide una venta: el embudo, de la venta hacia los leads.
  const embudo = hacia(1, EMBUDO.pasos, v)
  const leadsPorVenta = embudo[0]

  const casilla = (paso: Pick<Paso, 'variable' | 'nombre' | 'formato'>, contexto: string, className = 'w-16') => (
    <span className="flex items-center gap-1">
      <Casilla
        valor={v[paso.variable]}
        etiqueta={`${contexto}: ${paso.nombre}`}
        porcentaje={paso.formato === 'porcentaje'}
        onCambio={(valor) => onCambio(paso.variable, valor)}
        className={className}
      />
      <span className="cifra w-3 text-xs text-muted-foreground" aria-hidden="true">
        {SUFIJO[paso.formato]}
      </span>
    </span>
  )

  return (
    <section aria-labelledby="titulo-hipotesis" className="seccion-hoja mt-8">
      <h2 id="titulo-hipotesis" className="eyebrow">
        Hipótesis del plan
      </h2>
      <p className="mt-2 max-w-[70ch] text-sm text-muted-foreground">
        Las tasas se teclean sobre su flecha. Las cifras de cada etapa son lo que hace falta para una venta con estas
        tasas.
      </p>

      <div className="mt-6 grid gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <ul aria-label="Canales" className="flex flex-col">
          {CANALES_DIBUJADOS.map(({ canal, inicio, pasos }) => {
            const Icono = ICONO_CANAL[canal]
            const valores = hacia(leadsPorVenta, pasos, v)
            const etapas = [inicio, ...pasos.map((p) => p.llega)]
            // La conversión sale de la primera etapa tras la que todo son
            // tasas: de reactivaciones a venta pasaría del 100 %.
            const desde = pasos.findLastIndex((p) => p.formato !== 'porcentaje') + 1
            const publicidad = canal === 'publicidad'
            // Publicidad lleva su coste: del CPM al coste por venta (CAC).
            const cpc = v.CPM / 1000 / v.CVR_LinkCTR
            const cpl = cpc / v.CVR_Publicidad
            return (
              <li key={canal} className="border-b py-4 first:pt-0 last:border-0" style={{ borderColor: 'var(--regla-fina)' }}>
                <h3 className="flex items-center gap-2 text-sm font-medium">
                  <span
                    className="flex size-6 items-center justify-center rounded-full"
                    style={{ backgroundColor: colorDeCanal(canal), color: `var(--canal-${CANALES.indexOf(canal) + 1}-sobre)` }}
                  >
                    <Icono aria-hidden="true" strokeWidth={1.75} className="size-3.5" />
                  </span>
                  {NOMBRE_CANAL[canal]}
                </h3>

                <div className="mt-3 flex items-end overflow-x-auto pb-1">
                  <Etapa nombre={inicio} valor={valores[0]} />
                  {pasos.map((paso, i) => (
                    <Fragment key={paso.variable}>
                      <Flecha nombre={paso.nombre}>{casilla(paso, NOMBRE_CANAL[canal])}</Flecha>
                      <Etapa nombre={paso.llega} valor={valores[i + 1]} final={i === pasos.length - 1} />
                    </Fragment>
                  ))}
                </div>

                <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
                  <span>
                    Conversión de {etapas[desde].toLowerCase()} a venta{' '}
                    <span className="cifra text-foreground">{porcentaje(1 / valores[desde])}</span>
                  </span>
                  {publicidad && (
                    <>
                      <span className="flex items-center gap-2">
                        CPM
                        {casilla({ variable: 'CPM', nombre: 'CPM', formato: 'moneda' }, 'Publicidad', 'w-14')}
                      </span>
                      <span>
                        CPC <span className="cifra text-foreground">{euros(cpc)}</span>
                      </span>
                      <span>
                        CPL <span className="cifra text-foreground">{euros(cpl)}</span>
                      </span>
                      <span>
                        CAC <span className="cifra text-foreground">{euros(cpl * leadsPorVenta)}</span>
                      </span>
                    </>
                  )}
                </p>
              </li>
            )
          })}
        </ul>

        <div aria-label="Embudo de ventas" role="group">
          <h3 className="text-sm font-medium">Embudo de ventas</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Conversión total de lead a venta:{' '}
            <span className="cifra text-foreground">{porcentaje(1 / leadsPorVenta)}</span>
          </p>
          <div className="mt-4 grid grid-cols-[9.5rem_1fr] items-center gap-x-4">
            {[EMBUDO.inicio, ...EMBUDO.pasos.map((p) => p.llega)].map((nombre, i) => {
              const paso = EMBUDO.pasos[i]
              return (
                <Fragment key={nombre}>
                  <Etapa nombre={nombre} valor={embudo[i]} final={!paso} ancha />
                  <span />
                  {paso && (
                    <>
                      <FlechaAbajo />
                      <span className="flex flex-col gap-0.5 py-1">
                        <span className="text-[0.6875rem] text-muted-foreground">{paso.nombre}</span>
                        {casilla(paso, 'Embudo')}
                      </span>
                    </>
                  )}
                </Fragment>
              )
            })}
          </div>
        </div>
      </div>

      <div className="mt-10 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
        {GRUPOS.map((grupo) => (
          <fieldset key={grupo.titulo} className="min-w-0">
            <legend className="text-sm font-medium">
              {grupo.titulo}
              {grupo.deMesAnterior && <span className="font-normal text-muted-foreground"> · {mesAnterior}</span>}
            </legend>
            <div className="mt-2 space-y-1.5">
              {grupo.variables.map(([variable, nombre, formato]) => (
                <label key={variable} className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span className="min-w-0">{nombre}</span>
                  {casilla({ variable, nombre, formato }, grupo.titulo, 'w-20')}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </section>
  )
}

/** Una etapa: el óvalo del libro, con lo que hace falta de ella para una venta. */
function Etapa({ nombre, valor, final, ancha }: { nombre: string; valor: number; final?: boolean; ancha?: boolean }) {
  return (
    <span
      className={cn(
        'flex shrink-0 flex-col items-center justify-center rounded-full border px-4 py-1.5 text-center leading-tight',
        ancha ? 'w-full' : 'min-w-28',
        final ? 'bg-muted' : 'bg-card',
      )}
      style={{ borderColor: 'var(--regla)' }}
    >
      <span className="text-[0.6875rem] whitespace-nowrap text-muted-foreground">{nombre}</span>
      <span className="cifra text-sm font-semibold">{cantidad(valor)}</span>
    </span>
  )
}

/** La flecha entre dos etapas, con su tasa encima de la raya. */
function Flecha({ nombre, children }: { nombre: string; children: React.ReactNode }) {
  return (
    <span className="flex min-w-40 flex-1 flex-col items-center gap-1 px-1 pb-3">
      <span className="text-[0.6875rem] whitespace-nowrap text-muted-foreground">{nombre}</span>
      <span className="flex w-full items-center gap-1.5">
        <Raya />
        {children}
        <Raya punta />
      </span>
    </span>
  )
}

function Raya({ punta }: { punta?: boolean }) {
  return (
    <span aria-hidden="true" className="flex min-w-3 flex-1 items-center" style={{ color: 'color-mix(in oklab, var(--muted-foreground) 55%, transparent)' }}>
      <span className="h-px flex-1 bg-current" />
      {punta && (
        <svg viewBox="0 0 6 10" className="-ml-px h-2.5 w-1.5 shrink-0">
          <path d="M0.5 0.5 5.5 5l-5 4.5" fill="none" stroke="currentColor" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  )
}

function FlechaAbajo() {
  return (
    <span aria-hidden="true" className="flex h-full min-h-10 flex-col items-center py-1" style={{ color: 'color-mix(in oklab, var(--muted-foreground) 55%, transparent)' }}>
      <span className="w-px flex-1 bg-current" />
      <svg viewBox="0 0 10 6" className="-mt-px h-1.5 w-2.5 shrink-0">
        <path d="M0.5 0.5 5 5.5l4.5-5" fill="none" stroke="currentColor" strokeLinejoin="round" />
      </svg>
    </span>
  )
}
