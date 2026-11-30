import { describe, expect, it } from 'vitest'

import { limpiarEntradas } from '@/lib/plan/entradas-validas'

import libro0926 from './calculo.0926.json'

const { entradas } = libro0926

describe('limpiarEntradas', () => {
  it('acepta las entradas de un libro real y las devuelve iguales', () => {
    expect(limpiarEntradas(entradas)).toEqual({ ok: true, entradas })
  })

  it('no deja pasar campos que no son del plan', () => {
    const resultado = limpiarEntradas({ ...entradas, variables: { ...entradas.variables, Intruso: 1 }, otro: true })
    expect(resultado).toEqual({ ok: true, entradas })
  })

  it.each([
    ['una tasa a cero, porque el plan divide entre ella', { variables: { ...entradas.variables, CVR_Cierre: 0 } }, /CVR_Cierre/],
    ['una variable que falta', { variables: { ...entradas.variables, Churn: undefined } }, /Churn/],
    ['un churn de más del 100 %', { variables: { ...entradas.variables, Churn: 1.2 } }, /churn/],
    ['ventas con decimales', { meses: [{ ...entradas.meses[0], ventas: 2.5 }] }, /ventas/],
    ['un canal con peso negativo', { meses: [{ ventas: 1, reparto: { ...entradas.meses[0].reparto, referidos: -1 } }] }, /reparto/],
    ['un plan sin meses', { meses: [] }, /meses/],
    ['un mes inicial imposible', { mesInicial: { anio: 2026, mes: 13 } }, /primer mes/],
  ])('rechaza %s', (_, cambio, mensaje) => {
    const resultado = limpiarEntradas({ ...entradas, ...cambio })
    expect(resultado.ok).toBe(false)
    expect(resultado).toHaveProperty('mensaje', expect.stringMatching(mensaje))
  })

  it('rechaza lo que no es un objeto', () => {
    expect(limpiarEntradas(null).ok).toBe(false)
    expect(limpiarEntradas('plan').ok).toBe(false)
  })
})
