import { describe, expect, it } from 'vitest'

import { canalDe, canalPorAtribucion, canalPorTexto } from '@/lib/crm/canal'
import type { Oportunidad } from '@/lib/crm/tipos'

function op(parcial: Partial<Oportunidad>): Oportunidad {
  return {
    id: 'o', name: 'X', pipelineId: 'p', pipelineStageId: 's', status: 'open',
    createdAt: '2026-01-01T00:00:00Z', contactId: 'c', ...parcial,
  }
}
const sinOtra = () => undefined

describe('canalPorTexto (tabla §5, primera coincidencia)', () => {
  it.each([
    ['Google ads (Landing)', 'publicidad'],
    ['Partner - Facebook', 'publicidad'],
    ['Auditoría de valor - SDRo', 'prospeccion'],
    ['Llamada en frío (Casos de Éxito)', 'prospeccion'],
    ['Partner Albert', 'afiliados'],
    ['Champion', 'referidos'],
    ['Clientes antiguos', 'interno'],
    ['React. BBDD - Leads Antiguos', 'newsletter'],
    ['SEO (Organic search)', 'contenido'],
    ['RRSS (Instagram)', 'contenido'],
    ['Análisis inicial con B&F', 'interno'],
    ['Curso LATAM', 'excluir'],
  ])('%s → %s', (texto, canal) => {
    expect(canalPorTexto(texto)).toBe(canal)
  })

  it('sin coincidencia → null', () => {
    expect(canalPorTexto('Form contactar web')).toBeNull()
    expect(canalPorTexto('-')).toBeNull()
  })
})

describe('canalPorAtribucion', () => {
  it('clic de anuncio → publicidad', () => {
    expect(canalPorAtribucion(op({ attributions: [{ pageUrl: 'https://x/?fbclid=abc' }] }))).toBe('publicidad')
  })
  it('búsqueda orgánica → contenido', () => {
    expect(canalPorAtribucion(op({ attributions: [{ utmSessionSource: 'Organic Search' }] }))).toBe('contenido')
  })
  it('sin atribución → null', () => {
    expect(canalPorAtribucion(op({}))).toBeNull()
  })
})

describe('canalDe', () => {
  it('la fuente manda sobre la atribución', () => {
    const o = op({ source: 'Champion', attributions: [{ utmSessionSource: 'Paid Search' }] })
    expect(canalDe(o, sinOtra)).toBe('referidos')
  })

  it('sin fuente ni atribución, usa el primer «Entra como lead por»', () => {
    const o = op({
      source: 'Form contactar web',
      customFields: [{ id: 'k4xGVDX2eqhLUcj0IH7C', fieldValueString: '👉🏼 1/11/2026 (10:47): Entra como lead por Google ads (Landing) | 👉🏼 2/11: Entra como lead por SEO' }],
    })
    expect(canalDe(o, sinOtra)).toBe('publicidad')
  })

  it('sin nada → sin-identificar', () => {
    expect(canalDe(op({}), sinOtra)).toBe('sin-identificar')
  })

  it('ajuste final: Sin identificar toma el canal de la primera oportunidad en 1.2', () => {
    const primera = op({ id: 'p12', source: 'Facebook ads (Form nativo)' })
    expect(canalDe(op({}), () => primera)).toBe('publicidad')
  })

  it('ajuste final: Newsletter/BBDD se queda en newsletter', () => {
    const primera = op({ id: 'p12', source: 'Facebook ads (Form nativo)' })
    expect(canalDe(op({ source: 'React. BBDD - Leads Antiguos' }), () => primera)).toBe('newsletter')
  })
})
