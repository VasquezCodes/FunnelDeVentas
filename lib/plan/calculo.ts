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
 *  6. Los gastos de captación: publicidad, el equipo de prospección
 *     (`equipoDeProspeccion`, de las hojas «E. … Forecast»), comisiones y
 *     contenido. El libro los adelanta uno o dos meses a los leads que traen.
 */

import type { Canal, Unidad } from '@/lib/tipos'
import { CANALES, NOMBRE_CANAL } from '@/lib/tipos'

/** Las hipótesis de los gastos de captación: el modelo de equipos de las hojas «E. … Forecast». */
export const VARIABLES_DE_GASTOS = [
  'SDRO_Leads',
  'SDRO_Fijo',
  'SDRO_Fijo2',
  'SDRO_Variable',
  'SDRO_VariablePorVenta',
  'EO_Fijo',
  'EO_Variable',
  'EO_VariableCada',
  'EO_NuevasCampañas',
  'EO_NuevasCampañasCada',
  'Contratación_EV',
  'Contratación_EV_MesesAntes',
  'MB_CosteMens',
  'Referidos_ComVenta',
  'Afiliados_ComVenta',
  // Estas no son un nombre del libro sino la suma de varios (`entradasDelLibro`).
  'Herramientas_Prospeccion',
  'Contenido_CosteMens',
  // El alta de Hypertide, repartida en meses desde una fecha (número de serie de Excel).
  'Tools_EV_HypertideSetup',
  'Tools_EV_HypertideSetupMeses',
  'Tools_EV_HypertideSetupFecha',
] as const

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
  ...VARIABLES_DE_GASTOS,
] as const

export type VariableDelPlan = (typeof VARIABLES_DEL_PLAN)[number]
export type VariableDeGastos = (typeof VARIABLES_DE_GASTOS)[number]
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

/**
 * Lo que cuesta el equipo de prospección cada mes («E. Ventas Forecast»,
 * fila 133): los SDR, el especialista outbound, sus herramientas y lo que
 * cuesta contratar.
 */
function equipoDeProspeccion(contactos: number[], ventas: number[], meses: MesDelPlan[], v: Variables): number[] {
  const sdr = contactos.map((x) => Math.ceil(x / v.SDRO_Leads))
  // El primer mes del plan no cuenta como incorporación: el equipo ya está.
  const incorporados = sdr.map((uds, k) => (k === 0 ? 0 : Math.max(0, uds - sdr[k - 1])))
  // Se contrata unos meses antes de que se incorporen. El especialista outbound
  // es siempre uno (`EO_UDS` en el libro), así que nunca se contrata.
  const antes = Math.trunc(v.Contratación_EV_MesesAntes)
  return sdr.map((uds, k) => {
    // Los tres primeros meses de un SDR cobra un fijo; después, otro.
    const nuevos = Math.min(uds, incorporados.slice(Math.max(0, k - 2), k + 1).reduce((a, b) => a + b, 0))
    const sdrEuros =
      nuevos * v.SDRO_Fijo + (uds - nuevos) * v.SDRO_Fijo2 + ventas[k] * v.Setup * (v.SDRO_Variable + v.SDRO_VariablePorVenta)
    const campaña = v.EO_NuevasCampañasCada > 0 && k % v.EO_NuevasCampañasCada === 0 ? v.EO_NuevasCampañas : 0
    const eo = v.EO_Fijo + v.EO_Variable * Math.ceil(contactos[k] / v.EO_VariableCada) + campaña
    const contratacion = (incorporados[k + antes] ?? 0) * v.Contratación_EV
    return sdrEuros + eo + v.Herramientas_Prospeccion + altaDeHypertide(meses[k], v) + contratacion
  })
}

/**
 * La cuota del alta de Hypertide en un mes (`Tools_EV_HypertideSetup_EUR`):
 * el alta se reparte en cuotas mensuales desde su fecha, y el primer y el
 * último mes pagan por los días que les tocan.
 */
function altaDeHypertide({ anio, mes }: MesDelPlan, v: Variables): number {
  const dia = 86_400_000
  const desdeSerie = (serie: number) => new Date(Date.UTC(1899, 11, 30) + Math.floor(serie) * dia)
  const inicio = desdeSerie(v.Tools_EV_HypertideSetupFecha)
  const meses = Math.trunc(v.Tools_EV_HypertideSetupMeses)
  // EDATE: el mismo día `meses` meses después, o el último del mes si no lo tiene.
  const [a, m] = [inicio.getUTCFullYear(), inicio.getUTCMonth() + meses]
  const fin = new Date(Date.UTC(a, m, Math.min(inicio.getUTCDate(), new Date(Date.UTC(a, m + 1, 0)).getUTCDate())))
  const cuota = v.Tools_EV_HypertideSetup / Math.max(1, meses)
  const primero = Date.UTC(anio, mes - 1, 1)
  const ultimo = Date.UTC(anio, mes, 0)
  const diasDelMes = new Date(ultimo).getUTCDate()

  if (ultimo < inicio.getTime() || primero >= fin.getTime()) return 0
  const mismoMes = (d: Date) => d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1
  const parte = mismoMes(inicio)
    ? (ultimo - inicio.getTime()) / dia + 1
    : mismoMes(fin)
      ? fin.getUTCDate() - 1
      : diasDelMes
  return redondear((cuota * parte) / diasDelMes, 2)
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

  const calendario = meses.map((_, k) => {
    const indice = mesInicial.mes - 1 + k
    return { anio: mesInicial.anio + Math.floor(indice / 12), mes: (indice % 12) + 1 }
  })

  // ── Gastos de captación ───────────────────────────────────────────────
  // Lo que se gasta un mes es lo que piden los leads de `n` meses después;
  // los últimos meses del plan se quedan a cero, como en el libro.
  const serie = (clave: string) => filas.find((f) => f.clave === clave)!.valores
  const adelantar = (valores: number[], n: number) => valores.map((_, k) => valores[k + n] ?? 0)
  const ventasDe = (canal: Canal) => serie(`Ventas_FLECHA_${NOMBRE_CANAL[canal]}`)
  const gastos = [
    euros(
      'Publicidad',
      adelantar(serie('Publicidad_Impresiones').map((x) => (x / 1000) * v.CPM + v.MB_CosteMens), 2),
      'Gastos_Publicidad',
    ),
    euros(
      'Prospección',
      adelantar(equipoDeProspeccion(serie('Prospeccion_Contactos'), ventasDe('prospeccion'), calendario, v), 1),
      'Gastos_Prospeccion',
    ),
    euros('Referidos', por(ventasDe('referidos'), v.Referidos_ComVenta), 'Gastos_Referidos'),
    euros('Afiliados', por(ventasDe('afiliados'), v.Afiliados_ComVenta), 'Gastos_Afiliados'),
    euros('Contenido', adelantar(meses.map(() => v.Contenido_CosteMens), 2), 'Gastos_Contenido'),
  ]
  euros(
    'TOTAL GASTOS DE CAPTACIÓN',
    meses.map((_, k) => gastos.reduce((suma, g) => suma + g[k], 0)),
  )

  return { meses: calendario, filas }
}
