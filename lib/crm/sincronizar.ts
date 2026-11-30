/** Una pasada de HighLevel: lee los tres pipelines, cuenta el embudo y reemplaza `quincenas_crm` (lib/reales/sincronizacion.ts). */

import { contarEmbudo } from '@/lib/crm/embudo'
import { leerEmbudo } from '@/lib/crm/ghl'
import type { Oportunidad } from '@/lib/crm/tipos'
import { sincronizarFuente } from '@/lib/reales/sincronizacion'

export async function sincronizar(
  opciones: { leer?: (pipelineId: string) => Promise<Oportunidad[]>; hoy?: string } = {},
): Promise<{ quincenas: number; duracionMs: number }> {
  const hoy = opciones.hoy ?? new Date().toISOString().slice(0, 10)
  // HighLevel no tiene «último dato»: una oportunidad nueva puede tardar días en llegar.
  return sincronizarFuente('ghl', async () => ({ quincenas: contarEmbudo(await leerEmbudo(opciones.leer), hoy), ultimoDato: null }))
}
