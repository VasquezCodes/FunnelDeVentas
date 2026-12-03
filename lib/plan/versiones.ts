/**
 * Las versiones del plan: cada guardado rige desde el mes que se elige al
 * guardar, y los meses anteriores se quedan con el plan que tenían.
 *
 * Cada versión son unas entradas completas, con todos sus meses. Para cada
 * mes manda la última versión guardada que ya rige en él (`desde` ≤ mes):
 * guardar después con un `desde` anterior pisa también a las de antes. Un
 * mes que ninguna versión rige todavía (el histórico recién abierto, por
 * ejemplo) sale de la primera versión que lo tenga.
 *
 * Cada versión se calcula entera y de ella se toma solo la columna del mes:
 * así cada mes es exactamente el que se veía al guardar esa versión.
 */

import { calcularPlan, VARIABLES_DEL_PLAN, type EntradasDelPlan, type MesDelPlan, type PlanCalculado } from '@/lib/plan/calculo'
import { CANALES } from '@/lib/tipos'

export interface VersionDelPlan {
  /** Desde qué mes rige. Sin mes, no rige ninguno: solo rellena los que no tiene otra versión. */
  desde: MesDelPlan | null
  entradas: EntradasDelPlan
}

/** Desde aquí se lleva el plan: los meses anteriores al libro se abren en blanco. */
export const PRIMER_MES_DEL_PLAN: MesDelPlan = { anio: 2026, mes: 1 }

const indice = ({ anio, mes }: MesDelPlan) => anio * 12 + mes - 1
const delIndice = (i: number): MesDelPlan => ({ anio: Math.floor(i / 12), mes: (i % 12) + 1 })

export const mismoMes = (a: MesDelPlan, b: MesDelPlan) => indice(a) === indice(b)
export const antesDe = (a: MesDelPlan, b: MesDelPlan) => indice(a) < indice(b)

/** Los meses de unas entradas, en orden. */
export const mesesDe = (entradas: EntradasDelPlan): MesDelPlan[] =>
  entradas.meses.map((_, k) => delIndice(indice(entradas.mesInicial) + k))

/** Las entradas con los meses que faltan hasta `PRIMER_MES_DEL_PLAN`, en blanco. */
export function conHistorico(entradas: EntradasDelPlan): EntradasDelPlan {
  const faltan = indice(entradas.mesInicial) - indice(PRIMER_MES_DEL_PLAN)
  if (faltan <= 0) return entradas
  const enBlanco = () => ({ ventas: 0, reparto: Object.fromEntries(CANALES.map((c) => [c, 0])) as EntradasDelPlan['meses'][number]['reparto'] })
  return {
    ...entradas,
    mesInicial: PRIMER_MES_DEL_PLAN,
    meses: [...Array.from({ length: faltan }, enBlanco), ...entradas.meses],
  }
}

/** El plan de los meses pedidos (por defecto, todos los de alguna versión), cada uno con la versión que lo rige. */
export function componerPlan(versiones: VersionDelPlan[], meses?: MesDelPlan[]): PlanCalculado {
  if (versiones.length === 0) throw new Error('No hay ninguna versión del plan que componer.')

  const calculados = versiones.map((v) => calcularPlan(v.entradas))
  const columna = (k: number, mes: MesDelPlan) => calculados[k].meses.findIndex((m) => mismoMes(m, mes))

  const todos = (meses ?? [...new Set(calculados.flatMap((c) => c.meses.map(indice)))].sort((a, b) => a - b).map(delIndice))
    // Un mes que no tiene ninguna versión no se puede enseñar.
    .filter((mes) => calculados.some((c) => c.meses.some((m) => mismoMes(m, mes))))
  // Para cada mes: qué versión manda y en qué columna suya está.
  const origen = todos.map((mes) => {
    let k = versiones.findLastIndex((v, i) => v.desde !== null && !antesDe(mes, v.desde) && columna(i, mes) >= 0)
    if (k < 0) k = versiones.findIndex((_, i) => columna(i, mes) >= 0)
    return { k, col: columna(k, mes) }
  })

  // Todas las versiones dan las mismas filas, en el mismo orden: es el mismo cálculo.
  return {
    meses: todos,
    filas: calculados[0].filas.map((fila, f) => ({
      ...fila,
      valores: origen.map(({ k, col }) => calculados[k].filas[f].valores[col]),
    })),
  }
}

/** El primer mes cuyas ventas o reparto cambian. Un mes que antes no existía cuenta solo si se ha tecleado algo. */
export function primerMesCambiado(antes: EntradasDelPlan, ahora: EntradasDelPlan): MesDelPlan | undefined {
  const previo = new Map(mesesDe(antes).map((mes, k) => [indice(mes), antes.meses[k]]))
  return mesesDe(ahora).find((mes, k) => {
    const a = previo.get(indice(mes))
    const b = ahora.meses[k]
    if (!a) return b.ventas !== 0 || CANALES.some((c) => b.reparto[c] !== 0)
    return a.ventas !== b.ventas || CANALES.some((c) => a.reparto[c] !== b.reparto[c])
  })
}

/**
 * Desde qué mes se propone que rija un cambio: el primer mes cambiado y, si
 * cambian las hipótesis, como tarde el mes en curso (una tasa nueva no
 * reescribe el pasado salvo que se pida).
 */
export function desdePropuesto(antes: EntradasDelPlan, ahora: EntradasDelPlan, hoy: MesDelPlan): MesDelPlan | null {
  const cambiado = primerMesCambiado(antes, ahora)
  const hipotesis = VARIABLES_DEL_PLAN.some((v) => ahora.variables[v] !== antes.variables[v])

  const candidatos = [cambiado, hipotesis ? hoy : undefined].filter((m): m is MesDelPlan => m !== undefined)
  if (candidatos.length === 0) return null
  const primero = candidatos.reduce((a, b) => (antesDe(b, a) ? b : a))
  // Siempre dentro de los meses de las entradas.
  const meses = mesesDe(ahora)
  if (antesDe(primero, meses[0])) return meses[0]
  return antesDe(meses.at(-1)!, primero) ? meses.at(-1)! : primero
}
