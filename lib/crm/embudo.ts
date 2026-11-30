/**
 * Del CRM a los reales del tablero: cuenta cada etapa del embudo en la
 * quincena (UTC) en que ocurre. Reglas: spec de HighLevel y
 * REGLAS-DISCOVERIES.md. Función pura: recibe las oportunidades ya leídas.
 */

import { canalDe } from '@/lib/crm/canal'
import { esDownsell, tipoVenta } from '@/lib/crm/tipo'
import { CAMPO, type CampoPersonalizado, type CanalCrm, type Embudo, type Oportunidad } from '@/lib/crm/tipos'
import type { ValoresPorQuincena } from '@/lib/reales/mes'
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

const fechaDe = (campos: CampoPersonalizado[] | undefined, id: string) => campos?.find((c) => c.id === id)?.fieldValueDate

/** '2026-11-16T…' → '2026-11-Q2'. */
function quincenaDe(ms: number): string {
  const iso = new Date(ms).toISOString()
  return `${iso.slice(0, 7)}-${Number(iso.slice(8, 10)) <= 15 ? 'Q1' : 'Q2'}`
}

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

export function contarEmbudo(entrada: Embudo, hoy: string): ValoresPorQuincena {
  const primeraEn12 = new Map<string, Oportunidad>()
  for (const o of [...entrada.p12].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (!primeraEn12.has(o.contactId)) primeraEn12.set(o.contactId, o)
  }
  const buscarPrimera = (contactId: string) => primeraEn12.get(contactId)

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

  return rellenar(conteo, hoy)
}

/** Todas las quincenas desde la primera con eventos hasta la de hoy, con 0 donde no hubo nada. */
function rellenar(conteo: Map<string, Map<string, number>>, hoy: string): ValoresPorQuincena {
  const salida: ValoresPorQuincena = {}
  const primera = [...conteo.keys()].sort()[0]
  if (!primera) return salida
  const ultima = quincenaDe(Date.parse(`${hoy}T00:00:00Z`))

  let [anio, mes] = primera.split('-').map(Number)
  let q = primera.endsWith('Q1') ? 1 : 2
  for (;;) {
    const id = `${anio}-${String(mes).padStart(2, '0')}-Q${q}`
    const fila = conteo.get(id)
    salida[id] = Object.fromEntries(IDS_DEL_EMBUDO.map((i) => [i, fila?.get(i) ?? 0]))
    if (id === ultima) return salida
    if (q === 1) q = 2
    else {
      q = 1
      mes += 1
      if (mes === 13) {
        mes = 1
        anio += 1
      }
    }
  }
}
