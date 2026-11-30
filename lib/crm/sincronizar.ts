/**
 * Una pasada de sincronización: lee HighLevel, cuenta y reemplaza
 * `quincenas_crm` de un golpe. Si algo falla no se toca lo que había y el
 * error queda en `sync_estado` para que el tablero lo enseñe.
 */

import { sql } from '@/lib/db'
import { contarEmbudo } from '@/lib/crm/embudo'
import { leerEmbudo } from '@/lib/crm/ghl'
import type { Oportunidad } from '@/lib/crm/tipos'

export async function sincronizar(
  opciones: { leer?: (pipelineId: string) => Promise<Oportunidad[]>; hoy?: string } = {},
): Promise<{ quincenas: number; duracionMs: number }> {
  const hoy = opciones.hoy ?? new Date().toISOString().slice(0, 10)
  const inicio = Date.now()
  const db = sql()

  try {
    const quincenas = contarEmbudo(await leerEmbudo(opciones.leer), hoy)
    const filas = Object.entries(quincenas).map(([id, valores]) => ({ id, valores: db.json(valores) }))
    const duracionMs = Date.now() - inicio

    await db.begin(async (tx) => {
      await tx`delete from quincenas_crm`
      if (filas.length > 0) await tx`insert into quincenas_crm ${tx(filas, 'id', 'valores')}`
      await tx`update sync_estado set ultima_ok = now(), ultimo_intento = now(), error = null, duracion_ms = ${duracionMs}`
    })
    return { quincenas: filas.length, duracionMs }
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error)
    await db`update sync_estado set ultimo_intento = now(), error = ${mensaje}`
    throw error
  }
}
