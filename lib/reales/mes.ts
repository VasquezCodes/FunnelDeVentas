/**
 * El mes, a partir de sus quincenas.
 *
 * Los reales se capturan por quincena; el mes no se guarda, se calcula aquí.
 * Es una función pura a propósito: la usan la fuente de datos (el tablero)
 * y la pantalla de captura, y si cada una hiciera su cuenta acabarían
 * diciendo cosas distintas.
 *
 * ── La regla ─────────────────────────────────────────────────────────────
 * Para cada indicador, el real del mes es la suma de las quincenas que
 * tienen dato, y se compara con la meta de ESAS quincenas: con las dos, el
 * plan del mes entero; con una sola, el de esa quincena. Así un mes a medias
 * se lee «a la fecha» y no sale «Fuera de plan» solo por estar a medias.
 * Se pidió así: «si ahora mismo quisiera ver septiembre, me mostraría el
 * mes como la primera quincena nomás».
 *
 * Vacío no es cero: una quincena sin dato no suma ni cuenta para el plan;
 * una quincena con 0 sí.
 */

import type { Meta, Periodo, Real } from '@/lib/tipos'
import { INDICADORES_DEL_PLAN } from '@/lib/plan/catalogo'

/** Id de quincena ('2026-09-Q1') → id de indicador → valor real. */
export type ValoresPorQuincena = Record<string, Record<string, number>>

/** En un mes a medias, qué quincena tiene datos. */
export type Cobertura = 'q1' | 'q2'

export interface ResumenMes {
  real: number | null
  meta: number | null
}

/** '2026-09' → ['2026-09-Q1', '2026-09-Q2']. */
export function idsDeQuincenas(mesId: string): [string, string] {
  return [`${mesId}-Q1`, `${mesId}-Q2`]
}

/** Al céntimo: sumar dos importes en coma flotante deja colas (0,1 + 0,2). */
function alCentimo(n: number): number {
  return Math.round(n * 100) / 100
}

/** La regla de un indicador en un mes. */
export function resumirMes(
  q1: number | null,
  q2: number | null,
  metaQ1: number | null,
  metaQ2: number | null,
  metaMes: number | null,
): ResumenMes {
  if (q1 !== null && q2 !== null) return { real: alCentimo(q1 + q2), meta: metaMes }
  if (q1 !== null) return { real: q1, meta: metaQ1 }
  if (q2 !== null) return { real: q2, meta: metaQ2 }
  return { real: null, meta: metaMes }
}

function valorDe(valores: Record<string, number> | undefined, indicadorId: string): number | null {
  const valor = valores?.[indicadorId]
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : null
}

function tieneDatos(valores: Record<string, number> | undefined): boolean {
  return valores !== undefined && Object.keys(valores).length > 0
}

/**
 * Un mes está en curso cuando solo una de sus quincenas tiene algún dato.
 * Los gráficos lo usan para saber qué mes proyectar.
 */
export function coberturaDelMes(mesId: string, quincenas: ValoresPorQuincena): Cobertura | null {
  const [idQ1, idQ2] = idsDeQuincenas(mesId)
  const hayQ1 = tieneDatos(quincenas[idQ1])
  const hayQ2 = tieneDatos(quincenas[idQ2])
  if (hayQ1 && !hayQ2) return 'q1'
  if (hayQ2 && !hayQ1) return 'q2'
  return null
}

/** Los reales de un periodo: los de la quincena, o la suma del mes. */
export function realesDelPeriodo(periodo: Periodo, quincenas: ValoresPorQuincena): Real[] {
  if (periodo.tipo === 'quincena') {
    return Object.entries(quincenas[periodo.id] ?? {}).map(([indicadorId, valor]) => ({
      periodoId: periodo.id,
      indicadorId,
      valor,
      origen: 'manual' as const,
    }))
  }

  const [idQ1, idQ2] = idsDeQuincenas(periodo.id)
  const ids = new Set([
    ...Object.keys(quincenas[idQ1] ?? {}),
    ...Object.keys(quincenas[idQ2] ?? {}),
  ])
  const reales: Real[] = []
  for (const indicadorId of ids) {
    const { real } = resumirMes(
      valorDe(quincenas[idQ1], indicadorId),
      valorDe(quincenas[idQ2], indicadorId),
      null,
      null,
      null,
    )
    if (real !== null) {
      reales.push({ periodoId: periodo.id, indicadorId, valor: real, origen: 'manual' })
    }
  }
  return reales
}

/**
 * Las metas de un mes, ajustadas a lo que ya pasó: en un indicador con una
 * sola quincena capturada, la meta es la de esa quincena.
 */
/**
 * Los ingresos no se prorratean: las mensualidades se facturan a primeros, y
 * prorrateados saldrían muy por encima del plan el día 1 y por debajo el 15.
 * Se comparan siempre con la meta entera del periodo.
 */
const INGRESOS: ReadonlySet<string> = new Set(
  INDICADORES_DEL_PLAN.filter((i) => i.grupo === 'dinero' && i.unidad === 'moneda').map((i) => i.id),
)
export const seProrratea = (indicadorId: string) => !INGRESOS.has(indicadorId)

export function metasDelMes(
  mesId: string,
  metasMes: readonly Meta[],
  metasQ1: readonly Meta[],
  metasQ2: readonly Meta[],
  quincenas: ValoresPorQuincena,
  hoy?: string,
): Meta[] {
  const [idQ1, idQ2] = idsDeQuincenas(mesId)
  const metaQ1 = new Map(metasQ1.map((m) => [m.indicadorId, m.valor]))
  const metaQ2 = new Map(metasQ2.map((m) => [m.indicadorId, m.valor]))
  // Cada quincena pesa lo que ya ha pasado de ella. En un mes cerrado las dos pesan 1 y vale la regla de siempre.
  const f1 = hoy ? fraccionTranscurrida(idQ1, hoy) : 1
  const f2 = hoy ? fraccionTranscurrida(idQ2, hoy) : 1
  const enCurso = f1 < 1 || f2 < 1

  return metasMes.map((m) => {
    if (enCurso && !seProrratea(m.indicadorId)) return m
    const hayQ1 = valorDe(quincenas[idQ1], m.indicadorId) !== null
    const hayQ2 = valorDe(quincenas[idQ2], m.indicadorId) !== null
    let meta: number | null
    if (enCurso && (hayQ1 || hayQ2)) {
      meta = (hayQ1 ? (metaQ1.get(m.indicadorId) ?? 0) * f1 : 0) + (hayQ2 ? (metaQ2.get(m.indicadorId) ?? 0) * f2 : 0)
    } else {
      meta = resumirMes(
        hayQ1 ? 0 : null,
        hayQ2 ? 0 : null,
        metaQ1.get(m.indicadorId) ?? null,
        metaQ2.get(m.indicadorId) ?? null,
        m.valor,
      ).meta
    }
    return meta === null || meta === m.valor ? m : { ...m, valor: meta }
  })
}

/**
 * Qué parte de una quincena ('2026-11-Q2') ha pasado a fecha de `hoy`
 * ('YYYY-MM-DD', UTC), contando hoy entero: 0 si no ha empezado, 1 si ya
 * terminó. Con ella la meta de lo que está en curso se lee «a la fecha».
 */
export function fraccionTranscurrida(quincenaId: string, hoy: string): number {
  const [anio, mes] = quincenaId.split('-').map(Number)
  const finDeMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  const [desde, hasta] = quincenaId.endsWith('Q1') ? [1, 15] : [16, finDeMes]
  const mesHoy = hoy.slice(0, 7)
  const mesQuincena = quincenaId.slice(0, 7)
  if (mesHoy !== mesQuincena) return mesHoy > mesQuincena ? 1 : 0
  const dia = Number(hoy.slice(8, 10))
  if (dia < desde) return 0
  if (dia >= hasta) return 1
  return (dia - desde + 1) / (hasta - desde + 1)
}
