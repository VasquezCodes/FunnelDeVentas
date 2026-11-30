import { describe, expect, it } from 'vitest'

import { avisoDeSync } from '@/lib/crm/aviso'

const ahora = new Date('2026-11-30T12:00:00Z')
const haceMin = (m: number) => new Date(ahora.getTime() - m * 60_000)

describe('avisoDeSync', () => {
  it('reciente y sin error → ok, con los minutos', () => {
    expect(avisoDeSync({ ultimaOk: haceMin(7), error: null }, ahora)).toEqual({
      nivel: 'ok',
      texto: 'Datos de HighLevel de hace 7 min',
    })
  })

  it('más de 60 minutos → incidencia', () => {
    expect(avisoDeSync({ ultimaOk: haceMin(61), error: null }, ahora).nivel).toBe('incidencia')
  })

  it('con error → incidencia, aunque la última buena sea reciente', () => {
    const aviso = avisoDeSync({ ultimaOk: haceMin(3), error: 'HighLevel respondió 500' }, ahora)
    expect(aviso.nivel).toBe('incidencia')
    expect(aviso.texto).toContain('HighLevel respondió 500')
  })

  it('nunca sincronizado → incidencia', () => {
    expect(avisoDeSync({ ultimaOk: null, error: null }, ahora).nivel).toBe('incidencia')
  })
})
