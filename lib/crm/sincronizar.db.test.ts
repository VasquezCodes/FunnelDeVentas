import { beforeEach, describe, expect, it } from 'vitest'

import { migrar, sql } from '@/lib/db'
import { sincronizar } from '@/lib/crm/sincronizar'
import type { Oportunidad } from '@/lib/crm/tipos'
import { leerEstadoSync } from '@/lib/reales/almacen'

beforeEach(async () => {
  await migrar()
  await sql()`truncate quincenas_crm, ventas_crm, discoveries_crm`
  await sql()`update sync_estado set ultima_ok = null, ultimo_intento = null, error = null, ultimo_dato = null`
})

const llamada: Oportunidad = {
  id: 'o1', name: 'X', pipelineId: '6gTqij1a8kHlRuWknkeY', pipelineStageId: 's', status: 'open',
  source: 'Google ads (Landing)', createdAt: '2026-11-20T10:00:00Z', contactId: 'c1',
}
const leerUna = async (id: string) => (id === '6gTqij1a8kHlRuWknkeY' ? [llamada] : [])

describe('sincronizar', () => {
  it('reemplaza quincenas_crm y marca la última buena', async () => {
    await sql()`insert into quincenas_crm (id, valores) values ('2020-01-Q1', '{}')`
    const r = await sincronizar({ leer: leerUna, hoy: '2026-11-30' })
    expect(r.quincenas).toBe(1)
    const filas = await sql()<{ id: string; valores: Record<string, number> }[]>`select id, valores from quincenas_crm`
    expect(filas.map((f) => f.id)).toEqual(['2026-11-Q2'])
    expect(filas[0].valores.llamadas).toBe(1)
    const estado = await leerEstadoSync('ghl')
    expect(estado.ultimaOk).not.toBeNull()
    expect(estado.error).toBeNull()
    expect(estado.ultimoDato).toBeNull()
  })

  it('el plan lee lo sincronizado en lectura.embudo, una fila por quincena e indicador', async () => {
    await sincronizar({ leer: leerUna, hoy: '2026-11-30' })
    const filas = await sql()<{ quincena: string; indicador: string; valor: string }[]>`
      select quincena, indicador, valor from lectura.embudo where indicador like 'llamadas%' and valor > 0 order by indicador`
    expect(filas).toEqual([
      { quincena: '2026-11-Q2', indicador: 'llamadas', valor: '1' },
      { quincena: '2026-11-Q2', indicador: 'llamadas.publicidad', valor: '1' },
    ])
  })

  it('el plan lee en lectura.ventas cada venta con quien la cerró y su importe', async () => {
    const venta: Oportunidad = {
      ...llamada, id: 'o2', name: '[S.F] Cliente', monetaryValue: 9550,
      customFields: [{ id: 'B5ltPYXTWJwmWGeqAKzR', fieldValueDate: Date.parse('2026-11-20T10:00:00Z') }, { id: 'EeWUQToR9oEKJBQqfk6w', fieldValueString: 'Santiago Selva' }],
    }
    await sincronizar({ leer: async (id) => (id === '6gTqij1a8kHlRuWknkeY' ? [venta] : []), hoy: '2026-11-30' })
    await sincronizar({ leer: async (id) => (id === '6gTqij1a8kHlRuWknkeY' ? [venta] : []), hoy: '2026-11-30' })
    const filas = await sql()<{ firma: Date; tipo: string; closer: string; importe: string }[]>`select firma, tipo, closer, importe from lectura.ventas`
    expect(filas.map((f) => ({ ...f, firma: f.firma.toISOString().slice(0, 10) }))).toEqual([{ firma: '2026-11-20', tipo: 'FLECHA', closer: 'Santiago Selva', importe: '9550' }])
  })

  it('el plan lee en lectura.discoveries cada discovery con su propuesta, quien la lleva y quien la consiguió', async () => {
    const discovery: Oportunidad = {
      ...llamada, id: 'o3',
      customFields: [{ id: 'E8TbhQxVUbihOhdbZdXz', fieldValueDate: Date.parse('2026-11-03T10:00:00Z') }, { id: 'EeWUQToR9oEKJBQqfk6w', fieldValueString: 'Santiago Selva' }, { id: '2OLyjwGuCtqDRC28mqFT', fieldValueString: 'Carlos Soto' }],
    }
    await sincronizar({ leer: async (id) => (id === '6gTqij1a8kHlRuWknkeY' ? [discovery] : []), hoy: '2026-11-30' })
    await sincronizar({ leer: async (id) => (id === '6gTqij1a8kHlRuWknkeY' ? [discovery] : []), hoy: '2026-11-30' })
    const filas = await sql()<{ discovery: Date; propuesta: Date | null; closer: string; sdr: string }[]>`select discovery, propuesta, closer, sdr from lectura.discoveries`
    expect(filas.map((f) => ({ ...f, discovery: f.discovery.toISOString().slice(0, 10) }))).toEqual([{ discovery: '2026-11-03', propuesta: null, closer: 'Santiago Selva', sdr: 'Carlos Soto' }])
  })

  it('si la lectura falla, no toca quincenas_crm y guarda el error', async () => {
    await sql()`insert into quincenas_crm (id, valores) values ('2026-11-Q1', '{"discoveries": 4}')`
    await expect(sincronizar({ leer: async () => { throw new Error('HighLevel respondió 500') } })).rejects.toThrow()
    const filas = await sql()<{ id: string }[]>`select id from quincenas_crm`
    expect(filas.map((f) => f.id)).toEqual(['2026-11-Q1'])
    expect((await leerEstadoSync('ghl')).error).toContain('500')
  })

  it('solo toca su fila de estado: la de publicidad sigue como estaba', async () => {
    await sql()`update sync_estado set error = 'x' where fuente = 'publicidad'`
    await sincronizar({ leer: leerUna, hoy: '2026-11-30' })
    await expect(sincronizar({ leer: async () => { throw new Error('falla') } })).rejects.toThrow()
    expect((await leerEstadoSync('publicidad')).error).toBe('x')
  })
})
