'use server'

/**
 * Guardar las entradas del plan. Con la misma puerta que la captura: la
 * contraseña primero, y nada de lo que llega se da por bueno.
 */

import { revalidatePath } from 'next/cache'

import { guardarEntradas } from '@/lib/plan/entradas-guardadas'
import { limpiarEntradas } from '@/lib/plan/entradas-validas'
import { claveDeCapturaCorrecta } from '@/lib/reales/clave'

export type ResultadoGuardarPlan =
  | { ok: true }
  | { ok: false; motivo: 'clave' | 'datos' | 'servidor'; mensaje: string }

export async function guardarPlan(entrada: { entradas: unknown; clave: string }): Promise<ResultadoGuardarPlan> {
  if (!(await claveDeCapturaCorrecta(entrada?.clave))) {
    return { ok: false, motivo: 'clave', mensaje: 'Contraseña incorrecta.' }
  }

  const limpias = limpiarEntradas(entrada.entradas)
  if (!limpias.ok) return { ok: false, motivo: 'datos', mensaje: limpias.mensaje }

  try {
    await guardarEntradas(limpias.entradas)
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
