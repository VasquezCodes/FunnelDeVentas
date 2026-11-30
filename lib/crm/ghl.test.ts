import { describe, expect, it } from 'vitest'

import { leerPipeline } from '@/lib/crm/ghl'

const sinEspera = async () => {}
const pagina = (n: number, desde = 0) => ({
  opportunities: Array.from({ length: n }, (_, i) => ({ id: `o${desde + i}` })),
  meta: { startAfter: 1000 + desde + n, startAfterId: `o${desde + n - 1}` },
})
const respuesta = (status: number, cuerpo: unknown = {}) => new Response(JSON.stringify(cuerpo), { status })

process.env.GHL_TOKEN = 't'
process.env.GHL_LOCATION_ID = 'loc'

describe('leerPipeline', () => {
  it('junta las páginas y se detiene en la que trae menos de 100', async () => {
    const urls: string[] = []
    const fetchFalso = async (url: string | URL | Request) => {
      urls.push(String(url))
      return respuesta(200, urls.length === 1 ? pagina(100) : pagina(3, 100))
    }
    const ops = await leerPipeline('P', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })
    expect(ops).toHaveLength(103)
    expect(urls).toHaveLength(2)
    expect(urls[1]).toContain('startAfterId=o99')
    expect(urls[0]).toContain('pipeline_id=P')
  })

  it('reintenta un 429 y devuelve los datos', async () => {
    let llamadas = 0
    const fetchFalso = async () => (++llamadas === 1 ? respuesta(429) : respuesta(200, pagina(2)))
    expect(await leerPipeline('P', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })).toHaveLength(2)
    expect(llamadas).toBe(2)
  })

  it('con cinco 500 seguidos, lanza', async () => {
    let llamadas = 0
    const fetchFalso = async () => (llamadas++, respuesta(500))
    await expect(leerPipeline('P', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })).rejects.toThrow(/500/)
    expect(llamadas).toBe(5)
  })

  it('un 401 no se reintenta', async () => {
    let llamadas = 0
    const fetchFalso = async () => (llamadas++, respuesta(401))
    await expect(leerPipeline('P', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })).rejects.toThrow(/401/)
    expect(llamadas).toBe(1)
  })
})
