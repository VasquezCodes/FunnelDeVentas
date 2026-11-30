/**
 * Los reales, en Postgres.
 *
 * Una fila por quincena en la tabla `quincenas`, con id el del periodo
 * ('2026-09-Q1') y la columna `valores`: id de indicador → número. Vacío no
 * es cero: una casilla vacía no se guarda.
 *
 * Solo el servidor habla con la base: el navegador nunca la ve.
 *
 * Sin caché entre peticiones, a propósito: lo guardado tiene que verse al
 * recargar. `cache` de React solo evita repetir la lectura dentro de una
 * misma petición, donde la piden la fuente de datos y la página.
 */

import 'server-only'

import { cache } from 'react'

import type { EstadoSync } from '@/lib/reales/aviso'
import { sql } from '@/lib/db'
import type { ValoresPorQuincena } from '@/lib/reales/mes'
import { FUENTES, type Fuente } from '@/lib/reales/fuentes'
import { mezclar } from '@/lib/reales/mezcla'

/** Solo números finitos: lo que no lo sea se ignora, no se inventa. */
function valoresDe(dato: unknown): Record<string, number> {
  if (typeof dato !== 'object' || dato === null) return {}
  const valores: Record<string, number> = {}
  for (const [indicadorId, valor] of Object.entries(dato)) {
    if (typeof valor === 'number' && Number.isFinite(valor)) valores[indicadorId] = valor
  }
  return valores
}

function porQuincena(filas: { id: string; valores: unknown }[]): ValoresPorQuincena {
  const quincenas: ValoresPorQuincena = {}
  for (const fila of filas) quincenas[fila.id] = valoresDe(fila.valores)
  return quincenas
}

/** Lo tecleado más lo que llega de cada fuente (lib/reales/mezcla.ts). */
export const leerQuincenas = cache(async (): Promise<ValoresPorQuincena> => {
  const db = sql()
  const leer = (tabla: string) => db<{ id: string; valores: unknown }[]>`select id, valores from ${db(tabla)}`
  const [manual, ...deFuentes] = await Promise.all([leer('quincenas'), ...FUENTES.map((f) => leer(f.tabla))])
  return mezclar(
    porQuincena(manual),
    FUENTES.map((f, i) => ({ valores: porQuincena(deFuentes[i]), ids: f.ids })),
  )
})

export interface EstadoQuincenas {
  quincenas: ValoresPorQuincena
  /** Por qué no se pudieron leer, o null si se leyeron. */
  error: string | null
}

/**
 * La lectura que usa el tablero: nunca lanza. Si la base falla, el plan se
 * sigue enseñando sin reales y el motivo sube hasta un aviso en pantalla.
 * Nunca se cae a datos de ejemplo: un tablero que miente en silencio es peor
 * que uno que avisa.
 */
export const estadoDeQuincenas = cache(async (): Promise<EstadoQuincenas> => {
  try {
    return { quincenas: await leerQuincenas(), error: null }
  } catch (error) {
    console.error('[reales] No se pudieron leer las quincenas de Postgres:', error)
    return { quincenas: {}, error: error instanceof Error ? error.message : String(error) }
  }
})

// ── Configuración: el enlace del plan ────────────────────────────────────

/** El enlace del plan que se eligió desde la captura, o null si nunca se cambió. */
export async function leerEnlaceGuardado(): Promise<{ url: string; version: string } | null> {
  const [fila] = await sql()<{ valor: { urlPlan?: unknown; versionPlan?: unknown } }[]>`
    select valor from configuracion where clave = 'plan'`
  const url = fila?.valor.urlPlan
  if (typeof url !== 'string' || url === '') return null
  const version = fila.valor.versionPlan
  return { url, version: typeof version === 'string' ? version : '0' }
}

/**
 * Guarda el enlace del plan. La versión cambia en cada guardado, aunque el
 * enlace sea el mismo: así volver a guardarlo relee el Excel sin esperar a
 * que caduque la caché.
 */
export async function guardarEnlace(url: string): Promise<void> {
  const valor = { urlPlan: url, versionPlan: String(Date.now()) }
  await sql()`
    insert into configuracion (clave, valor) values ('plan', ${sql().json(valor)})
    on conflict (clave) do update set valor = excluded.valor, actualizado_en = now()`
}

/**
 * Reemplaza enteras las quincenas indicadas, de un golpe: o se guardan todas
 * o ninguna. Reemplazar (y no fusionar) es lo que hace que una cifra borrada
 * en la captura desaparezca también aquí.
 */
export async function guardarQuincenas(documentos: ValoresPorQuincena): Promise<void> {
  const db = sql()
  const filas = Object.entries(documentos).map(([id, valores]) => ({ id, valores: db.json(valores) }))
  if (filas.length === 0) return
  // Una sola sentencia: Postgres la aplica entera o no aplica nada.
  await db`
    insert into quincenas ${db(filas, 'id', 'valores')}
    on conflict (id) do update set valores = excluded.valores, actualizado_en = now()`
}

/** Cómo fue la última sincronización con HighLevel. Nunca lanza: si no se puede leer, cuenta como error. */
export async function leerEstadoSync(fuente: Fuente): Promise<EstadoSync> {
  try {
    const [fila] = await sql()<{ ultima_ok: Date | null; error: string | null; ultimo_dato: string | null }[]>`
      select ultima_ok, error, ultimo_dato::text from sync_estado where fuente = ${fuente}`
    return { ultimaOk: fila?.ultima_ok ?? null, error: fila?.error ?? null, ultimoDato: fila?.ultimo_dato ?? null }
  } catch (error) {
    return { ultimaOk: null, error: error instanceof Error ? error.message : String(error), ultimoDato: null }
  }
}
