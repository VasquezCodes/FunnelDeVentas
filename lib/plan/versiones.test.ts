import { describe, expect, it } from 'vitest'

import { calcularPlan, type EntradasDelPlan } from '@/lib/plan/calculo'
import { componerPlan, conHistorico, desdePropuesto } from '@/lib/plan/versiones'

import libro0926 from './calculo.0926.json'

// Empieza en septiembre de 2026.
const entradas = libro0926.entradas as EntradasDelPlan
const fila = (plan: ReturnType<typeof calcularPlan>, clave: string) => plan.filas.find((f) => f.clave === clave)!.valores
const mes = (anio: number, m: number) => ({ anio, mes: m })

describe('componerPlan', () => {
  const caras = { ...entradas, variables: { ...entradas.variables, CPM: entradas.variables.CPM * 2 } }
  const antes = calcularPlan(entradas)
  const despues = calcularPlan(caras)

  it('los meses anteriores al cambio se quedan con el plan de antes', () => {
    const plan = componerPlan([
      { desde: mes(2026, 9), entradas },
      { desde: mes(2026, 11), entradas: caras },
    ])
    const inversion = fila(plan, 'Publicidad_Inversion')
    expect(inversion.slice(0, 2)).toEqual(fila(antes, 'Publicidad_Inversion').slice(0, 2))
    expect(inversion.slice(2)).toEqual(fila(despues, 'Publicidad_Inversion').slice(2))
  })

  it('una versión guardada después con un mes anterior pisa a las de antes', () => {
    const plan = componerPlan([
      { desde: mes(2026, 11), entradas: caras },
      { desde: mes(2026, 9), entradas },
    ])
    expect(fila(plan, 'Publicidad_Inversion')).toEqual(fila(antes, 'Publicidad_Inversion'))
  })

  it('un mes que ninguna versión rige aún sale de la que lo tiene', () => {
    const plan = componerPlan([
      { desde: mes(2026, 9), entradas },
      { desde: mes(2026, 12), entradas: conHistorico(entradas) },
    ])
    expect(plan.meses[0]).toEqual(mes(2026, 1))
    expect(plan.meses).toHaveLength(entradas.meses.length + 8)
    // Septiembre lo sigue rigiendo la primera versión.
    expect(fila(plan, 'Ventas_FLECHA')[8]).toBe(entradas.meses[0].ventas)
  })
})

describe('conHistorico', () => {
  it('abre en blanco los meses desde enero de 2026', () => {
    const con = conHistorico(entradas)
    expect(con.mesInicial).toEqual(mes(2026, 1))
    expect(con.meses).toHaveLength(entradas.meses.length + 8)
    expect(con.meses[0].ventas).toBe(0)
    expect(con.meses[8]).toEqual(entradas.meses[0])
  })

  it('no toca unas entradas que ya empiezan en enero', () => {
    const con = conHistorico(entradas)
    expect(conHistorico(con)).toBe(con)
  })
})

describe('desdePropuesto', () => {
  const hoy = mes(2026, 12)

  it('sin cambios no propone nada', () => {
    expect(desdePropuesto(entradas, entradas, hoy)).toBeNull()
  })

  it('un cambio de ventas rige desde su mes', () => {
    const ahora = { ...entradas, meses: entradas.meses.map((m, k) => (k === 1 ? { ...m, ventas: m.ventas + 1 } : m)) }
    expect(desdePropuesto(entradas, ahora, hoy)).toEqual(mes(2026, 10))
  })

  it('un cambio de hipótesis rige desde el mes en curso', () => {
    const ahora = { ...entradas, variables: { ...entradas.variables, Churn: 0.2 } }
    expect(desdePropuesto(entradas, ahora, hoy)).toEqual(hoy)
  })

  it('rellenar el histórico propone su primer mes', () => {
    const con = conHistorico(entradas)
    const ahora = { ...con, meses: con.meses.map((m, k) => (k === 0 ? { ...m, ventas: 3 } : m)) }
    expect(desdePropuesto(entradas, ahora, hoy)).toEqual(mes(2026, 1))
    // Abrir el histórico sin teclear nada no es un cambio.
    expect(desdePropuesto(entradas, con, hoy)).toBeNull()
  })
})
