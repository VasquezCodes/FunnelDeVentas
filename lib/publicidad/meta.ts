/**
 * Gasto, impresiones y clics de Meta Ads por día, a nivel de cuenta (API de
 * insights, solo lectura). La cuenta va en USD y en días de America/Denver:
 * cada día es el que da Meta.
 */

import { dormir, exigir, pedirConReintentos } from '@/lib/http'
import type { DiaAds } from '@/lib/publicidad/tipos'

const BASE = 'https://graph.facebook.com/v21.0'

interface FilaInsights {
  date_start: string
  spend?: string
  impressions?: string
  inline_link_clicks?: string
}

export async function leerMeta(
  desde: string,
  hasta: string,
  opciones: { fetch?: typeof fetch; esperar?: (ms: number) => Promise<void> } = {},
): Promise<DiaAds[]> {
  const pedir = opciones.fetch ?? fetch
  const esperar = opciones.esperar ?? dormir
  const token = exigir('META_TOKEN', 'Meta Ads')
  const cuenta = exigir('META_AD_ACCOUNT_ID', 'Meta Ads').replace(/^act_/, '')
  const rango = encodeURIComponent(JSON.stringify({ since: desde, until: hasta }))
  // Clics a landing (los del plan): inline_link_clicks, no todos los clics del anuncio.
  let url: string | undefined =
    `${BASE}/act_${cuenta}/insights?level=account&time_increment=1&limit=500` +
    `&fields=spend,impressions,inline_link_clicks&time_range=${rango}`

  const dias: DiaAds[] = []
  while (url) {
    const actual: string = url
    const respuesta = await pedirConReintentos(() => pedir(actual, { headers: { Authorization: `Bearer ${token}` } }), esperar)
    const cuerpo = await respuesta.json().catch(() => ({}))
    if (!respuesta.ok) throw new Error(`Meta respondió ${respuesta.status}: ${cuerpo?.error?.message ?? 'sin detalle'}`)
    for (const f of cuerpo.data as FilaInsights[]) {
      dias.push({
        fecha: f.date_start,
        usd: Number(f.spend ?? 0),
        impresiones: Number(f.impressions ?? 0),
        clics: Number(f.inline_link_clicks ?? 0),
      })
    }
    url = cuerpo.paging?.next
  }
  // En todo el año sin un solo día es que algo va mal (cuenta, permisos): no un gasto 0.
  if (dias.length === 0) throw new Error(`Meta no devuelve ningún día entre ${desde} y ${hasta}.`)
  return dias
}
