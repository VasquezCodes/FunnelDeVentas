/**
 * Compara el conteo del CRM con las cifras de control del artefacto
 * (docs/superpowers/specs/cifras-control-2026-11-25.json), mes a mes de
 * enero a octubre de 2026, etapa por etapa y canal por canal.
 *
 *   npx tsx --env-file=.env.local scripts/validar-crm.mts [archivo-cache.json]
 *
 * Con un archivo de caché, la primera vez lo escribe y las siguientes lo
 * lee, para no releer HighLevel en cada ajuste. Ese archivo lleva datos de
 * contactos: va fuera del repo (p. ej. en .superpowers/, que está ignorado).
 * Sale con código 1 si alguna diferencia supera ±2.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

import { contarEmbudo } from '../lib/crm/embudo'
import { leerEmbudo } from '../lib/crm/ghl'
import type { Embudo } from '../lib/crm/tipos'

const TOLERANCIA = 2
const CANALES: Record<string, string> = {
  Publicidad: 'publicidad',
  Prospección: 'prospeccion',
  Referidos: 'referidos',
  Afiliados: 'afiliados',
  Contenido: 'contenido',
  'Newsletter/BBDD': 'newsletter',
  Interno: 'interno',
}

async function leer(cache?: string): Promise<Embudo> {
  if (cache && existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'))
  const embudo = await leerEmbudo()
  if (cache) writeFileSync(cache, JSON.stringify(embudo))
  return embudo
}

const control = JSON.parse(readFileSync('docs/superpowers/specs/cifras-control-2026-11-25.json', 'utf8'))
const meses: string[] = control.months.slice(0, 10) // ene–oct
const quincenas = contarEmbudo(await leer(process.argv[2]), '2026-11-25')
const delMes = (mes: string, id: string) => (quincenas[`${mes}-Q1`]?.[id] ?? 0) + (quincenas[`${mes}-Q2`]?.[id] ?? 0)

let fallos = 0
for (const etapa of ['engaged', 'llamadas', 'discoveries', 'propuestas', 'ventas']) {
  const id = etapa === 'engaged' ? 'eleads' : etapa
  const filas: [string, string][] = [['TOTAL', id], ...Object.entries(CANALES).map(([n, c]) => [n, `${id}.${c}`] as [string, string])]
  for (const [nombre, indicador] of filas) {
    const esperado: number[] = control.real[etapa][nombre].slice(0, 10)
    // El control cuenta las ventas FLECHA + ARCO; aquí van en `ventas` y `ventas-arco` (este, sin canal).
    const obtenido = meses.map((m) => delMes(m, indicador) + (indicador === 'ventas' ? delMes(m, 'ventas-arco') : 0))
    const diferencias = obtenido.map((v, i) => v - esperado[i])
    const mal = diferencias.some((d) => Math.abs(d) > TOLERANCIA)
    if (mal) fallos++
    console.log(`${mal ? '✗' : '✓'} ${etapa.padEnd(11)} ${nombre.padEnd(16)} ${diferencias.map((d) => String(d).padStart(4)).join('')}`)
  }
}
console.log(fallos ? `\n${fallos} filas fuera de ±${TOLERANCIA}` : '\nTodo dentro de ±2')
process.exit(fallos ? 1 : 0)
