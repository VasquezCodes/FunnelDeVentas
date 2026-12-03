/**
 * ¿Son estas unas entradas con las que se puede calcular el plan?
 *
 * Las entradas llegan de fuera dos veces —del navegador al guardar y de
 * Postgres al leer— y las dos pasan por aquí. Lo que sale es un objeto nuevo,
 * solo con los campos del plan.
 */

import { CANALES, type Canal } from '@/lib/tipos'
import { VARIABLES_DEL_PLAN, type EntradasDelPlan, type VariableDelPlan } from '@/lib/plan/calculo'

export type ResultadoEntradas = { ok: true; entradas: EntradasDelPlan } | { ok: false; mensaje: string }

/** Además de las CVR: los contactos que lleva un SDR y el tramo del variable del outbound. */
const DIVIDEN = new Set<VariableDelPlan>(['SDRO_Leads', 'EO_VariableCada'])

/** Diez años de plan. El libro trae menos de tres. */
const MAX_MESES = 120

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null
const noNegativo = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0
const entero = (x: unknown, min: number, max: number): x is number => Number.isInteger(x) && noNegativo(x) && x >= min && x <= max

export function limpiarEntradas(dato: unknown): ResultadoEntradas {
  const mal = (mensaje: string): ResultadoEntradas => ({ ok: false, mensaje })

  if (!esObjeto(dato) || !esObjeto(dato.mesInicial) || !Array.isArray(dato.meses) || !esObjeto(dato.variables)) {
    return mal('Las entradas del plan no tienen la forma esperada.')
  }

  const { anio, mes } = dato.mesInicial
  if (!entero(anio, 2000, 2100) || !entero(mes, 1, 12)) return mal('El primer mes del plan no es válido.')
  if (dato.meses.length < 1 || dato.meses.length > MAX_MESES) return mal(`El plan tiene que tener entre 1 y ${MAX_MESES} meses.`)

  const meses: EntradasDelPlan['meses'] = []
  for (const [k, m] of dato.meses.entries()) {
    const cual = `del mes ${k + 1} del plan`
    if (!esObjeto(m) || !esObjeto(m.reparto)) return mal('Las entradas del plan no tienen la forma esperada.')
    if (!entero(m.ventas, 0, 1_000_000)) return mal(`Las ventas ${cual} tienen que ser un número entero, cero o más.`)
    const reparto = {} as Record<Canal, number>
    for (const canal of CANALES) {
      const peso = m.reparto[canal]
      if (!noNegativo(peso)) return mal(`El reparto por canal ${cual} tiene que ser cero o más en cada canal.`)
      reparto[canal] = peso
    }
    meses.push({ ventas: m.ventas, reparto })
  }

  const variables = {} as Record<VariableDelPlan, number>
  for (const nombre of VARIABLES_DEL_PLAN) {
    const valor = dato.variables[nombre]
    if (!noNegativo(valor)) return mal(`«${nombre}» tiene que ser un número, cero o más.`)
    // Todas las CVR dividen: una a cero deja el plan en infinito.
    if ((nombre.startsWith('CVR_') || DIVIDEN.has(nombre)) && valor === 0) {
      return mal(`«${nombre}» no puede ser cero: el plan divide entre ella.`)
    }
    variables[nombre] = valor
  }
  if (variables.Churn > 1) return mal('El churn no puede pasar del 100 %.')

  return { ok: true, entradas: { mesInicial: { anio, mes }, meses, variables } }
}
