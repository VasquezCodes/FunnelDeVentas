import { beforeEach, describe, expect, it } from 'vitest'

import { migrar, sql } from '@/lib/db'
import { sincronizar } from '@/lib/crm/sincronizar'
import type { Oportunidad } from '@/lib/crm/tipos'

beforeEach(async () => {
  await migrar()
  await sql()`truncate quincenas_crm`
  await sql()`update sync_estado set ultima_ok = null, ultimo_intento = null, error = null`
})

const llamada: Oportunidad = {
  id: 'o1', name: 'X', pipelineId: '6gTqij1a8kHlRuWknkeY', pipelineStageId: 's', status: 'open',
  source: 'Google ads (Landing)', createdAt: '2026-11-20T10:00:00Z', contactId: 'c1',
}

describe('sincronizar', () => {
  it('reemplaza quincenas_crm y marca la última buena', async () => {
    await sql()`insert into quincenas_crm (id, valores) values ('2020-01-Q1', '{}')`
    const r = await sincronizar({ leer: async (id) => (id === '6gTqij1a8kHlRuWknkeY' ? [llamada] : []), hoy: '2026-11-30' })
    expect(r.quincenas).toBe(1)
    const filas = await sql()<{ id: string; valores: Record<string, number> }[]>`select id, valores from quincenas_crm`
    expect(filas.map((f) => f.id)).toEqual(['2026-11-Q2'])
    expect(filas[0].valores.llamadas).toBe(1)
    const [estado] = await sql()`select ultima_ok, error from sync_estado`
    expect(estado.ultima_ok).not.toBeNull()
    expect(estado.error).toBeNull()
  })

  it('si la lectura falla, no toca quincenas_crm y guarda el error', async () => {
    await sql()`insert into quincenas_crm (id, valores) values ('2026-11-Q1', '{"discoveries": 4}')`
    await expect(sincronizar({ leer: async () => { throw new Error('HighLevel respondió 500') } })).rejects.toThrow()
    const filas = await sql()<{ id: string }[]>`select id from quincenas_crm`
    expect(filas.map((f) => f.id)).toEqual(['2026-11-Q1'])
    const [estado] = await sql()`select error from sync_estado`
    expect(estado.error).toContain('500')
  })
})
