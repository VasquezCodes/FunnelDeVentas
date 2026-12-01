import { describe, expect, it } from 'vitest'

import { contarEmbudo } from '@/lib/crm/embudo'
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

  it('guarda solo lo que leen las reglas: la API trae ~150 MB y el contenedor tiene 512', async () => {
    const completa = {
      id: 'o1', name: 'X', pipelineId: 'P', pipelineStageId: 'e', status: 'open', source: 'Web', createdAt: '2026-11-01T00:00:00Z',
      contactId: 'c1', contact: { tags: ['a'], email: 'x@y.z', score: [1, 2] }, relations: [{ grande: true }],
      attributions: [{ utmSessionSource: 'google' }],
      customFields: [
        { id: 'E8TbhQxVUbihOhdbZdXz', fieldValueDate: 1 },
        { id: 'campo-que-nadie-lee', fieldValueString: 'mucho texto' },
      ],
    }
    const fetchFalso = async () => respuesta(200, { opportunities: [completa], meta: {} })
    const [o] = await leerPipeline('P', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })
    expect(o).not.toHaveProperty('relations')
    expect(o.contact).toEqual({ tags: ['a'] })
    expect(o.customFields).toEqual([{ id: 'E8TbhQxVUbihOhdbZdXz', fieldValueDate: 1 }])
    expect(o.attributions).toEqual([{ utmSessionSource: 'google' }])
    expect(o.source).toBe('Web')
  })

  it('un 401 no se reintenta', async () => {
    let llamadas = 0
    const fetchFalso = async () => (llamadas++, respuesta(401))
    await expect(leerPipeline('P', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })).rejects.toThrow(/401/)
    expect(llamadas).toBe(1)
  })

  it('reintenta un corte de red y devuelve los datos', async () => {
    let llamadas = 0
    const fetchFalso = async () => {
      if (++llamadas === 1) throw new TypeError('fetch failed')
      return respuesta(200, pagina(2))
    }
    expect(await leerPipeline('P', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })).toHaveLength(2)
    expect(llamadas).toBe(2)
  })

  it('una oportunidad sin nombre ni fecha de creación no tumba el conteo', async () => {
    const incompleta = { id: 'o1', pipelineId: 'P', pipelineStageId: 'e', status: 'open', contactId: 'c1' }
    const fetchFalso = async () => respuesta(200, { opportunities: [incompleta], meta: {} })
    const ops = await leerPipeline('P', { fetch: fetchFalso as typeof fetch, esperar: sinEspera })
    expect(() => contarEmbudo({ p11: ops, p12: ops, p2: ops }, '2026-11-30')).not.toThrow()
  })
})
