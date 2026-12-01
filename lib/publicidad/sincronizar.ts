/**
 * Una pasada de la publicidad: lee Meta, la hoja de Google Ads, los tipos
 * del BCE y lo que las plataformas facturaron en Odoo, cuenta y reemplaza `quincenas_publicidad` (lib/reales/sincronizacion.ts).
 * Si cualquiera de las cuatro falla no se toca nada: una suma a medias parecería
 * buena y no lo sería.
 */

import { leerFacturasAds } from '@/lib/odoo/leer'
import { leerTipos } from '@/lib/publicidad/cambio'
import { contarPublicidad } from '@/lib/publicidad/contar'
import { leerHoja } from '@/lib/publicidad/hoja'
import { leerMeta } from '@/lib/publicidad/meta'
import type { LecturaPublicidad } from '@/lib/publicidad/tipos'
import { sincronizarFuente } from '@/lib/reales/sincronizacion'

const DESDE = '2026-01-01'
// El 1 de enero no hay tipo del BCE: se piden desde antes para tener el día hábil anterior.
const TIPOS_DESDE = '2025-12-24'

async function leerTodo(desde: string, hasta: string): Promise<LecturaPublicidad> {
  const [meta, google, tipos, facturas] = await Promise.all([
    leerMeta(desde, hasta),
    leerHoja(),
    leerTipos(TIPOS_DESDE, hasta),
    leerFacturasAds(desde),
  ])
  return { meta, google, tipos, facturas }
}

export async function sincronizarPublicidad(
  opciones: { leer?: (desde: string, hasta: string) => Promise<LecturaPublicidad>; hoy?: string } = {},
): Promise<{ quincenas: number; duracionMs: number }> {
  const leer = opciones.leer ?? leerTodo
  const hoy = opciones.hoy ?? new Date().toISOString().slice(0, 10)
  return sincronizarFuente('publicidad', async () => contarPublicidad(await leer(DESDE, hoy), hoy))
}
