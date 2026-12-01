import { describe, expect, it } from 'vitest'

import { contarPublicidad } from '@/lib/publicidad/contar'
import type { DiaAds } from '@/lib/publicidad/tipos'

const dia = (fecha: string, usd: number, impresiones = 0, clics = 0): DiaAds => ({ fecha, usd, impresiones, clics })
const tipos = (pares: [string, number][]) => new Map(pares)
const HOY = '2026-11-30'

describe('contarPublicidad', () => {
  it('suma Meta y Google en euros, con el tipo del día', () => {
    const { quincenas } = contarPublicidad(
      { meta: [dia('2026-11-03', 10, 100, 5)], google: [dia('2026-11-03', 20, 50, 2)], tipos: tipos([['2026-11-03', 0.9]]), facturas: [] },
      HOY,
    )
    expect(quincenas['2026-11-Q1']['publicidad-inversion']).toBeCloseTo(27)
    expect(quincenas['2026-11-Q1']['publicidad-impresiones']).toBe(150)
    expect(quincenas['2026-11-Q1']['publicidad-clicks']).toBe(7)
  })

  it('un sábado sin tipo usa el del último día hábil', () => {
    const { quincenas } = contarPublicidad(
      { meta: [dia('2026-11-07', 10)], google: [], tipos: tipos([['2026-11-06', 0.8], ['2026-11-09', 0.95]]), facturas: [] },
      HOY,
    )
    expect(quincenas['2026-11-Q1']['publicidad-inversion']).toBeCloseTo(8)
  })

  it('un día sin ningún tipo anterior lanza', () => {
    expect(() =>
      contarPublicidad({ meta: [dia('2026-01-01', 10)], google: [], tipos: tipos([['2026-01-02', 0.85]]), facturas: [] }, HOY),
    ).toThrow(/2026-01-01/)
  })

  it('las quincenas sin datos salen con 0 hasta la de hoy, y lo posterior a hoy no cuenta', () => {
    const { quincenas } = contarPublicidad(
      { meta: [dia('2026-10-20', 10), dia('2026-12-02', 99)], google: [], tipos: tipos([['2026-10-20', 1], ['2026-12-02', 1]]), facturas: [] },
      HOY,
    )
    expect(Object.keys(quincenas)).toEqual(['2026-10-Q2', '2026-11-Q1', '2026-11-Q2'])
    expect(quincenas['2026-11-Q2']).toEqual({ 'publicidad-inversion': 0, 'publicidad-impresiones': 0, 'publicidad-clicks': 0 })
  })

  it('ultimoDato es la fecha más reciente de la fuente que va más atrasada', () => {
    const t = tipos([['2026-11-27', 1]])
    expect(contarPublicidad({ meta: [dia('2026-11-29', 1)], google: [dia('2026-11-28', 1)], tipos: t, facturas: [] }, HOY).ultimoDato).toBe('2026-11-28')
    expect(contarPublicidad({ meta: [dia('2026-11-29', 1)], google: [], tipos: t, facturas: [] }, HOY).ultimoDato).toBeNull()
  })
})

describe('contarPublicidad con facturas de Odoo', () => {
  const t = tipos([['2026-10-01', 1], ['2026-11-01', 1]])
  const factura = (mes: string, plataforma: 'meta' | 'google', eur: number) => ({ mes, plataforma, eur })

  it('un mes que Google ya facturó vale lo pagado, repartido entre sus quincenas como el gasto de las plataformas', () => {
    const { quincenas } = contarPublicidad(
      {
        meta: [dia('2026-10-05', 100), dia('2026-10-20', 300)],
        google: [dia('2026-10-05', 100)],
        tipos: t,
        facturas: [factura('2026-10', 'meta', 450), factura('2026-10', 'google', 150)],
      },
      HOY,
    )
    expect(quincenas['2026-10-Q1']['publicidad-inversion']).toBeCloseTo(240)
    expect(quincenas['2026-10-Q2']['publicidad-inversion']).toBeCloseTo(360)
  })

  it('un mes sin la factura de Google sigue con lo de las plataformas', () => {
    const { quincenas } = contarPublicidad(
      { meta: [dia('2026-11-05', 100)], google: [], tipos: t, facturas: [factura('2026-11', 'meta', 999)] },
      HOY,
    )
    expect(quincenas['2026-11-Q1']['publicidad-inversion']).toBeCloseTo(100)
  })
})

describe('contarPublicidad sin tipos', () => {
  it('sin ningún tipo de cambio lanza, no se queda buscando', () => {
    expect(() => contarPublicidad({ meta: [dia('2026-11-03', 10)], google: [], tipos: new Map(), facturas: [] }, HOY)).toThrow(/2026-11-03/)
  }, 2000)
})
