import { describe, expect, it } from 'vitest'

import { aNumero } from '@/lib/plan/casilla'

describe('aNumero', () => {
  it('lee la coma decimal del teclado en español', () => {
    expect(aNumero('12,5')).toBe(12.5)
  })
  it('el vacío y el separador suelto no son un número', () => {
    expect(aNumero('')).toBeNull()
    expect(aNumero(',')).toBeNull()
  })
  it('el 0 es un número', () => {
    expect(aNumero('0')).toBe(0)
  })
})
