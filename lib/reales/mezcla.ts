/**
 * Los reales que ve el tablero: lo de cada fuente para los indicadores que
 * manda y lo tecleado para el resto. La captura manual es temporal (spec de
 * HighLevel, «Decisión posterior»): cuando todo tenga fuente, esto desaparece.
 */

import type { ValoresPorQuincena } from '@/lib/reales/mes'

export function mezclar(
  manual: ValoresPorQuincena,
  fuentes: { valores: ValoresPorQuincena; ids: ReadonlySet<string> }[],
): ValoresPorQuincena {
  const conFuente = new Set(fuentes.flatMap((f) => [...f.ids]))
  const quincenas = new Set([...Object.keys(manual), ...fuentes.flatMap((f) => Object.keys(f.valores))])
  const salida: ValoresPorQuincena = {}
  for (const id of quincenas) {
    const propios = Object.entries(manual[id] ?? {}).filter(([indicador]) => !conFuente.has(indicador))
    const deFuentes = fuentes.flatMap((f) => Object.entries(f.valores[id] ?? {}).filter(([indicador]) => f.ids.has(indicador)))
    const valores = Object.fromEntries([...propios, ...deFuentes])
    if (Object.keys(valores).length > 0) salida[id] = valores
  }
  return salida
}
