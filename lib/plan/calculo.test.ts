import { describe, expect, it } from 'vitest'

import { calcularPlan } from '@/lib/plan/calculo'

// Las entradas del libro «Plan de Negocio 0926» y las cifras que guarda su
// hoja «Plan de Ventas» (las calculó Excel, no este código). Se regenera con
// scripts/validar-plan.mts.
import libro0926 from './calculo.0926.json'

describe('calcularPlan', () => {
  it('da las mismas cifras que la hoja «Plan de Ventas» del libro 0926', () => {
    const { meses, filas } = calcularPlan(libro0926.entradas)

    expect(meses).toHaveLength(28)
    expect(meses[0]).toEqual({ anio: 2026, mes: 9 })
    expect(meses.at(-1)).toEqual({ anio: 2028, mes: 12 })

    const esperado: Record<string, number[]> = libro0926.esperado
    expect(filas.map((f) => f.clave ?? f.etiqueta)).toEqual(Object.keys(esperado))
    for (const { clave, etiqueta, valores } of filas) {
      const id = clave ?? etiqueta
      valores.forEach((valor, k) => expect(valor, `${id}, mes ${k}`).toBeCloseTo(esperado[id][k], 6))
    }
  })
})
