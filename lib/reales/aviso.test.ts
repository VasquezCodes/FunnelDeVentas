import { describe, expect, it } from 'vitest'

import { avisoDeSync } from '@/lib/reales/aviso'

const ahora = new Date('2026-11-30T12:00:00Z')
const haceMin = (m: number) => new Date(ahora.getTime() - m * 60_000)
const estado = (parcial: Partial<Parameters<typeof avisoDeSync>[1]>) => ({ ultimaOk: haceMin(7), error: null, ultimoDato: null, ...parcial })

describe('avisoDeSync', () => {
  it('reciente y sin error → ok, con los minutos y el nombre de la fuente', () => {
    expect(avisoDeSync('HighLevel', estado({}), ahora)).toEqual({ nivel: 'ok', hace: '7 min', texto: 'Datos de HighLevel de hace 7 min' })
    expect(avisoDeSync('Meta + Google', estado({}), ahora).texto).toBe('Datos de Meta + Google de hace 7 min')
  })

  it('más de 60 minutos → incidencia', () => {
    expect(avisoDeSync('HighLevel', estado({ ultimaOk: haceMin(61) }), ahora).nivel).toBe('incidencia')
  })

  it('con error → incidencia, aunque la última buena sea reciente', () => {
    const aviso = avisoDeSync('HighLevel', estado({ ultimaOk: haceMin(3), error: 'HighLevel respondió 500' }), ahora)
    expect(aviso.nivel).toBe('incidencia')
    expect(aviso.texto).toContain('HighLevel respondió 500')
  })

  it('nunca sincronizado → incidencia', () => {
    expect(avisoDeSync('HighLevel', estado({ ultimaOk: null }), ahora)).toMatchObject({ nivel: 'incidencia', hace: null })
  })

  it('el dato más reciente de hace más de 2 días → incidencia con la fecha, aunque la sincronización vaya bien', () => {
    const aviso = avisoDeSync('Meta + Google', estado({ ultimoDato: '2026-11-27' }), ahora)
    expect(aviso).toEqual({
      nivel: 'incidencia',
      hace: '7 min',
      texto: 'Los datos de Meta + Google no se actualizan desde el 27/11',
    })
  })

  it('el dato de ayer → ok', () => {
    expect(avisoDeSync('Meta + Google', estado({ ultimoDato: '2026-11-29' }), ahora).nivel).toBe('ok')
  })
})
