import { beforeEach, describe, expect, it } from 'vitest'

import { migrar, sql } from '@/lib/db'
import { entradasVigentes, guardarEntradas } from '@/lib/plan/entradas-guardadas'

import libro0926 from './calculo.0926.json'

const { entradas } = libro0926

beforeEach(async () => {
  await migrar()
  await sql()`truncate configuracion`
})

describe('entradas del plan en Postgres', () => {
  it('lo que se guarda es lo que se usa', async () => {
    await guardarEntradas(entradas)
    const vigentes = await entradasVigentes()
    expect(vigentes.entradas).toEqual(entradas)
    expect(vigentes.procedencia.tipo).toBe('guardadas')
  })

  it('guardar otra vez reemplaza lo anterior', async () => {
    await guardarEntradas(entradas)
    const otras = { ...entradas, meses: entradas.meses.slice(0, 3) }
    await guardarEntradas(otras)
    expect((await entradasVigentes()).entradas).toEqual(otras)
  })

  it('con unas entradas guardadas que no valen, lo dice en vez de calcular con ellas', async () => {
    await sql()`insert into configuracion (clave, valor) values ('entradas-del-plan', ${sql().json({ meses: [] })})`
    await expect(entradasVigentes()).rejects.toThrow(/no se pueden leer/)
  })
})
