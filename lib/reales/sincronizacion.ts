/**
 * Lo común a sincronizar una fuente: contar y reemplazar su tabla de golpe.
 * Si algo falla no se toca lo que había y el error queda en `sync_estado`
 * para que el tablero lo enseñe.
 */

import { sql } from '@/lib/db'
import { FUENTES, type Fuente } from '@/lib/reales/fuentes'
import type { ValoresPorQuincena } from '@/lib/reales/mes'

export async function sincronizarFuente(
  fuente: Fuente,
  contar: () => Promise<{ quincenas: ValoresPorQuincena; ultimoDato: string | null }>,
): Promise<{ quincenas: number; duracionMs: number }> {
  const { tabla } = FUENTES.find((f) => f.clave === fuente)!
  const inicio = Date.now()
  const db = sql()

  try {
    const { quincenas, ultimoDato } = await contar()
    const filas = Object.entries(quincenas).map(([id, valores]) => ({ id, valores: db.json(valores) }))
    const duracionMs = Date.now() - inicio

    await db.begin(async (tx) => {
      await tx`delete from ${tx(tabla)}`
      if (filas.length > 0) await tx`insert into ${tx(tabla)} ${tx(filas, 'id', 'valores')}`
      await tx`update sync_estado set ultima_ok = now(), ultimo_intento = now(), error = null,
        duracion_ms = ${duracionMs}, ultimo_dato = ${ultimoDato} where fuente = ${fuente}`
    })
    return { quincenas: filas.length, duracionMs }
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error)
    await db`update sync_estado set ultimo_intento = now(), error = ${mensaje} where fuente = ${fuente}`
    throw error
  }
}
