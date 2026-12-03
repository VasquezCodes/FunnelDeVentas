/**
 * Las entradas del plan, sacadas de un libro del plan de negocio.
 *
 * Lee solo lo que en el libro se teclea —la hoja «PV Input» y las variables
 * por su nombre definido— y nada de lo que el libro calcula: eso lo hace
 * `calcularPlan`. Sirve para comprobar el cálculo contra un libro y para
 * arrancar el plan con las cifras que ya tienen.
 */

import * as XLSX from 'xlsx'

import type { Canal } from '@/lib/tipos'
import { CANALES, NOMBRE_CANAL } from '@/lib/tipos'
import { VARIABLES_DE_GASTOS, VARIABLES_DEL_PLAN, type EntradasDelPlan, type VariableDelPlan } from '@/lib/plan/calculo'
import { anioMesDeSerial } from '@/lib/plan/excel'
import { valoresDeNombres } from '@/lib/plan/variables'

const HOJA = 'PV Input'
const FILA_VENTAS = 'Setup (Ventas FLECHA)'
// Donde viven las hipótesis del modelo de equipos.
const CONDICIONES = ['E. Ventas Condiciones', 'E. Clientes Condiciones', 'E. Otros Condiciones']

/** Las variables que en el libro son la suma de varias casillas con nombre. */
const SUMAS: Partial<Record<VariableDelPlan, string[]>> = {
  // Las de «E. Ventas Forecast», filas 101 a 114; el alta de Hypertide va aparte.
  Herramientas_Prospeccion: [
    'Tools_EV_Instantly',
    'Tools_EV_Apollo',
    'Tools_EV_ZeroBounce',
    'Tools_EV_Hypertide',
    'Tools_EV_Apify',
    'Tools_EV_Bettercontact',
    'Tools_EV_Lusha',
    'Tools_EV_Clay',
    'Tools_EV_ColdIQ',
    'Tools_EV_Lemlist',
    'Tools_EV_LinkedIn',
    'Tools_EV_Ocean',
    'Tools_EV_OpenAI',
    'Tools_EV_SalesNavigator',
  ],
  // «E. Otros Forecast», fila 189.
  Contenido_CosteMens: ['SEO_S_CosteAgencia', 'SEO_CS_CosteAgencia', 'SEO_C_CosteAgencia', 'Tools_EM_Streamyard'],
}

// El libro lee las casillas de gastos con N(): una vacía cuenta como cero.
const DE_GASTOS = new Set<string>(VARIABLES_DE_GASTOS)

export function entradasDelLibro(contenido: ArrayBuffer): EntradasDelPlan {
  const libro = XLSX.read(contenido, { cellFormula: false, cellStyles: false, sheets: [HOJA, 'Variables', ...CONDICIONES] })
  const hoja = libro.Sheets[HOJA]
  if (!hoja) throw new Error(`El libro no tiene la hoja «${HOJA}».`)

  // ── Variables ─────────────────────────────────────────────────────────
  const nombres = valoresDeNombres(libro)
  const faltan = [...VARIABLES_DEL_PLAN, 'MesActual'].filter((n) => !DE_GASTOS.has(n) && !nombres.has(n))
  if (faltan.length > 0) throw new Error(`Al libro le faltan estos nombres definidos: ${faltan.join(', ')}.`)

  const valor = (n: string) => nombres.get(n) ?? 0
  const variables = Object.fromEntries(
    VARIABLES_DEL_PLAN.map((n) => [n, SUMAS[n]?.reduce((suma, x) => suma + valor(x), 0) ?? valor(n)]),
  ) as Record<VariableDelPlan, number>
  const mesInicial = anioMesDeSerial(nombres.get('MesActual')!)
  if (!mesInicial) throw new Error('«MesActual» no es una fecha.')

  // ── PV Input: una columna por mes, una fila por dato ──────────────────
  const filas = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, defval: null, raw: true })
  const porEtiqueta = new Map(filas.map((f) => [String(f[0] ?? '').trim().normalize('NFC'), f]))
  const filaDe = (etiqueta: string): unknown[] => {
    const f = porEtiqueta.get(etiqueta)
    if (!f) throw new Error(`La hoja «${HOJA}» no tiene la fila «${etiqueta}».`)
    return f
  }
  const ventas = filaDe(FILA_VENTAS)
  const porCanal = CANALES.map((canal) => [canal, filaDe(NOMBRE_CANAL[canal])] as const)

  // El plan empieza en MesActual; las columnas anteriores son historia.
  const columnas = (filas[0] ?? []).map((celda) => (typeof celda === 'number' ? anioMesDeSerial(celda) : null))
  const primera = columnas.findIndex((m) => m?.anio === mesInicial.anio && m.mes === mesInicial.mes)
  if (primera < 0) throw new Error(`La hoja «${HOJA}» no tiene la columna de «MesActual».`)

  // Celda vacía = 0: un canal sin porcentaje ese mes no se lleva nada.
  const numero = (celda: unknown) => (typeof celda === 'number' ? celda : 0)
  const meses: EntradasDelPlan['meses'] = []
  for (let col = primera; columnas[col]; col++) {
    meses.push({
      ventas: numero(ventas[col]),
      reparto: Object.fromEntries(porCanal.map(([canal, f]) => [canal, numero(f[col])])) as Record<Canal, number>,
    })
  }

  return { mesInicial, meses, variables }
}
