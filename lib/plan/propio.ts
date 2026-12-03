/**
 * El plan propio: el que se calcula aquí con las versiones guardadas, en vez
 * de leerse ya calculado del libro. Cada mes sale de la versión que lo rige
 * (`lib/plan/versiones.ts`); las tasas del tablero, de la última.
 *
 * Del libro solo quedan las filas que el cálculo no hace —los gastos de
 * captación, que salen del modelo de equipos— y solo en los meses del plan.
 */

import { planDesdeHojas, type HojaDelPlan, type PlanLeido } from '@/lib/plan/excel'
import { componerPlan, type VersionDelPlan } from '@/lib/plan/versiones'

export function planPropio(versiones: VersionDelPlan[], hojaDelLibro: HojaDelPlan): PlanLeido {
  const variables = versiones.at(-1)!.entradas.variables
  return planDesdeHojas([componerPlan(versiones), hojaDelLibro], new Map(Object.entries(variables)))
}
