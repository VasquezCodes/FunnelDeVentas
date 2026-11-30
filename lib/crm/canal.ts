/**
 * El canal de una oportunidad, con las reglas de REGLAS-DISCOVERIES.md §5
 * (docs/superpowers/specs). Las palabras clave se copian tal cual: si
 * finanzas cambia una, se cambia aquí y en ese documento.
 */

import type { CanalCrm, Oportunidad } from '@/lib/crm/tipos'

/** Por orden: gana la primera fila con alguna coincidencia. */
const POR_TEXTO: [CanalCrm | 'excluir', string[]][] = [
  ['excluir', ['latam']],
  ['publicidad', ['google ads', 'facebook', 'meta', 'linkedin ads', 'form landings de google', 'partner - facebook', 'adwords']],
  ['prospeccion', ['sdro', 'prospección', 'cool calling', 'llamada en frío', 'auditoría de valor']],
  ['afiliados', ['afiliado', 'albert', 'colaboradores', 'partner']],
  ['referidos', ['recomendación', 'referido', 'champion']],
  ['interno', ['clientes antiguos']],
  ['newsletter', ['react. bbdd', 'nurturing', 'subida precios', 'newsletter']],
  ['contenido', ['seo', 'rrss', 'web y/o contenidos', 'web o rrss', 'linkedin', 'instagram', 'contenido']],
  ['interno', ['con b&f', 'consultoría', 'reunión de', 'presentación auditoría', 'downsell', 'reconexión', 'bastida&farina', 'networking', 'posibles siguientes', 'mario', 'webhook desde cuenta de cliente']],
]

const ATRIBUCION_PAGADA = ['paid search', 'paid social', 'adwords', 'gclid', 'fbclid', 'facebook ads', 'facebook_ads', 'utm_medium=cpc', 'wbraid', 'gbraid']
const ATRIBUCION_ORGANICA = ['organic search', 'referral', 'social media']

/** Los dos campos con el historial del lead («Entra como lead por …»). */
const CAMPOS_HISTORIAL = ['kMRcTaNx7zWeM4swVilj', 'k4xGVDX2eqhLUcj0IH7C']

export function canalPorTexto(texto: string): CanalCrm | 'excluir' | null {
  const t = texto.toLowerCase()
  for (const [canal, claves] of POR_TEXTO) {
    if (claves.some((c) => t.includes(c))) return canal
  }
  return null
}

export function canalPorAtribucion(o: Oportunidad): CanalCrm | null {
  const atribuciones = o.attributions ?? []
  const todo = atribuciones.flatMap((a) => Object.values(a)).map(String).join(' ').toLowerCase()
  if (ATRIBUCION_PAGADA.some((c) => todo.includes(c))) return 'publicidad'
  const organica = atribuciones.some((a) => ATRIBUCION_ORGANICA.includes(String(a.utmSessionSource ?? '').toLowerCase()))
  return organica ? 'contenido' : null
}

/** El primer «Entra como lead por X» de los campos de historial, o null. */
function primeraEntrada(o: Oportunidad): string | null {
  for (const id of CAMPOS_HISTORIAL) {
    const texto = o.customFields?.find((c) => c.id === id)?.fieldValueString ?? ''
    const coincidencia = /Entra como lead por ([^|]+)/.exec(texto)
    if (coincidencia) return coincidencia[1].trim()
  }
  return null
}

/** Fuente → atribución → historial → Sin identificar, sin el ajuste final. */
function canalPropio(o: Oportunidad): CanalCrm | 'excluir' {
  const porFuente = o.source ? canalPorTexto(o.source) : null
  if (porFuente) return porFuente
  const porAtribucion = canalPorAtribucion(o)
  if (porAtribucion) return porAtribucion
  const entrada = primeraEntrada(o)
  return (entrada && canalPorTexto(entrada)) || 'sin-identificar'
}

/**
 * El canal con el ajuste final: si sale Sin identificar, se toma el de la
 * oportunidad más antigua del mismo contacto en «1.2 Leads por campañas»
 * (`primeraEn12`), siempre que ese sí sea un canal.
 */
export function canalDe(
  o: Oportunidad,
  primeraEn12: (contactId: string) => Oportunidad | undefined,
): CanalCrm | 'excluir' {
  const propio = canalPropio(o)
  if (propio !== 'sin-identificar') return propio
  const primera = primeraEn12(o.contactId)
  const heredado = primera ? canalPropio(primera) : 'sin-identificar'
  return heredado === 'excluir' ? 'sin-identificar' : heredado
}
