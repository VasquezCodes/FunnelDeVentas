import { describe, expect, it } from 'vitest'

import { mezclar } from '@/lib/reales/mezcla'

describe('mezclar', () => {
  it('para los ids de una fuente manda la fuente y lo manual se ignora; el resto sigue manual', () => {
    const manual = { '2026-11-Q1': { discoveries: 99, 'publicidad-inversion': 1200 } }
    const crm = { '2026-11-Q1': { discoveries: 12, llamadas: 40 }, '2026-11-Q2': { discoveries: 3 } }
    expect(mezclar(manual, [{ valores: crm, ids: new Set(['discoveries']) }])).toEqual({
      '2026-11-Q1': { discoveries: 12, 'publicidad-inversion': 1200 },
      '2026-11-Q2': { discoveries: 3 },
    })
  })

  it('con dos fuentes, cada una manda solo en lo suyo', () => {
    const manual = { '2026-11-Q1': { discoveries: 99, 'publicidad-inversion': 1200, 'prospeccion-contactos': 7 } }
    const crm = { '2026-11-Q1': { discoveries: 12, 'publicidad-inversion': 1 } }
    const ads = { '2026-11-Q1': { 'publicidad-inversion': 800, discoveries: 2 } }
    expect(
      mezclar(manual, [
        { valores: crm, ids: new Set(['discoveries']) },
        { valores: ads, ids: new Set(['publicidad-inversion']) },
      ]),
    ).toEqual({ '2026-11-Q1': { discoveries: 12, 'publicidad-inversion': 800, 'prospeccion-contactos': 7 } })
  })
})
