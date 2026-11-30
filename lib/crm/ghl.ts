/**
 * Lectura de oportunidades de HighLevel (API v2), solo lectura.
 *
 * El límite de la API es de 100 peticiones cada 10 s por subcuenta. Las
 * páginas se piden una tras otra, con una pausa mínima entre ellas, y los
 * 429 y 5xx se reintentan con espera creciente. Si se agotan los
 * reintentos, se lanza: una lectura a medias daría cifras falsas.
 */

import { CAMPO, PIPELINE_11, PIPELINE_12, PIPELINE_2, type Embudo, type Oportunidad } from '@/lib/crm/tipos'

const BASE = 'https://services.leadconnectorhq.com'
const POR_PAGINA = 100
const PAUSA_MS = 125
const INTENTOS = 5

interface Opciones {
  fetch?: typeof fetch
  esperar?: (ms: number) => Promise<void>
}

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

function exigir(nombre: string): string {
  const valor = process.env[nombre]
  if (!valor) throw new Error(`Falta ${nombre}: sin ella no se puede leer HighLevel.`)
  return valor
}

export async function leerPipeline(pipelineId: string, opciones: Opciones = {}): Promise<Oportunidad[]> {
  const pedir = opciones.fetch ?? fetch
  const esperar = opciones.esperar ?? dormir
  const cabeceras = { Authorization: `Bearer ${exigir('GHL_TOKEN')}`, Version: '2021-07-28' }
  const base = `${BASE}/opportunities/search?location_id=${exigir('GHL_LOCATION_ID')}&pipeline_id=${pipelineId}&limit=${POR_PAGINA}`

  const todas: Oportunidad[] = []
  let cursor = ''
  for (;;) {
    const cuerpo = await pedirConReintentos(() => pedir(base + cursor, { headers: cabeceras }), esperar)
    const pagina = cuerpo.opportunities as Oportunidad[]
    todas.push(...pagina.map(recortar))
    if (pagina.length < POR_PAGINA) return todas
    cursor = `&startAfter=${cuerpo.meta.startAfter}&startAfterId=${cuerpo.meta.startAfterId}`
    await esperar(PAUSA_MS)
  }
}

const CAMPOS_USADOS: ReadonlySet<string> = new Set(Object.values(CAMPO))

/**
 * Solo lo que leen las reglas. Los tres pipelines traen ~150 MB de JSON,
 * casi todo campos personalizados que nadie lee, y enteros no caben en el contenedor.
 */
function recortar(o: Oportunidad): Oportunidad {
  return {
    id: o.id,
    name: o.name,
    pipelineId: o.pipelineId,
    pipelineStageId: o.pipelineStageId,
    status: o.status,
    source: o.source,
    createdAt: o.createdAt,
    lastStageChangeAt: o.lastStageChangeAt,
    contactId: o.contactId,
    contact: o.contact ? { tags: o.contact.tags } : o.contact,
    customFields: o.customFields?.filter((c) => CAMPOS_USADOS.has(c.id)),
    attributions: o.attributions,
  } satisfies Record<keyof Oportunidad, unknown> // sin olvidar ningún campo de la interfaz
}

async function pedirConReintentos(
  pedir: () => Promise<Response>,
  esperar: (ms: number) => Promise<void>,
): Promise<{ opportunities: unknown[]; meta: { startAfter: number; startAfterId: string } }> {
  for (let intento = 1; ; intento++) {
    const respuesta = await pedir()
    if (respuesta.ok) return respuesta.json()
    const reintentable = respuesta.status === 429 || respuesta.status >= 500
    if (!reintentable || intento === INTENTOS) {
      throw new Error(`HighLevel respondió ${respuesta.status} (intento ${intento} de ${INTENTOS}).`)
    }
    await esperar(1000 * 2 ** (intento - 1))
  }
}

/** Los tres pipelines del embudo, en paralelo: cada página tarda ~1,3 s, así que tres a la vez son ~3 peticiones/s, lejos del límite de 10/s. */
export async function leerEmbudo(leer: (pipelineId: string) => Promise<Oportunidad[]> = (id) => leerPipeline(id)): Promise<Embudo> {
  const [p11, p12, p2] = await Promise.all([leer(PIPELINE_11), leer(PIPELINE_12), leer(PIPELINE_2)])
  return { p11, p12, p2 }
}
