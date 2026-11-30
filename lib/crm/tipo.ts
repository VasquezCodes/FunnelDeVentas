/**
 * Tipo de una oportunidad: FLECHA, ARCO o lo que no cuenta para el plan.
 * Discoveries: REGLAS-DISCOVERIES.md §3–4. Ventas: las señales del artefacto
 * «Dashboard por canal B&F»; se validan contra sus cifras (Task 6).
 */

import type { Oportunidad } from '@/lib/crm/tipos'

export type TipoVenta = 'FLECHA' | 'ARCO' | 'Downsell' | 'Satélite' | 'Otro' | 'Sin clasificar'

const MEJOR_SERVICIO = 'd2FyOqIyc26ewTmZNlRK'
const SERVICIO_CONTRATADO = 'JjK8ezXbqyftgpNgmjPO'

const texto = (o: Oportunidad, id: string) => o.customFields?.find((c) => c.id === id)?.fieldValueString ?? ''

export function esDownsell(o: Oportunidad): boolean {
  return o.name.includes('[DS]') || o.name.includes('[P.D]')
}

export function tipoDiscovery(o: Oportunidad): 'FLECHA' | 'ARCO' {
  if (o.name.includes('[S.F]')) return 'FLECHA'
  const mejor = o.customFields?.find((c) => c.id === MEJOR_SERVICIO)?.fieldValueArray?.[0]
  return mejor === 'FLECHA' ? 'FLECHA' : 'ARCO'
}

/** Por prioridad: nombre, fuente y etiquetas, «Servicio contratado y condiciones». */
export function tipoVenta(o: Oportunidad): TipoVenta {
  if (o.name.includes('[S.F]')) return 'FLECHA'
  if (esDownsell(o)) return 'Downsell'
  const etiquetas = (o.contact?.tags ?? []).join(' ').toLowerCase()
  const fuenteYEtiquetas = `${o.source ?? ''} ${etiquetas}`.toLowerCase()
  if (fuenteYEtiquetas.includes('crea tu arco') || fuenteYEtiquetas.includes('latam')) return 'Downsell'
  if (`${o.name} ${o.source ?? ''}`.toLowerCase().includes('upsell')) return 'Otro'
  if (/sat[ée]lite/i.test(o.name)) return 'Satélite'

  const servicio = texto(o, SERVICIO_CONTRATADO).toLowerCase()
  if (/\bf\.?l\.?e\.?c\.?h\.?a\b/.test(servicio)) return 'FLECHA'
  if (/\ba\.?r\.?c\.?o\b/.test(servicio)) return 'ARCO'
  if (servicio.includes('seo')) return 'Otro'

  if (/\bflecha\b/.test(etiquetas)) return 'FLECHA'
  return 'Sin clasificar'
}
