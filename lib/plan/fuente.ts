/**
 * Fuente de datos respaldada por el Excel del plan de negocio.
 *
 * Implementa el mismo contrato `FuenteDatos` que la fuente de ejemplo, así
 * que el tablero no sabe —ni tiene por qué saber— de dónde salen las cifras.
 *
 * El plan viene del libro de SharePoint hasta que se guarda uno en /plan;
 * desde entonces se calcula aquí (`lib/plan/propio.ts`) y del libro solo
 * quedan los gastos de captación. Los reales salen de Postgres
 * (`lib/reales/almacen.ts`), quincena a quincena; el mes se calcula con la
 * regla de `lib/reales/mes.ts`.
 */

import 'server-only'

import { createHash } from 'node:crypto'
import { cache } from 'react'

import type { FuenteDatos, Indicador, Meta, Periodo, Real, TasaDelPlan } from '@/lib/tipos'
import { compararPeriodos } from '@/lib/periodos'
import { cachearLecturaDelPlan, descargarLibro } from '@/lib/plan/graph'
import { enlaceDelPlan } from '@/lib/plan/enlace'
import { leerLibro, planDelLibro, type PlanLeido } from '@/lib/plan/excel'
import { leerEntradasGuardadas } from '@/lib/plan/entradas-guardadas'
import { planPropio } from '@/lib/plan/propio'
import { conQuincenas } from '@/lib/plan/quincenas'
import { estadoDeQuincenas } from '@/lib/reales/almacen'
import { completarQuincenas } from '@/lib/reales/totales'
import { totalesCalculadosEn } from '@/lib/plan/sumas'
import { coberturaDelMes, fraccionTranscurrida, idsDeQuincenas, metasDelMes, realesDelPeriodo, seProrratea } from '@/lib/reales/mes'

/** Lo que se guarda en caché: el resultado de leer, nunca el binario. */
interface PlanEnCache extends PlanLeido {
  libro: string
  modificadoEn: string
  leidoEn: string
}

type EntradasGuardadas = Awaited<ReturnType<typeof leerEntradasGuardadas>>

const leerDelOrigen = async (url: string, guardadas: EntradasGuardadas): Promise<PlanEnCache> => {
  const { contenido, nombre, modificadoEn } = await descargarLibro(url)
  const libro = leerLibro(contenido)
  // Con un plan guardado en /plan, las cifras se calculan aquí y del libro
  // solo quedan los gastos de captación. Sin él, el plan es el del libro.
  const leido = guardadas ? planPropio(guardadas.entradas, libro.hoja) : planDelLibro(libro)

  // El Excel es mensual. Las quincenas se derivan partiendo la meta por la
  // mitad; el porqué y sus límites están en `lib/plan/quincenas.ts`.
  const { periodos, metas } = conQuincenas(leido.periodos, leido.metas, leido.indicadores)
  const plan = { ...leido, periodos, metas }

  if (plan.incidencias.length > 0) {
    // No se lanza: un indicador perdido no debe tumbar el tablero entero.
    // Pero tiene que quedar rastro, y la interfaz también lo enseña.
    console.warn(
      `[plan] ${plan.incidencias.length} filas del catálogo no se encontraron en el Excel:`,
      plan.incidencias.join(', '),
    )
  }

  return {
    ...plan,
    libro: guardadas ? `Plan propio (gastos de captación de ${nombre})` : nombre,
    modificadoEn: guardadas?.en ?? modificadoEn,
    // Sella cuándo se leyó. Al venir de dentro de la caché, esta marca dice
    // la edad real del dato y no el instante del render.
    leidoEn: new Date().toISOString(),
  }
}

/**
 * El plan, leído una sola vez por petición.
 *
 * `unstable_cache` guarda el plan entre peticiones, pero cada llamada lo
 * vuelve a deserializar entero, y la página lo pide unas doscientas veces
 * (metas y reales de cada periodo). `cache` de React lo reduce a una lectura
 * por petición: sin esto, pintar el tablero tras guardar tardaba segundos.
 */
//
// La clave de la caché lleva el enlace y su versión: al elegir otro libro
// desde la captura —o volver a guardar el mismo— se lee el Excel en ese
// momento, sin esperar la media hora. El prefijo cambia cuando cambia la
// forma de lo guardado, para no servir un plan con la forma de antes.
const obtenerPlan = cache(async (): Promise<PlanEnCache> => {
  const [{ url, version }, guardadas] = await Promise.all([enlaceDelPlan(), leerEntradasGuardadas()])
  // Guardar el plan en /plan cambia la huella: el tablero lo ve al recargar.
  const huella = createHash('sha256').update(`${url}|${version}|${guardadas?.en ?? ''}`).digest('hex').slice(0, 24)
  return cachearLecturaDelPlan(`plan-de-ventas-tasas-previas-y-multiplicadores:${huella}`, () =>
    leerDelOrigen(url, guardadas),
  )()
})

/**
 * Las quincenas guardadas, con sus totales ya calculados, una vez por
 * petición. En la base nunca hay totales (lib/reales/totales.ts): se
 * completan aquí para que los reales, la meta a la fecha y la cobertura
 * vean las mismas cifras.
 */
const quincenasCompletas = cache(async () => {
  // Los totales del libro en uso: con uno que reparte Discoveries por canal,
  // una cifra de Discoveries tecleada con el libro anterior ya no cuenta.
  const [plan, estado] = await Promise.all([obtenerPlan(), estadoDeQuincenas()])
  return completarQuincenas(estado.quincenas, totalesCalculadosEn(plan.indicadores.map((i) => i.id)))
})

/** Estado de la lectura, para que la interfaz pueda decir de dónde viene. */
export interface ProcedenciaDelPlan {
  libro: string
  modificadoEn: string
  leidoEn: string
  meses: number
  indicadores: number
  incidencias: string[]
}

export async function procedenciaDelPlan(): Promise<ProcedenciaDelPlan> {
  const plan = await obtenerPlan()
  return {
    libro: plan.libro,
    modificadoEn: plan.modificadoEn,
    leidoEn: plan.leidoEn,
    // Solo los meses: `periodos` incluye ahora las quincenas derivadas y
    // decir «99 meses» sería mentir sobre lo que trae el Excel.
    meses: plan.periodos.filter((p) => p.tipo === 'mes').length,
    indicadores: plan.indicadores.length,
    incidencias: plan.incidencias,
  }
}

export const fuenteExcel: FuenteDatos = {
  async indicadores(): Promise<Indicador[]> {
    return (await obtenerPlan()).indicadores
  },

  /**
   * Del más reciente al más antiguo: es lo que espera el contrato. Los meses
   * a medias llevan su cobertura, para que la interfaz los marque.
   */
  async periodos(): Promise<Periodo[]> {
    const [plan, quincenas] = await Promise.all([obtenerPlan(), quincenasCompletas()])
    return plan.periodos
      .map((p) => {
        if (p.tipo !== 'mes') return p
        const cobertura = coberturaDelMes(p.id, quincenas)
        return cobertura ? { ...p, cobertura } : p
      })
      .sort((a, b) => compararPeriodos(b, a))
  },

  /** En un periodo en curso, la meta es la de lo que ya pasó, prorrateada a hoy. */
  async metas(periodoId: string, hoy: string): Promise<Meta[]> {
    const [plan, quincenas] = await Promise.all([obtenerPlan(), quincenasCompletas()])
    const delPeriodo = (id: string) => plan.metas.filter((m) => m.periodoId === id)
    const metas = delPeriodo(periodoId)
    const periodo = plan.periodos.find((p) => p.id === periodoId)
    if (periodo?.tipo === 'quincena') {
      const f = fraccionTranscurrida(periodoId, hoy)
      return f > 0 && f < 1 ? metas.map((m) => (seProrratea(m.indicadorId) ? { ...m, valor: m.valor * f } : m)) : metas
    }
    if (periodo?.tipo !== 'mes') return metas
    const [idQ1, idQ2] = idsDeQuincenas(periodoId)
    return metasDelMes(periodoId, metas, delPeriodo(idQ1), delPeriodo(idQ2), quincenas, hoy)
  },

  async reales(periodoId: string): Promise<Real[]> {
    const [plan, quincenas] = await Promise.all([obtenerPlan(), quincenasCompletas()])
    const periodo = plan.periodos.find((p) => p.id === periodoId)
    return periodo ? realesDelPeriodo(periodo, quincenas) : []
  },

  async tasas(): Promise<TasaDelPlan[]> {
    return (await obtenerPlan()).tasas
  },
}
