/**
 * El plan propio: el que se calcula aquí con las entradas guardadas, en vez
 * de leerse ya calculado del libro.
 *
 * Del libro solo quedan las filas que el cálculo no hace —los gastos de
 * captación, que salen del modelo de equipos— y solo en los meses del plan.
 */

import { calcularPlan, type EntradasDelPlan } from '@/lib/plan/calculo'
import { planDesdeHojas, type HojaDelPlan, type PlanLeido } from '@/lib/plan/excel'

export function planPropio(entradas: EntradasDelPlan, hojaDelLibro: HojaDelPlan): PlanLeido {
  return planDesdeHojas([calcularPlan(entradas), hojaDelLibro], new Map(Object.entries(entradas.variables)))
}
