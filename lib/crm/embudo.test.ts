import { describe, expect, it } from 'vitest'

import { contarEmbudo, discoveriesDelCrm, ventasDelCrm } from '@/lib/crm/embudo'
import type { Oportunidad } from '@/lib/crm/tipos'

const DISCOVERY_FECHA = 'E8TbhQxVUbihOhdbZdXz'
const ETAPA_DISCOVERY = 'd5395feb-c5e2-4dbc-a64c-d007c0ab1fbd'
const ETAPA_NO_SHOW = 'b0704ad7-957b-4e87-ac7f-cc096b3aa40e'
const ms = (iso: string) => Date.parse(iso)

let n = 0
function op(parcial: Partial<Oportunidad>): Oportunidad {
  n += 1
  return {
    id: `o${n}`, name: 'X', pipelineId: '6gTqij1a8kHlRuWknkeY', pipelineStageId: 'otra', status: 'open',
    source: 'Google ads (Landing)', createdAt: '2026-01-01T00:00:00Z', contactId: `c${n}`, ...parcial,
  }
}
const HOY = '2026-11-30'
const contar = (p2: Oportunidad[], extra: { p11?: Oportunidad[]; p12?: Oportunidad[] } = {}) =>
  contarEmbudo({ p11: extra.p11 ?? [], p12: extra.p12 ?? [], p2 }, HOY)

describe('discoveries', () => {
  it('cuenta por campo, por etapa Discovery y por No show con etiqueta discovery', () => {
    const q = contar([
      op({ customFields: [{ id: DISCOVERY_FECHA, fieldValueDate: ms('2026-11-03T10:00:00Z') }] }),
      op({ pipelineStageId: ETAPA_DISCOVERY, lastStageChangeAt: '2026-11-04T10:00:00Z' }),
      op({ pipelineStageId: ETAPA_NO_SHOW, lastStageChangeAt: '2026-11-05T10:00:00Z', contact: { tags: ['Discovery Call - Showed'] } }),
      op({ pipelineStageId: ETAPA_NO_SHOW, lastStageChangeAt: '2026-11-06T10:00:00Z', contact: { tags: ['otra'] } }),
    ])
    expect(q['2026-11-Q1'].discoveries).toBe(3)
    expect(q['2026-11-Q1']['discoveries.publicidad']).toBe(3)
  })

  it('un downsell no cuenta', () => {
    const q = contar([
      op({ name: '[DS] Y', customFields: [{ id: DISCOVERY_FECHA, fieldValueDate: ms('2026-11-03T10:00:00Z') }] }),
      op({ createdAt: '2026-11-03T10:00:00Z' }),
    ])
    expect(q['2026-11-Q1'].llamadas).toBe(1)
    expect(q['2026-11-Q1'].discoveries).toBe(0)
  })

  it('borde de quincena en UTC: día 15 a las 23:30 es Q1; día 16 a las 00:00 es Q2', () => {
    const q = contar([
      op({ customFields: [{ id: DISCOVERY_FECHA, fieldValueDate: ms('2026-11-15T23:30:00Z') }] }),
      op({ customFields: [{ id: DISCOVERY_FECHA, fieldValueDate: ms('2026-11-16T00:00:00Z') }] }),
    ])
    expect(q['2026-11-Q1'].discoveries).toBe(1)
    expect(q['2026-11-Q2'].discoveries).toBe(1)
  })

  it('una fecha posterior a hoy todavía no cuenta', () => {
    const q = contar([op({ customFields: [{ id: DISCOVERY_FECHA, fieldValueDate: ms('2026-12-02T10:00:00Z') }] })])
    expect(q['2026-12-Q1']).toBeUndefined()
  })

  it('Sin identificar suma al total y a ningún canal', () => {
    const q = contar([op({ source: '', customFields: [{ id: DISCOVERY_FECHA, fieldValueDate: ms('2026-11-03T10:00:00Z') }] })])
    expect(q['2026-11-Q1'].discoveries).toBe(1)
    expect(q['2026-11-Q1']['discoveries.publicidad']).toBe(0)
  })
})

describe('forma del resultado', () => {
  it('una oportunidad sin customFields ni contact no lanza y cuenta como llamada', () => {
    const q = contar([op({ createdAt: '2026-10-20T00:00:00Z', customFields: undefined, contact: undefined })])
    expect(q['2026-10-Q2'].llamadas).toBe(1)
  })

  it('las quincenas sin eventos salen con 0 hasta la de hoy', () => {
    const q = contar([op({ createdAt: '2026-10-20T00:00:00Z' })])
    expect(Object.keys(q)).toEqual(['2026-10-Q2', '2026-11-Q1', '2026-11-Q2'])
    expect(q['2026-11-Q2'].discoveries).toBe(0)
  })
})

describe('eleads y ventas', () => {
  it('eleads: todo 1.2 más 1.1 en etapas con reacción', () => {
    const q = contar([], {
      p12: [op({ pipelineId: '7wn63eSZv7hQEReQSDOk', createdAt: '2026-11-02T00:00:00Z' })],
      p11: [
        op({ pipelineId: 'W3gMBpNxsCvJV5j38EsX', pipelineStageId: '17f48f28-455d-4879-9913-623984287c57', createdAt: '2026-11-02T00:00:00Z', source: 'Auditoría de valor - SDRo' }),
        op({ pipelineId: 'W3gMBpNxsCvJV5j38EsX', pipelineStageId: 'otra', createdAt: '2026-11-02T00:00:00Z' }),
      ],
    })
    expect(q['2026-11-Q1'].eleads).toBe(2)
    expect(q['2026-11-Q1']['eleads.prospeccion']).toBe(1)
  })

  it('ventas FLECHA a `ventas` y ARCO a `ventas-arco`', () => {
    const firma = (iso: string) => [{ id: 'B5ltPYXTWJwmWGeqAKzR', fieldValueDate: ms(iso) }]
    const q = contar([
      op({ name: '[S.F] A', customFields: firma('2026-11-10T00:00:00Z') }),
      op({ name: 'B', customFields: [...firma('2026-11-10T00:00:00Z'), { id: 'JjK8ezXbqyftgpNgmjPO', fieldValueString: 'A.R.C.O' }] }),
    ])
    expect(q['2026-11-Q1'].ventas).toBe(1)
    expect(q['2026-11-Q1']['ventas-arco']).toBe(1)
  })
})

describe('reglas ajustadas con las cifras de control', () => {
  const PROPUESTA = 'Xg4R9m08DdbXRZz4tEvT'
  it('una propuesta sin discovery no cuenta como propuesta', () => {
    const q = contar([
      op({ customFields: [{ id: PROPUESTA, fieldValueDate: ms('2026-11-05T10:00:00Z') }] }),
      op({ customFields: [{ id: PROPUESTA, fieldValueDate: ms('2026-11-05T10:00:00Z') }, { id: DISCOVERY_FECHA, fieldValueDate: ms('2026-11-02T10:00:00Z') }] }),
    ])
    expect(q['2026-11-Q1'].propuestas).toBe(1)
  })

  it('llamadas: cada oportunidad de 2, el día que se creó, aunque tenga fecha de llamada inicial', () => {
    const q = contar([op({ createdAt: '2026-10-20T00:00:00Z', customFields: [{ id: 'e6eBJUkL6dyWxo6jxw70', fieldValueDate: ms('2026-11-03T00:00:00Z') }] })])
    expect(q['2026-10-Q2'].llamadas).toBe(1)
    expect(q['2026-11-Q1'].llamadas).toBe(0)
  })

  it('un downsell cuenta como llamada aunque no como discovery', () => {
    const q = contar([op({ name: '[DS] Y', createdAt: '2026-11-03T00:00:00Z', customFields: [{ id: DISCOVERY_FECHA, fieldValueDate: ms('2026-11-04T10:00:00Z') }] })])
    expect(q['2026-11-Q1'].llamadas).toBe(1)
    expect(q['2026-11-Q1']['llamadas.publicidad']).toBe(1)
    expect(q['2026-11-Q1'].discoveries).toBe(0)
  })

  it('una oportunidad en «Lead magnet» no es una llamada', () => {
    const q = contar([
      op({ pipelineStageId: '30ab3cd8-a569-444f-8c28-afecba718556', createdAt: '2026-11-03T00:00:00Z' }),
      op({ createdAt: '2026-11-03T00:00:00Z' }),
    ])
    expect(q['2026-11-Q1'].llamadas).toBe(1)
  })

  it('en 1.1 el canal es siempre prospección, diga lo que diga la fuente', () => {
    const q = contar([], {
      p11: [op({ pipelineId: 'W3gMBpNxsCvJV5j38EsX', pipelineStageId: '17f48f28-455d-4879-9913-623984287c57', createdAt: '2026-11-02T00:00:00Z', source: 'Facebook ads' })],
    })
    expect(q['2026-11-Q1']['eleads.prospeccion']).toBe(1)
    expect(q['2026-11-Q1']['eleads.publicidad']).toBe(0)
  })
})

describe('ventas una a una', () => {
  const FIRMA = 'B5ltPYXTWJwmWGeqAKzR'
  const CLOSER = 'EeWUQToR9oEKJBQqfk6w'
  const firmada = (dia: string, parcial: Partial<Oportunidad> = {}) =>
    op({ name: '[S.F] Cliente', monetaryValue: 9550, customFields: [{ id: FIRMA, fieldValueDate: ms(`${dia}T10:00:00Z`) }, { id: CLOSER, fieldValueString: ' Miguel Díaz Espada ' }], ...parcial })

  it('cada venta del embudo va con su día de firma, su tipo, quien la cerró y su importe', () => {
    const venta = firmada('2026-11-20')
    expect(ventasDelCrm({ p11: [], p12: [], p2: [venta] }, HOY)).toEqual([
      { id: venta.id, firma: '2026-11-20', tipo: 'FLECHA', closer: 'Miguel Díaz Espada', importe: 9550 },
    ])
  })

  it('son las mismas que cuenta el embudo: ni downsells, ni firmas de después de hoy, ni sin tipo', () => {
    const p2 = [
      firmada('2026-11-20'),
      firmada('2026-11-21', { name: '[DS] Cliente' }),
      firmada('2026-12-02'),
      firmada('2026-11-22', { name: 'Cliente' }),
    ]
    const ventas = ventasDelCrm({ p11: [], p12: [], p2 }, HOY)
    expect(ventas.map((v) => v.firma)).toEqual(['2026-11-20'])
    expect(contarEmbudo({ p11: [], p12: [], p2 }, HOY)['2026-11-Q2'].ventas).toBe(ventas.length)
  })

  it('sin closer ni importe en el CRM, quedan vacíos y no a 0', () => {
    const venta = op({ name: '[S.F] Cliente', customFields: [{ id: FIRMA, fieldValueDate: ms('2026-11-20T10:00:00Z') }] })
    expect(ventasDelCrm({ p11: [], p12: [], p2: [venta] }, HOY)[0]).toMatchObject({ closer: null, importe: null })
  })
})

describe('discoveries una a una', () => {
  const PROPUESTA = 'Xg4R9m08DdbXRZz4tEvT'
  const CLOSER = 'EeWUQToR9oEKJBQqfk6w'
  const disc = (dia: string, extra: Oportunidad['customFields'] = [], parcial: Partial<Oportunidad> = {}) =>
    op({ customFields: [{ id: DISCOVERY_FECHA, fieldValueDate: ms(`${dia}T10:00:00Z`) }, ...(extra ?? [])], ...parcial })

  it('cada discovery va con su día, su propuesta si la hubo y quien la lleva', () => {
    const d = disc('2026-11-03', [{ id: PROPUESTA, fieldValueDate: ms('2026-11-17T10:00:00Z') }, { id: CLOSER, fieldValueString: ' Santiago Selva ' }, { id: '2OLyjwGuCtqDRC28mqFT', fieldValueString: ' Carlos Soto ' }])
    expect(discoveriesDelCrm({ p11: [], p12: [], p2: [d] }, HOY)).toEqual([{ id: d.id, discovery: '2026-11-03', propuesta: '2026-11-17', closer: 'Santiago Selva', sdr: 'Carlos Soto' }])
  })

  it('son las que cuenta el embudo: ni downsells ni de después de hoy, y una propuesta de después de hoy aún no está', () => {
    const p2 = [
      disc('2026-11-03'),
      disc('2026-11-04', [], { name: '[DS] Cliente' }),
      disc('2026-12-02'),
      disc('2026-11-05', [{ id: PROPUESTA, fieldValueDate: ms('2026-12-01T10:00:00Z') }]),
    ]
    const discoveries = discoveriesDelCrm({ p11: [], p12: [], p2 }, HOY)
    expect(discoveries.map((d) => [d.discovery, d.propuesta, d.closer, d.sdr])).toEqual([['2026-11-03', null, null, null], ['2026-11-05', null, null, null]])
    expect(contarEmbudo({ p11: [], p12: [], p2 }, HOY)['2026-11-Q1'].discoveries).toBe(discoveries.length)
  })
})
