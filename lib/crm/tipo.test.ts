import { describe, expect, it } from 'vitest'

import { esDownsell, tipoDiscovery, tipoVenta } from '@/lib/crm/tipo'
import type { Oportunidad } from '@/lib/crm/tipos'

function op(parcial: Partial<Oportunidad>): Oportunidad {
  return {
    id: 'o', name: 'X', pipelineId: 'p', pipelineStageId: 's', status: 'open',
    createdAt: '2026-01-01T00:00:00Z', contactId: 'c', ...parcial,
  }
}

describe('esDownsell', () => {
  it('[DS] y [P.D] son downsell; [ES] no', () => {
    expect(esDownsell(op({ name: '[P.D] W' }))).toBe(true)
    expect(esDownsell(op({ name: 'Pepe [DS]' }))).toBe(true)
    expect(esDownsell(op({ name: '[ES] Pepe' }))).toBe(false)
  })
})

describe('tipoDiscovery', () => {
  it('[S.F] en el nombre → FLECHA', () => {
    expect(tipoDiscovery(op({ name: '[S.F] X' }))).toBe('FLECHA')
  })
  it('«Mejor servicio principal» = FLECHA → FLECHA', () => {
    expect(tipoDiscovery(op({ name: '[ES] Y', customFields: [{ id: 'd2FyOqIyc26ewTmZNlRK', fieldValueArray: ['FLECHA'] }] }))).toBe('FLECHA')
  })
  it('lo demás → ARCO', () => {
    expect(tipoDiscovery(op({ name: '[ES] Z' }))).toBe('ARCO')
  })
})

describe('tipoVenta', () => {
  it('nombre [S.F] → FLECHA; [DS] → Downsell', () => {
    expect(tipoVenta(op({ name: '[S.F] A' }))).toBe('FLECHA')
    expect(tipoVenta(op({ name: 'B [DS]' }))).toBe('Downsell')
  })
  it('«Servicio contratado y condiciones» con ARCO → ARCO', () => {
    expect(tipoVenta(op({ customFields: [{ id: 'JjK8ezXbqyftgpNgmjPO', fieldValueString: 'Sistema A.R.C.O, setup 3000' }] }))).toBe('ARCO')
  })
  it('«arco» dentro de otra palabra no es ARCO', () => {
    expect(tipoVenta(op({ customFields: [{ id: 'JjK8ezXbqyftgpNgmjPO', fieldValueString: 'En el marco del acuerdo' }] }))).toBe('Sin clasificar')
  })
  it('curso Crea tu ARCO → Downsell', () => {
    expect(tipoVenta(op({ source: 'Curso Crea tu ARCO' }))).toBe('Downsell')
  })
  it('sin señales → Sin clasificar', () => {
    expect(tipoVenta(op({}))).toBe('Sin clasificar')
  })
})
