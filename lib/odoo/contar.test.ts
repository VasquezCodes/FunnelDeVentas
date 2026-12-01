import { describe, expect, it } from 'vitest'

import { contarOdoo, type LineaOdoo } from '@/lib/odoo/contar'

const HOY = '2026-11-30'
const ingreso = (fecha: string, producto: string | null, importe: number, cuenta = '70500102'): LineaOdoo => ({
  fecha, cuenta, tipo: 'Servicios mensuales', departamento: null, producto, importe,
})
const gasto = (fecha: string, departamento: string | null, importe: number, tipo = 'Gastos Indirectos Captación'): LineaOdoo => ({
  fecha, cuenta: '62701001', tipo, departamento, producto: null, importe,
})

describe('contarOdoo', () => {
  it('reparte los ingresos por producto', () => {
    const { quincenas } = contarOdoo(
      [
        ingreso('2026-11-02', 'Mensualidad: Fijo (FLECHA)', 100),
        ingreso('2026-11-02', 'Mensualidad: Fijo (FLECHA +)', 10),
        ingreso('2026-11-03', 'Mensualidad: Fijo (ARCO)', 200),
        ingreso('2026-11-04', 'Setup (Flecha)', 300),
        ingreso('2026-11-04', 'Setup (Flecha +)', 30),
        ingreso('2026-11-05', 'Setup Completo', 400),
        ingreso('2026-11-06', 'Stripe: Auto-Recharge', 50),
        ingreso('2026-11-06', null, 5),
      ],
      HOY,
    )
    expect(quincenas['2026-11-Q1']).toMatchObject({
      'ingreso-flecha-recurrente': 110,
      'ingreso-arco-recurrente': 200,
      'ingreso-flecha-setup': 330,
      'ingreso-arco-setup': 400,
      'ingreso-otros': 55,
    })
  })

  it('solo cuentan como ingreso las cuentas 705', () => {
    const { quincenas } = contarOdoo([ingreso('2026-11-02', 'Setup (Flecha)', 999, '76800000')], HOY)
    expect(quincenas['2026-11-Q1']?.['ingreso-flecha-setup'] ?? 0).toBe(0)
  })

  it('el gasto de captación va al canal de su departamento, en positivo', () => {
    const { quincenas } = contarOdoo(
      [
        gasto('2026-11-20', 'Publicidad', -1000),
        gasto('2026-11-20', 'Prospección', -300),
        gasto('2026-11-21', 'Prospección', -50, 'Gastos Generales Captación'),
        gasto('2026-11-21', 'Contenido', -20),
        gasto('2026-11-22', 'Publicidad', -999, 'Captación de Talento'),
      ],
      HOY,
    )
    expect(quincenas['2026-11-Q2']).toMatchObject({
      'captacion.publicidad': 1000,
      'captacion.prospeccion': 350,
      'captacion.contenido': 20,
      'captacion.newsletter': 0,
      'captacion.referidos': 0,
    })
  })

  it('lo posterior a hoy no cuenta y el último dato es el último día hasta hoy', () => {
    const { quincenas, ultimoDato } = contarOdoo(
      [ingreso('2026-11-28', 'Setup (Flecha)', 1), ingreso('2026-12-01', 'Setup (Flecha)', 99)],
      HOY,
    )
    expect(Object.keys(quincenas)).toEqual(['2026-11-Q2'])
    expect(quincenas['2026-11-Q2']['ingreso-flecha-setup']).toBe(1)
    expect(ultimoDato).toBe('2026-11-28')
  })
})
