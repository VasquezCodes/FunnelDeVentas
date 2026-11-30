/**
 * Las entradas del plan que se usan: las guardadas desde la pantalla del
 * plan o, mientras nadie haya guardado nada, las del libro enlazado.
 *
 * Viven en `configuracion`, como el enlace del plan: es un solo documento
 * que se reemplaza entero.
 */

import 'server-only'

import { sql } from '@/lib/db'
import type { EntradasDelPlan } from '@/lib/plan/calculo'
import { entradasDelLibro } from '@/lib/plan/entradas-del-libro'
import { limpiarEntradas } from '@/lib/plan/entradas-validas'
import { enlaceDelPlan } from '@/lib/plan/enlace'
import { cachearLecturaDelPlan, descargarLibro } from '@/lib/plan/graph'

const CLAVE = 'entradas-del-plan'

export interface EntradasVigentes {
  entradas: EntradasDelPlan
  procedencia: { tipo: 'guardadas'; en: string } | { tipo: 'libro'; libro: string }
}

export async function guardarEntradas(entradas: EntradasDelPlan): Promise<void> {
  const db = sql()
  await db`
    insert into configuracion (clave, valor) values (${CLAVE}, ${db.json(entradas as never)})
    on conflict (clave) do update set valor = excluded.valor, actualizado_en = now()`
}

/**
 * Las entradas guardadas, o null si nunca se guardó nada.
 *
 * Sin base de datos también da null, como el enlace del plan: el tablero
 * sigue con el plan del libro en vez de caerse. Lo que sí lanza es encontrar
 * algo guardado que ya no vale: calcular con eso, o ignorarlo en silencio,
 * enseñaría un plan que nadie eligió.
 */
export async function leerEntradasGuardadas(): Promise<{ entradas: EntradasDelPlan; en: string } | null> {
  let fila: { valor: unknown; actualizado_en: Date } | undefined
  try {
    ;[fila] = await sql()<{ valor: unknown; actualizado_en: Date }[]>`
      select valor, actualizado_en from configuracion where clave = ${CLAVE}`
  } catch (error) {
    console.error('[plan] No se pudieron leer las entradas guardadas; se sigue con el libro.', error)
    return null
  }
  if (!fila) return null
  const limpias = limpiarEntradas(fila.valor)
  if (!limpias.ok) throw new Error(`Las entradas guardadas del plan no se pueden leer. ${limpias.mensaje}`)
  return { entradas: limpias.entradas, en: fila.actualizado_en.toISOString() }
}

export async function entradasVigentes(): Promise<EntradasVigentes> {
  const guardadas = await leerEntradasGuardadas()
  if (guardadas) return { entradas: guardadas.entradas, procedencia: { tipo: 'guardadas', en: guardadas.en } }

  const { url, version } = await enlaceDelPlan()
  const delLibro = cachearLecturaDelPlan(`entradas-del-plan:${url}|${version}`, async () => {
    const { contenido, nombre } = await descargarLibro(url)
    return { entradas: entradasDelLibro(contenido), libro: nombre }
  })
  const { entradas, libro } = await delLibro()
  return { entradas, procedencia: { tipo: 'libro', libro } }
}
