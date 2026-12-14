/**
 * Una pasada de HighLevel: lee los tres pipelines, cuenta el embudo y reemplaza `quincenas_crm`
 * (lib/reales/sincronizacion.ts). Con lo mismo leído reemplaza `ventas_crm` y `discoveries_crm`, una a una.
 */

import { sql } from '@/lib/db'
import { contarEmbudo, discoveriesDelCrm, ventasDelCrm, type DiscoveryCrm, type VentaCrm } from '@/lib/crm/embudo'
import { leerEmbudo } from '@/lib/crm/ghl'
import type { Oportunidad } from '@/lib/crm/tipos'
import { sincronizarFuente } from '@/lib/reales/sincronizacion'

export async function sincronizar(
  opciones: { leer?: (pipelineId: string) => Promise<Oportunidad[]>; hoy?: string } = {},
): Promise<{ quincenas: number; duracionMs: number }> {
  const hoy = opciones.hoy ?? new Date().toISOString().slice(0, 10)
  let ventas: VentaCrm[] = []
  let discoveries: DiscoveryCrm[] = []
  // HighLevel no tiene «último dato»: una oportunidad nueva puede tardar días en llegar.
  const resultado = await sincronizarFuente('ghl', async () => {
    const embudo = await leerEmbudo(opciones.leer)
    ventas = ventasDelCrm(embudo, hoy)
    discoveries = discoveriesDelCrm(embudo, hoy)
    return { quincenas: contarEmbudo(embudo, hoy), ultimoDato: null }
  })
  // Después del embudo y aparte: si esto falla, el embudo ya quedó guardado y lo demás sigue como estaba.
  await sql().begin(async (tx) => {
    await tx`delete from ventas_crm`
    if (ventas.length > 0) await tx`insert into ventas_crm ${tx(ventas, 'id', 'firma', 'tipo', 'closer', 'importe')}`
    await tx`delete from discoveries_crm`
    if (discoveries.length > 0) await tx`insert into discoveries_crm ${tx(discoveries, 'id', 'discovery', 'propuesta', 'closer', 'sdr')}`
  })
  return resultado
}
