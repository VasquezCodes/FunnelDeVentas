/**
 * Los reales que ve el tablero: lo del CRM para los indicadores que ya
 * vienen de HighLevel y lo tecleado para el resto. La captura manual es
 * temporal (spec de HighLevel, «Decisión posterior»): cuando todo tenga
 * fuente, esto desaparece.
 */

import type { ValoresPorQuincena } from '@/lib/reales/mes'

export function mezclar(
  manual: ValoresPorQuincena,
  crm: ValoresPorQuincena,
  idsCrm: ReadonlySet<string>,
): ValoresPorQuincena {
  const salida: ValoresPorQuincena = {}
  for (const id of new Set([...Object.keys(manual), ...Object.keys(crm)])) {
    const propios = Object.entries(manual[id] ?? {}).filter(([indicador]) => !idsCrm.has(indicador))
    const delCrm = Object.entries(crm[id] ?? {}).filter(([indicador]) => idsCrm.has(indicador))
    const valores = Object.fromEntries([...propios, ...delCrm])
    if (Object.keys(valores).length > 0) salida[id] = valores
  }
  return salida
}
