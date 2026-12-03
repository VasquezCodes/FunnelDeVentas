/**
 * Compara el plan calculado (lib/plan/calculo.ts) con el de un libro del plan
 * de negocio, usando las entradas de ese mismo libro. Dos comparaciones:
 *
 *  1. La hoja «Plan de Ventas», celda a celda.
 *  2. Lo que ve el tablero: indicadores, metas de cada mes y tasas.
 *
 *   npx tsx --env-file=.env.local scripts/validar-plan.mts [libro.xlsm | enlace de SharePoint] [fixture.json]
 *
 * Sin libro, baja el de SHAREPOINT_PLAN_URL. Con un segundo argumento, guarda
 * ahí las entradas y las cifras de la hoja: es el fixture de calculo.test.ts.
 * Sale con código 1 si algo no coincide.
 */
import { readFileSync, writeFileSync } from 'node:fs'

import { calcularPlan } from '../lib/plan/calculo'
import { entradasDelLibro } from '../lib/plan/entradas-del-libro'
import { leerLibro, planDelLibro, type PlanLeido } from '../lib/plan/excel'
import { descargarLibro } from '../lib/plan/graph'
import { planPropio } from '../lib/plan/propio'

/** El ruido del último bit en importes de cientos de miles. */
const TOLERANCIA = 1e-6
const igual = (a: number, b: number) => Math.abs(a - b) <= TOLERANCIA

const [origen = process.env.SHAREPOINT_PLAN_URL!, fixture] = process.argv.slice(2)
const descargado = origen.startsWith('https://') ? await descargarLibro(origen) : null
const contenido: ArrayBuffer = descargado?.contenido ?? new Uint8Array(readFileSync(origen)).buffer
console.log(`Libro: ${descargado?.nombre ?? origen}`)

const entradas = entradasDelLibro(contenido)
const libro = leerLibro(contenido)
let distintas = 0
const aviso = (texto: string) => {
  distintas++
  console.log(`  ${texto}`)
}

// ── 1. La hoja, celda a celda ─────────────────────────────────────────────
const plan = calcularPlan(entradas)
const mesId = ({ anio, mes }: { anio: number; mes: number }) => `${anio}-${String(mes).padStart(2, '0')}`
const columna = plan.meses.map((m) => libro.hoja.meses.findIndex((l) => mesId(l) === mesId(m)))

const esperado: Record<string, number[]> = {}
let celdas = 0
for (const { clave, etiqueta, valores } of plan.filas) {
  const id = clave ?? etiqueta
  // Por clave si la tiene; las filas sin clave tienen una etiqueta única.
  const fila = libro.hoja.filas.find((f) => (clave ? f.clave : f.etiqueta) === id)
  if (!fila) {
    aviso(`la hoja no tiene la fila ${id}`)
    continue
  }
  esperado[id] = valores.map((valor, k) => {
    const delLibro = fila.valores[columna[k]] ?? 0
    celdas++
    if (!igual(valor, delLibro)) aviso(`${id} ${mesId(plan.meses[k])}: calculado ${valor}, en el libro ${delLibro}`)
    return delLibro
  })
}
console.log(`Hoja: ${plan.meses.length} meses desde ${mesId(plan.meses[0])}, ${plan.filas.length} filas, ${celdas} celdas, ${distintas} diferencias`)

// ── 2. Lo que ve el tablero ───────────────────────────────────────────────
const antes = distintas
const delLibro = planDelLibro(libro)
const propio = planPropio([{ desde: entradas.mesInicial, entradas }], libro.hoja)
const metasDe = (p: PlanLeido) => new Map(p.metas.map((m) => [`${m.indicadorId} ${m.periodoId}`, m.valor]))
const tasasDe = (p: PlanLeido) => new Map(p.tasas.map((t) => [t.id, t.plan ?? Number.NaN]))

for (const [nombre, a, b] of [
  ['meta', metasDe(delLibro), metasDe(propio)],
  ['tasa', tasasDe(delLibro), tasasDe(propio)],
] as const) {
  for (const clave of new Set([...a.keys(), ...b.keys()])) {
    const [x, y] = [a.get(clave), b.get(clave)]
    if (x === undefined) aviso(`${nombre} ${clave}: solo en el plan calculado (${y})`)
    else if (y === undefined) aviso(`${nombre} ${clave}: solo en el libro (${x})`)
    else if (!igual(x, y)) aviso(`${nombre} ${clave}: calculado ${y}, en el libro ${x}`)
  }
}
console.log(
  `Tablero: ${delLibro.indicadores.length} indicadores en el libro y ${propio.indicadores.length} en el calculado, ` +
    `${delLibro.metas.length} metas, ${delLibro.tasas.length} tasas, ${distintas - antes} diferencias`,
)

if (fixture) writeFileSync(fixture, JSON.stringify({ entradas, esperado }, null, 1) + '\n')
process.exit(distintas > 0 ? 1 : 0)
