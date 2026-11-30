import { describe, expect, it } from 'vitest'

import { mezclar } from '@/lib/reales/mezcla'

describe('mezclar', () => {
  const ids = new Set(['discoveries'])

  it('para los ids del CRM manda el CRM y lo manual se ignora; el resto sigue manual', () => {
    const manual = { '2026-11-Q1': { discoveries: 99, 'publicidad-inversion': 1200 } }
    const crm = { '2026-11-Q1': { discoveries: 12, llamadas: 40 }, '2026-11-Q2': { discoveries: 3 } }
    expect(mezclar(manual, crm, ids)).toEqual({
      '2026-11-Q1': { discoveries: 12, 'publicidad-inversion': 1200 },
      '2026-11-Q2': { discoveries: 3 },
    })
  })
})
