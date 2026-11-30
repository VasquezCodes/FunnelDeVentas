import { beforeEach, describe, expect, it } from 'vitest'

import { migrar, sql } from '@/lib/db'
import {
  estadoDeQuincenas,
  guardarEnlace,
  guardarQuincenas,
  leerEnlaceGuardado,
  leerQuincenas,
} from '@/lib/reales/almacen'

beforeEach(async () => {
  await migrar()
  await sql()`truncate quincenas, quincenas_crm, quincenas_publicidad, configuracion`
})

describe('quincenas en Postgres', () => {
  it('guarda y lee quincenas', async () => {
    await guardarQuincenas({ '2026-09-Q1': { 'prospeccion-contactos': 12 } })
    expect(await leerQuincenas()).toEqual({ '2026-09-Q1': { 'prospeccion-contactos': 12 } })
  })

  it('reemplaza, no fusiona', async () => {
    await guardarQuincenas({ '2026-09-Q1': { a: 1, b: 2 } })
    await guardarQuincenas({ '2026-09-Q1': { a: 1 } })
    expect(await leerQuincenas()).toEqual({ '2026-09-Q1': { a: 1 } })
  })

  it('todas o ninguna', async () => {
    await expect(
      guardarQuincenas({ '2026-09-Q1': { a: 1 }, '2026-09-Q2': { 'a\u0000': 1 } }),
    ).rejects.toThrow()
    expect(await leerQuincenas()).toEqual({})
  })

  it('ignora valores no finitos', async () => {
    await sql()`insert into quincenas (id, valores) values ('2026-09-Q1', ${sql().json({ x: '7', y: null, z: 3 })})`
    expect(await leerQuincenas()).toEqual({ '2026-09-Q1': { z: 3 } })
  })
})

describe('mezcla con el CRM', () => {
  it('en lo suyo manda el CRM; en lo demás, lo tecleado aunque el CRM traiga algo', async () => {
    await guardarQuincenas({ '2026-11-Q1': { discoveries: 99, 'prospeccion-contactos': 1200 } })
    await sql()`insert into quincenas_crm (id, valores) values ('2026-11-Q1', ${sql().json({ discoveries: 12, 'prospeccion-contactos': 5 })})`
    expect(await leerQuincenas()).toEqual({ '2026-11-Q1': { discoveries: 12, 'prospeccion-contactos': 1200 } })
  })

  it('en lo suyo manda la publicidad; lo que traiga de más se ignora', async () => {
    await guardarQuincenas({ '2026-11-Q1': { 'publicidad-inversion': 1200, 'prospeccion-contactos': 7 } })
    await sql()`insert into quincenas_publicidad (id, valores) values ('2026-11-Q1', ${sql().json({ 'publicidad-inversion': 5, 'prospeccion-contactos': 99 })})`
    expect(await leerQuincenas()).toEqual({ '2026-11-Q1': { 'publicidad-inversion': 5, 'prospeccion-contactos': 7 } })
  })
})

describe('enlace del plan', () => {
  it('es null en una base vacía y cambia de versión en cada guardado', async () => {
    expect(await leerEnlaceGuardado()).toBeNull()
    await guardarEnlace('https://ejemplo/plan.xlsx')
    const primero = await leerEnlaceGuardado()
    expect(primero?.url).toBe('https://ejemplo/plan.xlsx')
    await new Promise((r) => setTimeout(r, 5))
    await guardarEnlace('https://ejemplo/plan.xlsx')
    expect((await leerEnlaceGuardado())?.version).not.toBe(primero?.version)
  })
})

describe('estadoDeQuincenas', () => {
  it('no lanza si la base no responde', async () => {
    const original = process.env.DATABASE_URL
    process.env.DATABASE_URL = 'postgres://funnel:funnel@127.0.0.1:1/funnel'
    try {
      const { cerrarConexion } = await import('@/lib/db')
      await cerrarConexion()
      const estado = await estadoDeQuincenas()
      expect(estado.quincenas).toEqual({})
      expect(estado.error).toEqual(expect.any(String))
    } finally {
      process.env.DATABASE_URL = original
      const { cerrarConexion } = await import('@/lib/db')
      await cerrarConexion()
    }
  })
})
