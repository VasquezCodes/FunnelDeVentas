/**
 * Compara la publicidad (Meta + Google Ads, en euros) con las cifras de
 * control del artefacto (docs/superpowers/specs/cifras-control-publicidad-2026-11-25.json),
 * mes a mes de enero a octubre de 2026.
 *
 *   npx tsx --env-file=.env.local scripts/validar-publicidad.mts [archivo-cache.json]
 *
 * La caché (fuera del repo) evita releer las fuentes en cada ajuste. Sale con
 * código 1 si algo se sale de la tolerancia: ±1 USD en el gasto de Meta, ±1 %
 * en inversión, impresiones y clics.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

import { leerTipos } from '../lib/publicidad/cambio'
import { contarPublicidad } from '../lib/publicidad/contar'
import { leerHoja } from '../lib/publicidad/hoja'
import { leerMeta } from '../lib/publicidad/meta'
import type { DiaAds, LecturaPublicidad } from '../lib/publicidad/tipos'

const HASTA = '2026-10-31'

async function leer(cache?: string): Promise<LecturaPublicidad> {
  if (cache && existsSync(cache)) {
    const c = JSON.parse(readFileSync(cache, 'utf8'))
    return { meta: c.meta, google: c.google, tipos: new Map(c.tipos), facturas: [] }
  }
  const [meta, google, tipos] = await Promise.all([leerMeta('2026-01-01', HASTA), leerHoja(), leerTipos('2025-12-24', HASTA)])
  if (cache) writeFileSync(cache, JSON.stringify({ meta, google, tipos: [...tipos] }))
  // Sin facturas de Odoo: se valida el gasto de las plataformas contra el artefacto, no lo pagado.
  return { meta, google, tipos, facturas: [] }
}

const control = JSON.parse(readFileSync('docs/superpowers/specs/cifras-control-publicidad-2026-11-25.json', 'utf8'))
const lectura = await leer(process.argv[2])
const { quincenas } = contarPublicidad(lectura, HASTA)
const delMes = (mes: string, id: string) => (quincenas[`${mes}-Q1`]?.[id] ?? 0) + (quincenas[`${mes}-Q2`]?.[id] ?? 0)
const usdDe = (dias: DiaAds[], mes: string) => dias.filter((d) => d.fecha.startsWith(mes)).reduce((s, d) => s + d.usd, 0)

let fallos = 0
const fila = (nombre: string, obtenido: number, esperado: number, bien: boolean) => {
  if (!bien) fallos++
  const pct = esperado ? ((obtenido - esperado) / esperado) * 100 : 0
  return `${bien ? '✓' : '✗'} ${nombre} ${obtenido.toFixed(0).padStart(8)} / ${esperado.toFixed(0).padStart(8)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)} %)`
}
const pct1 = (a: number, b: number) => Math.abs(a - b) <= Math.abs(b) * 0.01

for (const m of control.meses) {
  const mes: string = m.mes
  console.log(
    [
      mes,
      fila('metaUsd', usdDe(lectura.meta, mes), m.metaUsd, Math.abs(usdDe(lectura.meta, mes) - m.metaUsd) <= 1),
      fila('inversión', delMes(mes, 'publicidad-inversion'), m.inv, pct1(delMes(mes, 'publicidad-inversion'), m.inv)),
      fila('impresiones', delMes(mes, 'publicidad-impresiones'), m.imp, pct1(delMes(mes, 'publicidad-impresiones'), m.imp)),
      fila('clics', delMes(mes, 'publicidad-clicks'), m.clics, pct1(delMes(mes, 'publicidad-clicks'), m.clics)),
    ].join('  '),
  )
}
console.log(fallos ? `\n${fallos} cifras fuera de tolerancia` : '\nTodo dentro de tolerancia')
process.exit(fallos ? 1 : 0)
