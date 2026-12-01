/**
 * De las facturas de Odoo a los reales de dinero: ingresos por partida y
 * gasto de captación por canal, por quincena de la fecha contable. Función
 * pura, como contarEmbudo. Las reglas se dedujeron de `bi.facturas_completas`
 * (docs/superpowers/specs/2026-12-01-odoo-design.md).
 */

import type { ValoresPorQuincena } from '@/lib/reales/mes'
import { quincenaDe, rellenar } from '@/lib/reales/quincenas'

/** Una suma de `bi.facturas_completas` por día, cuenta, tipo, departamento y producto (sin su código). */
export interface LineaOdoo {
  fecha: string
  cuenta: string
  tipo: string | null
  departamento: string | null
  producto: string | null
  /** En euros; los gastos vienen en negativo. */
  importe: number
}

const CANAL_DE_DEPARTAMENTO: Record<string, string> = {
  Publicidad: 'captacion.publicidad',
  Prospección: 'captacion.prospeccion',
  Referidos: 'captacion.referidos',
  Afiliados: 'captacion.afiliados',
  Contenido: 'captacion.contenido',
  Newsletter: 'captacion.newsletter',
}

const IDS = [
  'ingreso-flecha-recurrente',
  'ingreso-flecha-setup',
  'ingreso-arco-recurrente',
  'ingreso-arco-setup',
  'ingreso-otros',
  ...Object.values(CANAL_DE_DEPARTAMENTO),
]

/** Los indicadores que manda Odoo. Los totales (ingreso y captación) se siguen sumando de estos. */
export const INDICADORES_ODOO: ReadonlySet<string> = new Set(IDS)

/** «Captación de Talento» es selección de personal, no captación de clientes. */
const TIPOS_DE_CAPTACION = new Set(['Gastos Indirectos Captación', 'Gastos Generales Captación'])

function ingresoDe(producto: string): string {
  if (producto.startsWith('Mensualidad: Fijo (FLECHA')) return 'ingreso-flecha-recurrente'
  if (producto.startsWith('Mensualidad: Fijo (ARCO')) return 'ingreso-arco-recurrente'
  if (producto.startsWith('Setup (Flecha')) return 'ingreso-flecha-setup'
  if (producto.startsWith('Setup Completo')) return 'ingreso-arco-setup'
  return 'ingreso-otros'
}

/** El indicador y el importe que suma la línea, o null si no es ingreso ni captación. */
function partidaDe(l: LineaOdoo): [string, number] | null {
  if (l.cuenta.startsWith('705')) return [ingresoDe(l.producto ?? ''), l.importe]
  const canal = l.departamento && CANAL_DE_DEPARTAMENTO[l.departamento]
  if (canal && l.tipo && TIPOS_DE_CAPTACION.has(l.tipo)) return [canal, -l.importe]
  return null
}

export function contarOdoo(lineas: LineaOdoo[], hoy: string): { quincenas: ValoresPorQuincena; ultimoDato: string | null } {
  const conteo = new Map<string, Map<string, number>>()
  let ultimoDato: string | null = null
  for (const l of lineas) {
    // Odoo ya tiene facturas con fecha de los próximos días: aún no son reales.
    if (l.fecha > hoy) continue
    const partida = partidaDe(l)
    if (!partida) continue
    const quincena = quincenaDe(Date.parse(`${l.fecha}T00:00:00Z`))
    const fila = conteo.get(quincena) ?? new Map<string, number>()
    fila.set(partida[0], (fila.get(partida[0]) ?? 0) + partida[1])
    conteo.set(quincena, fila)
    if (ultimoDato === null || l.fecha > ultimoDato) ultimoDato = l.fecha
  }
  return { quincenas: rellenar(conteo, IDS, hoy), ultimoDato }
}
