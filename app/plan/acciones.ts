'use server'

/**
 * Guardar las entradas del plan y cambiar el libro enlazado. Las dos con la
 * misma puerta: la contraseña primero, y nada de lo que llega se da por bueno.
 */

import { revalidatePath } from 'next/cache'

import { guardarVersion } from '@/lib/plan/entradas-guardadas'
import { limpiarEntradas } from '@/lib/plan/entradas-validas'
import { limpiarEnlace } from '@/lib/plan/enlace-valido'
import { mesesDe, mismoMes } from '@/lib/plan/versiones'
import { leerPlan } from '@/lib/plan/excel'
import { descargarLibro } from '@/lib/plan/graph'
import { guardarEnlace } from '@/lib/reales/almacen'
import { claveDeCapturaCorrecta } from '@/lib/reales/clave'

export type ResultadoGuardarPlan =
  | { ok: true }
  | { ok: false; motivo: 'clave' | 'datos' | 'servidor'; mensaje: string }

/** Guarda una versión del plan que rige desde `desde`: los meses anteriores se quedan como estaban. */
export async function guardarPlan(entrada: {
  entradas: unknown
  desde: unknown
  clave: string
}): Promise<ResultadoGuardarPlan> {
  if (!(await claveDeCapturaCorrecta(entrada?.clave))) {
    return { ok: false, motivo: 'clave', mensaje: 'Contraseña incorrecta.' }
  }

  const limpias = limpiarEntradas(entrada.entradas)
  if (!limpias.ok) return { ok: false, motivo: 'datos', mensaje: limpias.mensaje }

  const pedido = entrada.desde as { anio?: unknown; mes?: unknown } | null
  const desde = mesesDe(limpias.entradas).find((m) => mismoMes(m, { anio: Number(pedido?.anio), mes: Number(pedido?.mes) }))
  if (!desde) return { ok: false, motivo: 'datos', mensaje: 'El mes desde el que rige el cambio no está en el plan.' }

  try {
    await guardarVersion(limpias.entradas, desde)
  } catch (error) {
    console.error('[plan] No se pudieron guardar las entradas', error)
    return {
      ok: false,
      motivo: 'servidor',
      mensaje: 'No se pudo guardar en la base de datos. Inténtalo de nuevo en un momento.',
    }
  }

  revalidatePath('/plan')
  // El tablero pasa a comparar contra este plan.
  revalidatePath('/')
  return { ok: true }
}

export type ResultadoCambioPlan =
  | {
      ok: true
      libro: string
      meses: number
      desde: string
      hasta: string
      /** Filas del catálogo que el libro nuevo no trae. */
      incidencias: string[]
    }
  | { ok: false; motivo: 'clave' | 'enlace' | 'libro' | 'servidor'; mensaje: string }

/**
 * Cambiar el libro del plan que lee el tablero.
 *
 * Con la misma puerta que guardar cifras (la contraseña de captura). Antes de
 * aceptar el enlace se baja el libro y se lee entero: si no se puede —no hay
 * acceso, no tiene la hoja «Plan de Ventas», no trae meses— se dice por qué y
 * se sigue usando el plan de antes. Volver a guardar el mismo enlace relee el
 * Excel en el acto.
 */
export async function cambiarPlan(entrada: { url: string; clave: string }): Promise<ResultadoCambioPlan> {
  if (!(await claveDeCapturaCorrecta(entrada?.clave))) {
    return { ok: false, motivo: 'clave', mensaje: 'Contraseña incorrecta.' }
  }

  const enlace = limpiarEnlace(String(entrada.url ?? ''))
  if (!enlace.ok) return { ok: false, motivo: 'enlace', mensaje: enlace.mensaje }

  let contenido: ArrayBuffer
  let libro: string
  try {
    ;({ contenido, nombre: libro } = await descargarLibro(enlace.url))
  } catch (error) {
    console.error('[plan] No se pudo bajar el libro nuevo', error)
    return {
      ok: false,
      motivo: 'enlace',
      mensaje: error instanceof Error ? error.message : 'No se pudo abrir el libro de ese enlace.',
    }
  }

  let resumen: Extract<ResultadoCambioPlan, { ok: true }>
  try {
    const leido = leerPlan(contenido)
    const meses = leido.periodos.filter((p) => p.tipo === 'mes')
    resumen = {
      ok: true,
      libro,
      meses: meses.length,
      desde: meses[0]?.etiqueta ?? '',
      hasta: meses.at(-1)?.etiqueta ?? '',
      incidencias: leido.incidencias,
    }
  } catch (error) {
    return {
      ok: false,
      motivo: 'libro',
      mensaje: `El libro se abrió pero no se puede usar como plan: ${error instanceof Error ? error.message : String(error)}`,
    }
  }

  try {
    await guardarEnlace(enlace.url)
  } catch (error) {
    console.error('[plan] No se pudo guardar el enlace', error)
    return { ok: false, motivo: 'servidor', mensaje: 'No se pudo guardar el enlace en la base de datos. Inténtalo de nuevo.' }
  }

  revalidatePath('/plan')
  revalidatePath('/')
  return resumen
}
