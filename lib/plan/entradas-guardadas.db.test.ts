import { beforeEach, describe, expect, it } from 'vitest'

import { migrar, sql } from '@/lib/db'
import type { EntradasDelPlan } from '@/lib/plan/calculo'
import { entradasVigentes, guardarVersion, leerVersiones } from '@/lib/plan/entradas-guardadas'

import libro0926 from './calculo.0926.json'

const entradas = libro0926.entradas as EntradasDelPlan

beforeEach(async () => {
  await migrar()
  await sql()`truncate configuracion`
})

describe('versiones del plan en Postgres', () => {
  it('cada guardado añade una versión con su mes de inicio', async () => {
    await guardarVersion(entradas, entradas.mesInicial)
    const otras = { ...entradas, meses: entradas.meses.slice(0, 3) }
    await guardarVersion(otras, { anio: 2026, mes: 10 })

    const versiones = await leerVersiones()
    expect(versiones?.map((v) => v.desde)).toEqual([entradas.mesInicial, { anio: 2026, mes: 10 }])

    const vigentes = await entradasVigentes()
    expect(vigentes.procedencia.tipo).toBe('guardadas')
    // Lo que se edita es la última, con el histórico abierto desde enero.
    expect(vigentes.entradas.mesInicial).toEqual({ anio: 2026, mes: 1 })
    expect(vigentes.entradas.meses.slice(-3)).toEqual(otras.meses)
  })

  it('unas entradas sueltas de antes cuentan como una versión desde su primer mes', async () => {
    // De antes de los gastos de captación: sin sus hipótesis.
    const { SDRO_Fijo, ...sinGastos } = entradas.variables
    const deAntes = { ...entradas, variables: sinGastos }
    await sql()`insert into configuracion (clave, valor) values ('entradas-del-plan', ${sql().json(deAntes as never)})`
    const versiones = await leerVersiones()
    expect(versiones?.map((v) => v.desde)).toEqual([entradas.mesInicial])
    expect(versiones?.[0].entradas.variables.SDRO_Fijo).toBe(SDRO_Fijo)
  })

  it('con algo guardado que no vale, lo dice en vez de calcular con ello', async () => {
    await sql()`insert into configuracion (clave, valor) values ('entradas-del-plan', ${sql().json({ meses: [] })})`
    await expect(entradasVigentes()).rejects.toThrow(/no se pueden leer/)
  })
})
