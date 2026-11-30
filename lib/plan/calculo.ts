/**
 * El plan de ventas, calculado aquí en vez de leído del Excel.
 *
 * Réplica de la hoja «Plan de Ventas» del libro del plan de negocio: las
 * mismas filas, en el mismo orden, con las mismas fórmulas. Se comprueba
 * celda a celda contra el libro (calculo.test.ts, scripts/validar-plan.mts).
 *
 * ── De dónde nace el plan ────────────────────────────────────────────────
 * De lo único que se teclea: cuántas ventas FLECHA se quieren cada mes y cómo
 * se reparten entre canales (hoja «PV Input»), más las hipótesis de la hoja
 * «Variables». Todo lo demás sale de ahí:
 *
 *  1. El embudo se calcula hacia atrás, dividiendo por la tasa de cada paso
 *     y redondeando:
 *
 *       ventas ÷ cierre = propuestas ÷ tasa de propuestas = discoveries
 *              ÷ cualificación = llamadas ÷ conversión a llamada = leads
 *
 *  2. Cada etapa se reparte entre canales con los porcentajes del mes, en
 *     unidades enteras que suman el total (`repartir`).
 *  3. Los leads de cada canal piden su materia prima: clics e impresiones,
 *     contactos, visitas, envíos (`INSUMOS`).
 *  4. Las mensualidades son las del mes anterior menos el churn, más las
 *     ventas del mes anterior. Cada `ARCOCada` ventas FLECHA hay una ARCO.
 *  5. El dinero es unidades × precio, más «otros ingresos» como porcentaje.
 *
 * ── Lo que no está ───────────────────────────────────────────────────────
 * Las filas de gastos de captación y de coste por discovery (de la 77 hacia
 * abajo en la hoja). No salen de las ventas sino del modelo de equipos:
 * sueldos, contrataciones y herramientas, en las hojas «E. … Forecast».
 */

import type { Canal, Unidad } from '@/lib/tipos'
import { CANALES, NOMBRE_CANAL } from '@/lib/tipos'

/**
 * Las hipótesis del plan, con el nombre definido que tienen en el libro
 * (`CVR_Cierre` → Variables!$G$22). Se conserva ese nombre para que una
 * fórmula de aquí se pueda leer al lado de la del Excel.
 */
export const VARIABLES_DEL_PLAN = [
  // El embudo.
  'CVR_Llamada',
  'CVR_Cualificación',
  'CVR_Propuestas',
  'CVR_Cierre',
  // De la materia prima de cada canal a sus leads.
  'CVR_LinkCTR',
  'CVR_Publicidad',
  'CPM',
  'CVR_Prospección',
  'CVR_Referidos',
  'CVR_Referidos_Reactiv',
  'CVR_Afiliados',
  'CVR_Afiliados_Reactiv',
  'CVR_Contenido',
  'CVR_VisitasContenidoLargo',
  'CVR_Newsletter',
  'CVR_Apertura',
  // Precios y recurrencia.
  'Setup',
  'Mensualidad',
  'SetupARCO',
  'MensualidadARCO',
  'Churn',
  'ARCOCada',
  'OtrosIngresos',
  'OtrosIngresosComisión',
  // El mes anterior al primero del plan. En el libro salen de las facturas.
  'Setup_Anterior',
  'Mens_Anterior',
  'SetupARCO_Anterior',
  'MensARCO_Anterior',
] as const

export type VariableDelPlan = (typeof VARIABLES_DEL_PLAN)[number]
type Variables = Record<VariableDelPlan, number>

export interface MesDelPlan {
  anio: number
  mes: number
}

export interface EntradasDelPlan {
  /** «MesActual» en el libro: el primer mes del plan. */
  mesInicial: MesDelPlan
  /** Un elemento por mes, desde `mesInicial`. Es la hoja «PV Input». */
  meses: Array<{
    /** Ventas FLECHA que se quieren ese mes. */
    ventas: number
    /** Peso de cada canal. Se normaliza: no hace falta que sumen 1. */
    reparto: Record<Canal, number>
  }>
  variables: Variables
}

/** Una fila de la hoja: clave (columna A), etiqueta (B) y un valor por mes. */
export interface FilaDelPlan {
  clave?: string
  etiqueta: string
  unidad: Unidad
  /** Solo en las filas que reparten una etapa del embudo: de qué canal es. */
  canal?: Canal
  valores: number[]
}

export interface PlanCalculado {
  meses: MesDelPlan[]
  /** En el orden de la hoja «Plan de Ventas». */
  filas: FilaDelPlan[]
}

/**
 * El embudo, de la venta hacia atrás. Cada etapa es la anterior dividida por
 * su tasa; la primera no tiene tasa porque es la que se teclea.
 */
const EMBUDO: Array<{ clave: string; etiqueta: string; tasa?: VariableDelPlan }> = [
  { clave: 'Ventas_FLECHA', etiqueta: 'Setup (Ventas FLECHA)' },
  { clave: 'Propuestas_FLECHA', etiqueta: 'Propuestas', tasa: 'CVR_Cierre' },
  { clave: 'Discoveries_FLECHA', etiqueta: 'Discoveries', tasa: 'CVR_Propuestas' },
  { clave: 'Llamadas_FLECHA', etiqueta: 'Llamadas Iniciales', tasa: 'CVR_Cualificación' },
  { clave: 'ELeads_FLECHA', etiqueta: 'Engaged Leads', tasa: 'CVR_Llamada' },
]

/**
 * La materia prima de cada canal. Cada paso parte del anterior, y el primero
 * de los leads del canal.
 */
const INSUMOS: Array<{
  canal: Canal
  pasos: Array<{ clave: string; etiqueta: string; unidad?: Unidad; de: (anterior: number, v: Variables) => number }>
}> = [
  {
    canal: 'publicidad',
    pasos: [
      { clave: 'Publicidad_Clicks', etiqueta: 'Clicks Landing/Formulario', de: (x, v) => redondear(x / v.CVR_Publicidad) },
      { clave: 'Publicidad_Impresiones', etiqueta: 'Nº Impresiones', de: (x, v) => redondear(x / v.CVR_LinkCTR) },
      { clave: 'Publicidad_Inversion', etiqueta: 'Inversión en Publicidad', unidad: 'moneda', de: (x, v) => (x / 1000) * v.CPM },
    ],
  },
  {
    canal: 'prospeccion',
    pasos: [
      { clave: 'Prospeccion_Contactos', etiqueta: 'Contactos a Prospectar', de: (x, v) => redondear(x / v.CVR_Prospección) },
    ],
  },
  {
    canal: 'referidos',
    pasos: [
      { clave: 'Referidos_Contactos', etiqueta: 'Contactos Reactivados', de: (x, v) => redondear(x / v.CVR_Referidos) },
      { clave: 'Referidos_Reactivaciones', etiqueta: 'Reactivaciones a Hacer', de: (x, v) => redondear(x / v.CVR_Referidos_Reactiv, 2) },
    ],
  },
  {
    canal: 'afiliados',
    pasos: [
      { clave: 'Afiliados_Contactos', etiqueta: 'Contactos Reactivados', de: (x, v) => redondear(x / v.CVR_Afiliados) },
      { clave: 'Afiliados_Reactivaciones', etiqueta: 'Reactivaciones a Hacer', de: (x, v) => redondear(x / v.CVR_Afiliados_Reactiv, 2) },
    ],
  },
  {
    canal: 'contenido',
    pasos: [
      { clave: 'Contenido_Visitas', etiqueta: 'Visitas a Contenido Largo', de: (x, v) => redondear(x / v.CVR_Contenido) },
      { clave: 'Contenido_Creacion', etiqueta: 'Nº Contenidos Largos a Crear', de: (x, v) => redondear(x / v.CVR_VisitasContenidoLargo, 2) },
    ],
  },
  {
    canal: 'newsletter',
    pasos: [
      { clave: 'Newsletter_AEmail', etiqueta: 'Aperturas de Email News', de: (x, v) => redondear(x / v.CVR_Newsletter) },
      { clave: 'Newsletter_EEmail', etiqueta: 'Nº Emails a Enviar', de: (x, v) => redondear(x / v.CVR_Apertura, 2) },
    ],
  },
]

/**
 * ROUND de Excel. Excel redondea sobre los 15 dígitos que enseña, no sobre
 * el binario: 1,005 a dos decimales es 1,01 aunque por dentro sea 1,00499….
 */
function redondear(x: number, decimales = 0): number {
  const factor = 10 ** decimales
  return (Math.sign(x) * Math.round(Number((Math.abs(x) * factor).toPrecision(15)))) / factor
}

/**
 * Reparte un total entero entre canales según sus pesos, sin decimales y sin
 * perder ni inventar unidades: cada canal se queda la parte entera de lo que
 * le toca y las unidades que sobran van a los de mayor resto. Es `Canal_UDS`
 * en el libro.
 */
function repartir(total: number, pesos: number[]): number[] {
  // Suma de izquierda a derecha, como Excel: los empates de resto se deciden
  // en el último bit, y sumar en otro orden cambia a qué canal va la unidad.
  const suma = pesos.reduce((a, b) => a + b, 0)
  if (suma <= 0) return pesos.map(() => 0)

  const bruto = pesos.map((peso) => total * (peso / suma))
  const base = bruto.map(Math.floor)
  const faltan = total - base.reduce((a, b) => a + b, 0)
  // A igual resto gana el canal que va antes: `sort` es estable, como SORTBY.
  const conUnaMas = new Set(
    bruto
      .map((_, i) => i)
      .sort((a, b) => bruto[b] - base[b] - (bruto[a] - base[a]))
      .slice(0, Math.max(0, faltan)),
  )
  return base.map((unidades, i) => unidades + (conUnaMas.has(i) ? 1 : 0))
}

/**
 * Clientes que pagan mensualidad cada mes: los del mes anterior que siguen
 * (churn, redondeado) más las ventas del mes anterior, que empiezan a pagar
 * al mes siguiente de firmar.
 */
function mensualidades(delMesAnterior: number, ventasDelMesAnterior: number[], churn: number): number[] {
  let clientes = delMesAnterior
  return ventasDelMesAnterior.map((ventas) => (clientes = redondear(clientes * (1 - churn)) + ventas))
}

export function calcularPlan({ mesInicial, meses, variables: v }: EntradasDelPlan): PlanCalculado {
  const filas: FilaDelPlan[] = []
  const fila = (
    etiqueta: string,
    valores: number[],
    clave?: string,
    { unidad = 'cantidad', canal }: { unidad?: Unidad; canal?: Canal } = {},
  ): number[] => {
    filas.push({ ...(clave ? { clave } : {}), etiqueta, unidad, ...(canal ? { canal } : {}), valores })
    return valores
  }

  const ventas = meses.map((m) => m.ventas)
  const pesos = meses.map((m) => CANALES.map((canal) => m.reparto[canal]))

  // ── Unidades ──────────────────────────────────────────────────────────
  // Una venta ARCO cada `ARCOCada` ventas FLECHA, contadas desde el primer
  // mes del plan.
  const cada = Math.max(1, v.ARCOCada)
  let acumuladas = 0
  const ventasArco = ventas.map((delMes) => {
    const antes = acumuladas
    acumuladas += delMes
    return Math.floor(acumuladas / cada) - Math.floor(antes / cada)
  })
  // El churn de ARCO es la mitad del de FLECHA (Variables!C18).
  const mensArco = mensualidades(v.MensARCO_Anterior, [v.SetupARCO_Anterior, ...ventasArco.slice(0, -1)], v.Churn / 2)
  const mensFlecha = mensualidades(v.Mens_Anterior, [v.Setup_Anterior, ...ventas.slice(0, -1)], v.Churn)

  fila('Setup (Ventas ARCO)', ventasArco, 'Ventas_ARCO')
  fila('Mensualidad (ARCO)', mensArco)
  fila('Mensualidad (FLECHA)', mensFlecha)

  // ── El embudo y su reparto por canal ──────────────────────────────────
  let etapa = ventas
  let porCanal: number[][] = []
  for (const { clave, etiqueta, tasa } of EMBUDO) {
    if (tasa) etapa = etapa.map((x) => redondear(x / v[tasa]))
    fila(etiqueta, etapa, clave)
    const porMes = etapa.map((total, k) => repartir(total, pesos[k]))
    porCanal = CANALES.map((canal, i) =>
      fila(
        NOMBRE_CANAL[canal],
        porMes.map((reparto) => reparto[i]),
        `${clave}_${NOMBRE_CANAL[canal]}`,
        { canal },
      ),
    )
  }

  // ── Insumos: de los leads de cada canal a su materia prima ────────────
  for (const { canal, pasos } of INSUMOS) {
    let serie = porCanal[CANALES.indexOf(canal)]
    for (const { clave, etiqueta, unidad, de } of pasos) {
      serie = fila(
        etiqueta,
        serie.map((x) => de(x, v)),
        clave,
        { unidad },
      )
    }
  }

  // ── Dinero ────────────────────────────────────────────────────────────
  const euros = (etiqueta: string, valores: number[], clave?: string) => fila(etiqueta, valores, clave, { unidad: 'moneda' })
  const por = (unidades: number[], precio: number) => unidades.map((x) => x * precio)
  const flechaMens = euros('FLECHA Mensualidad', por(mensFlecha, v.Mensualidad))
  const flechaSetup = euros('FLECHA Setup (Ventas)', por(ventas, v.Setup), 'Ventas_FLECHA_Ingreso')
  const arcoMens = euros('ARCO Mensualidad', por(mensArco, v.MensualidadARCO))
  const arcoSetup = euros('ARCO Setup (Ventas)', por(ventasArco, v.SetupARCO), 'Ventas_ARCO_Ingreso')
  const servicios = meses.map((_, k) => flechaMens[k] + flechaSetup[k] + arcoMens[k] + arcoSetup[k])
  const otros = euros(
    'Otros Ingresos',
    servicios.map((x) => x * v.OtrosIngresos * (1 - v.OtrosIngresosComisión)),
    'Ventas_Otros_Ingreso',
  )
  euros(
    'Ingresos',
    servicios.map((x, k) => x + otros[k]),
  )

  return {
    meses: meses.map((_, k) => {
      const indice = mesInicial.mes - 1 + k
      return { anio: mesInicial.anio + Math.floor(indice / 12), mes: (indice % 12) + 1 }
    }),
    filas,
  }
}
