/**
 * Del CRM a los reales del tablero: cuenta cada etapa del embudo en la
 * quincena (UTC) en que ocurre. Reglas: spec de HighLevel y
 * REGLAS-DISCOVERIES.md. Función pura: recibe las oportunidades ya leídas.
 */

import { canalDe } from '@/lib/crm/canal'
import { esDownsell, tipoVenta } from '@/lib/crm/tipo'
import { CAMPO, type CampoPersonalizado, type CanalCrm, type Embudo, type Oportunidad } from '@/lib/crm/tipos'
import type { ValoresPorQuincena } from '@/lib/reales/mes'
import { quincenaDe, rellenar } from '@/lib/reales/quincenas'
import { CANALES } from '@/lib/tipos'
const ETAPA_DISCOVERY = 'd5395feb-c5e2-4dbc-a64c-d007c0ab1fbd'
const ETAPA_NO_SHOW = 'b0704ad7-957b-4e87-ac7f-cc096b3aa40e'
const ETAPA_LEAD_MAGNET = '30ab3cd8-a569-444f-8c28-afecba718556'
/** Etapas de «1.1 Prospección en frío» que cuentan como reacción: Llamada agendada y Seguimiento corto plazo. */
const ETAPAS_REACCION_11 = new Set(['17f48f28-455d-4879-9913-623984287c57', 'bba87265-b9ae-4571-922d-4f9de9145149'])

/** Las etapas que se reparten por canal. `ventas-arco` va aparte: el plan no lo reparte. */
const ETAPAS = ['eleads', 'llamadas', 'discoveries', 'propuestas', 'ventas'] as const
type Etapa = (typeof ETAPAS)[number] | 'ventas-arco'

/** Todos los ids que produce la sincronización. */
export const IDS_DEL_EMBUDO: readonly string[] = [
  ...ETAPAS.flatMap((e) => [e, ...CANALES.map((c) => `${e}.${c}`)]),
  'ventas-arco',
]

/**
 * Los ids que cuadran con las cifras de control a ±2 (scripts/validar-crm.mts): los manda el CRM, así que ni se
 * teclean ni se recalculan (su total incluye lo no atribuido a un canal). Hoy son todos los del embudo.
 */
export const INDICADORES_CRM: ReadonlySet<string> = new Set(IDS_DEL_EMBUDO)

/** Un campo de persona («Closer asignado», «SDR Asignado»): texto libre, como lo escribió el equipo. */
const personaDe = (o: Oportunidad, campo: string) => o.customFields?.find((c) => c.id === campo)?.fieldValueString?.trim() || null

const fechaDe = (campos: CampoPersonalizado[] | undefined, id: string) => campos?.find((c) => c.id === id)?.fieldValueDate

function esDiscovery(o: Oportunidad): boolean {
  if (fechaDe(o.customFields, CAMPO.discovery)) return true
  if (o.pipelineStageId === ETAPA_DISCOVERY) return true
  return o.pipelineStageId === ETAPA_NO_SHOW && (o.contact?.tags ?? []).some((t) => t.toLowerCase().includes('discovery'))
}

/** Los eventos (etapa, fecha en ms) de una oportunidad de «2. Proceso de venta». */
function eventosDeVenta(o: Oportunidad): [Etapa, number][] {
  const eventos: [Etapa, number][] = []
  const creada = Date.parse(o.createdAt)
  // Como el artefacto: toda oportunidad de «2. Proceso de venta» es una llamada, el día que se creó,
  // salvo las que están en «Lead magnet», que solo descargaron algo.
  if (o.pipelineStageId !== ETAPA_LEAD_MAGNET) eventos.push(['llamadas', creada])
  if (esDiscovery(o)) {
    const ultimoCambio = o.lastStageChangeAt ? Date.parse(o.lastStageChangeAt) : undefined
    eventos.push(['discoveries', fechaDe(o.customFields, CAMPO.discovery) ?? ultimoCambio ?? creada])
  }
  const propuesta = fechaDe(o.customFields, CAMPO.propuesta)
  if (propuesta && esDiscovery(o)) eventos.push(['propuestas', propuesta])
  const firma = fechaDe(o.customFields, CAMPO.firma)
  if (firma) {
    const tipo = tipoVenta(o)
    if (tipo === 'FLECHA') eventos.push(['ventas', firma])
    if (tipo === 'ARCO') eventos.push(['ventas-arco', firma])
  }
  return eventos
}

/** La primera oportunidad de cada contacto en «1.2 Leads por campañas»: de ahí hereda el canal una de «2.». */
function primerasEn12(entrada: Embudo): (contactId: string) => Oportunidad | undefined {
  const primeraEn12 = new Map<string, Oportunidad>()
  for (const o of [...entrada.p12].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (!primeraEn12.has(o.contactId)) primeraEn12.set(o.contactId, o)
  }
  return (contactId) => primeraEn12.get(contactId)
}

/** Una venta del CRM con quien la cerró y su importe: el plan la lee como provisional hasta que Odoo la factura. */
export interface VentaCrm {
  id: string
  /** AAAA-MM-DD (UTC). */
  firma: string
  tipo: 'FLECHA' | 'ARCO'
  /** «Closer asignado»: texto libre, como lo escribió el equipo. */
  closer: string | null
  importe: number | null
}

/** Las ventas que cuenta el embudo (`ventas` y `ventas-arco`), una a una. */
export function ventasDelCrm(entrada: Embudo, hoy: string): VentaCrm[] {
  const buscarPrimera = primerasEn12(entrada)
  const limite = Date.parse(`${hoy}T23:59:59.999Z`)
  return entrada.p2.flatMap((o) => {
    const firma = fechaDe(o.customFields, CAMPO.firma)
    const tipo = tipoVenta(o)
    if (!firma || firma > limite || (tipo !== 'FLECHA' && tipo !== 'ARCO')) return []
    if (esDownsell(o) || canalDe(o, buscarPrimera) === 'excluir') return []
    return [{ id: o.id, firma: new Date(firma).toISOString().slice(0, 10), tipo, closer: personaDe(o, CAMPO.closer), importe: o.monetaryValue ?? null }]
  })
}

/** Una discovery del CRM con quien la lleva y, si la hubo, su propuesta. */
export interface DiscoveryCrm {
  id: string
  /** AAAA-MM-DD (UTC). */
  discovery: string
  propuesta: string | null
  /** «Closer asignado»: muchas discoveries no lo tienen hasta que avanzan. */
  closer: string | null
  /** «SDR Asignado»: quien la consiguió. Tampoco lo tienen todas. */
  sdr: string | null
}

/** Las discoveries que cuenta el embudo, una a una, con las mismas reglas (eventosDeVenta). */
export function discoveriesDelCrm(entrada: Embudo, hoy: string): DiscoveryCrm[] {
  const buscarPrimera = primerasEn12(entrada)
  const limite = Date.parse(`${hoy}T23:59:59.999Z`)
  const dia = (ms: number | undefined) => (ms === undefined || Number.isNaN(ms) || ms > limite ? null : new Date(ms).toISOString().slice(0, 10))
  return entrada.p2.flatMap((o) => {
    if (esDownsell(o) || canalDe(o, buscarPrimera) === 'excluir') return []
    const eventos = new Map(eventosDeVenta(o))
    const discovery = dia(eventos.get('discoveries'))
    if (!discovery) return []
    return [{ id: o.id, discovery, propuesta: dia(eventos.get('propuestas')), closer: personaDe(o, CAMPO.closer), sdr: personaDe(o, CAMPO.sdr) }]
  })
}

export function contarEmbudo(entrada: Embudo, hoy: string): ValoresPorQuincena {
  const buscarPrimera = primerasEn12(entrada)

  const limite = Date.parse(`${hoy}T23:59:59.999Z`)
  const conteo = new Map<string, Map<string, number>>()
  const sumar = (quincena: string, id: string) => {
    const fila = conteo.get(quincena) ?? new Map<string, number>()
    fila.set(id, (fila.get(id) ?? 0) + 1)
    conteo.set(quincena, fila)
  }

  const registrar = (o: Oportunidad, eventos: [Etapa, number][], canalFijo?: CanalCrm) => {
    // Un downsell es una llamada más, pero no cuenta como discovery, propuesta ni venta.
    if (esDownsell(o)) eventos = eventos.filter(([etapa]) => etapa === 'llamadas')
    // En «1.1 Prospección en frío» el pipeline ya dice el canal; como en el artefacto, manda sobre la fuente.
    const canal = canalFijo ?? canalDe(o, buscarPrimera)
    if (canal === 'excluir') return
    for (const [etapa, ms] of eventos) {
      if (Number.isNaN(ms) || ms > limite) continue
      const quincena = quincenaDe(ms)
      sumar(quincena, etapa)
      if (etapa !== 'ventas-arco' && canal !== 'sin-identificar') sumar(quincena, `${etapa}.${canal}`)
    }
  }

  for (const o of entrada.p12) registrar(o, [['eleads', Date.parse(o.createdAt)]])
  for (const o of entrada.p11) {
    if (ETAPAS_REACCION_11.has(o.pipelineStageId)) registrar(o, [['eleads', Date.parse(o.createdAt)]], 'prospeccion')
  }
  for (const o of entrada.p2) registrar(o, eventosDeVenta(o))

  return rellenar(conteo, IDS_DEL_EMBUDO, hoy)
}
