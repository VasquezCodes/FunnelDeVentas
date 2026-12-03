import { describe, expect, it } from 'vitest'

import { calcularPlan } from '@/lib/plan/calculo'
import type { HojaDelPlan } from '@/lib/plan/excel'
import { planPropio } from '@/lib/plan/propio'

import libro0926 from './calculo.0926.json'

const { entradas, esperado } = libro0926

// Un libro que empieza un mes antes que el plan (agosto de 2026) y trae
// cifras que no son las del plan.
const hojaDelLibro: HojaDelPlan = {
  meses: [
    { anio: 2026, mes: 8 },
    { anio: 2026, mes: 9 },
    { anio: 2026, mes: 10 },
  ],
  filas: [
    { clave: 'Ventas_FLECHA', etiqueta: 'Setup (Ventas FLECHA)', valores: [99, 99, 99] },
    { etiqueta: 'TOTAL GASTOS DE CAPTACIÓN', valores: [7000, 8642, 9222] },
  ],
}

describe('planPropio', () => {
  const plan = planPropio([{ desde: entradas.mesInicial, entradas }], hojaDelLibro)
  const meta = (indicadorId: string, periodoId: string) =>
    plan.metas.find((m) => m.indicadorId === indicadorId && m.periodoId === periodoId)?.valor

  it('los meses son los de las entradas, no los del libro', () => {
    expect(plan.periodos[0].id).toBe('2026-09')
    expect(plan.periodos).toHaveLength(entradas.meses.length)
  })

  it('lo que el plan calcula sale del cálculo, aunque el libro diga otra cosa', () => {
    expect(meta('ventas', '2026-09')).toBe(esperado.Ventas_FLECHA[0])
    expect(meta('ingreso-total', '2026-10')).toBeCloseTo(esperado.Ingresos[1], 6)
  })

  it('los gastos de captación también salen del cálculo', () => {
    const total = calcularPlan(entradas).filas.find((f) => f.etiqueta === 'TOTAL GASTOS DE CAPTACIÓN')!.valores
    expect(meta('captacion-total', '2026-09')).toBeCloseTo(total[0], 6)
    expect(meta('captacion-total', '2026-09')).not.toBe(8642)
  })

  it('las tasas son las de las entradas', () => {
    expect(plan.tasas.find((t) => t.id === 'propuestas>ventas')?.plan).toBe(entradas.variables.CVR_Cierre)
  })
})
