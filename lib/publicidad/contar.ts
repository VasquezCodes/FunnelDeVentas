/**
 * De lo leído a los reales de publicidad: Meta + Google en euros, por
 * quincena. Función pura, como contarEmbudo.
 */

import type { DiaAds, LecturaPublicidad } from '@/lib/publicidad/tipos'
import type { ValoresPorQuincena } from '@/lib/reales/mes'
import { quincenaDe, rellenar } from '@/lib/reales/quincenas'

const IDS = ['publicidad-inversion', 'publicidad-impresiones', 'publicidad-clicks'] as const
const DIA_MS = 86_400_000

/** El tipo de ese día o, si el BCE no publicó (fin de semana, festivo), el del último día hábil anterior. */
function tipoDe(tipos: Map<string, number>, primera: string, fecha: string): number {
  for (let ms = Date.parse(`${fecha}T00:00:00Z`); ; ms -= DIA_MS) {
    const dia = new Date(ms).toISOString().slice(0, 10)
    const tipo = tipos.get(dia)
    if (tipo !== undefined) return tipo
    if (dia < primera) throw new Error(`No hay tipo de cambio para el ${fecha} ni para ningún día anterior.`)
  }
}

const ultimaFecha = (dias: DiaAds[]) => dias.reduce<string | null>((max, d) => (max === null || d.fecha > max ? d.fecha : max), null)

export function contarPublicidad(
  lectura: LecturaPublicidad,
  hoy: string,
): { quincenas: ValoresPorQuincena; ultimoDato: string | null } {
  // Sin ningún tipo, una fecha imposible: así tipoDe lanza al primer día en vez de buscar sin fin.
  const primera = [...lectura.tipos.keys()].sort()[0] ?? '9999-12-31'
  const conteo = new Map<string, Map<string, number>>()
  for (const d of [...lectura.meta, ...lectura.google]) {
    if (d.fecha > hoy) continue
    const quincena = quincenaDe(Date.parse(`${d.fecha}T00:00:00Z`))
    const fila = conteo.get(quincena) ?? new Map<string, number>()
    const sumar = (id: (typeof IDS)[number], valor: number) => fila.set(id, (fila.get(id) ?? 0) + valor)
    sumar('publicidad-inversion', d.usd * tipoDe(lectura.tipos, primera, d.fecha))
    sumar('publicidad-impresiones', d.impresiones)
    sumar('publicidad-clicks', d.clics)
    conteo.set(quincena, fila)
  }

  const [meta, google] = [ultimaFecha(lectura.meta), ultimaFecha(lectura.google)]
  return {
    quincenas: rellenar(conteo, IDS, hoy),
    // La fuente más atrasada manda: es la que hace que la suma se quede corta. Vacías no llegan aquí (lo impiden leerMeta y leerHoja).
    ultimoDato: meta && google ? (meta < google ? meta : google) : null,
  }
}
