/** Una pasada de Odoo: lee las facturas, cuenta y reemplaza `quincenas_odoo` (lib/reales/sincronizacion.ts). */

import { contarOdoo, type LineaOdoo } from '@/lib/odoo/contar'
import { leerOdoo } from '@/lib/odoo/leer'
import { sincronizarFuente } from '@/lib/reales/sincronizacion'

const DESDE = '2026-01-01'

export async function sincronizarOdoo(
  opciones: { leer?: (desde: string) => Promise<LineaOdoo[]>; hoy?: string } = {},
): Promise<{ quincenas: number; duracionMs: number }> {
  const leer = opciones.leer ?? leerOdoo
  const hoy = opciones.hoy ?? new Date().toISOString().slice(0, 10)
  return sincronizarFuente('odoo', async () => contarOdoo(await leer(DESDE), hoy))
}
