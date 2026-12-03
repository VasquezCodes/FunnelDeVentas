import { describe, expect, it } from 'vitest'

import { calcularPlan } from '@/lib/plan/calculo'

// Las entradas del libro «Plan de Negocio 0926» y las cifras que guarda su
// hoja «Plan de Ventas» (las calculó Excel, no este código). Se regenera con
// scripts/validar-plan.mts. Sus hipótesis de gastos son las del 0426: el 0926
// se validó antes de que el plan calculara los gastos.
import libro0926 from './calculo.0926.json'
// Del 0426 solo los gastos de captación: el resto de su hoja es de antes del
// reparto de discoveries por canal.
import libro0426 from './gastos.0426.json'

const comparar = (filas: ReturnType<typeof calcularPlan>['filas'], esperado: Record<string, number[]>) => {
  for (const { clave, etiqueta, valores } of filas) {
    const id = clave ?? etiqueta
    if (!esperado[id]) continue
    valores.forEach((valor, k) => expect(valor, `${id}, mes ${k}`).toBeCloseTo(esperado[id][k], 6))
  }
}

describe('calcularPlan', () => {
  it('da las mismas cifras que la hoja «Plan de Ventas» del libro 0926', () => {
    const { meses, filas } = calcularPlan(libro0926.entradas)

    expect(meses).toHaveLength(28)
    expect(meses[0]).toEqual({ anio: 2026, mes: 9 })
    expect(meses.at(-1)).toEqual({ anio: 2028, mes: 12 })

    // Las filas del libro, en su orden; los gastos van detrás.
    const esperado: Record<string, number[]> = libro0926.esperado
    expect(filas.map((f) => f.clave ?? f.etiqueta).slice(0, Object.keys(esperado).length)).toEqual(Object.keys(esperado))
    comparar(filas, esperado)
  })

  it('da los mismos gastos de captación que el libro 0426', () => {
    const { filas } = calcularPlan(libro0426.entradas)
    const esperado: Record<string, number[]> = libro0426.esperado
    expect(filas.slice(-6).map((f) => f.clave ?? f.etiqueta)).toEqual(Object.keys(esperado))
    comparar(filas, esperado)
  })
})
