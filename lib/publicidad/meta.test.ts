import { describe, expect, it } from 'vitest'

import { leerMeta } from '@/lib/publicidad/meta'

process.env.META_TOKEN = 't'
process.env.META_AD_ACCOUNT_ID = '123'
const sinEspera = async () => {}
const fila = (fecha: string, spend = '12.34') => ({ date_start: fecha, date_stop: fecha, spend, impressions: '100', clicks: '9', inline_link_clicks: '7' })
const respuesta = (status: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status })

describe('leerMeta', () => {
  it('sigue paging.next y convierte los textos en números', async () => {
    const urls: string[] = []
    const fetchFalso = async (url: string | URL | Request) => {
      urls.push(String(url))
      return urls.length === 1
        ? respuesta(200, { data: [fila('2026-11-01')], paging: { next: 'https://graph.facebook.com/siguiente' } })
        : respuesta(200, { data: [fila('2026-11-02', '0')] })
    }
    const dias = await leerMeta('2026-11-01', '2026-11-02', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })
    expect(dias).toEqual([
      { fecha: '2026-11-01', usd: 12.34, impresiones: 100, clics: 7 },
      { fecha: '2026-11-02', usd: 0, impresiones: 100, clics: 7 },
    ])
    expect(urls[0]).toContain('act_123/insights')
    expect(urls[1]).toBe('https://graph.facebook.com/siguiente')
  })

  it('reintenta un 429 y devuelve los datos', async () => {
    let llamadas = 0
    const fetchFalso = async () => (++llamadas === 1 ? respuesta(429, {}) : respuesta(200, { data: [fila('2026-11-01')] }))
    expect(await leerMeta('2026-11-01', '2026-11-01', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })).toHaveLength(1)
    expect(llamadas).toBe(2)
  })

  it('un 400 lanza con el mensaje de Meta', async () => {
    const fetchFalso = async () => respuesta(400, { error: { message: 'Invalid OAuth access token' } })
    await expect(leerMeta('2026-11-01', '2026-11-01', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })).rejects.toThrow(
      /Invalid OAuth access token/,
    )
  })
})

describe('leerMeta sin datos', () => {
  it('ninguna fila en todo el rango es un error, no un gasto 0', async () => {
    const fetchFalso = async () => respuesta(200, { data: [] })
    await expect(leerMeta('2026-01-01', '2026-11-30', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })).rejects.toThrow(
      /ningún día/,
    )
  })
})
