import { beforeEach, describe, expect, it } from 'vitest'

import { migrar, sql } from '@/lib/db'
import { sincronizarPublicidad } from '@/lib/publicidad/sincronizar'
import type { LecturaPublicidad } from '@/lib/publicidad/tipos'
import { leerEstadoSync } from '@/lib/reales/almacen'

beforeEach(async () => {
  await migrar()
  await sql()`truncate quincenas_publicidad`
  await sql()`update sync_estado set ultima_ok = null, ultimo_intento = null, error = null, ultimo_dato = null`
})

const lectura: LecturaPublicidad = {
  meta: [{ fecha: '2026-11-20', usd: 10, impresiones: 100, clics: 4 }],
  google: [{ fecha: '2026-11-19', usd: 20, impresiones: 50, clics: 1 }],
  tipos: new Map([['2026-11-19', 0.9], ['2026-11-20', 0.9]]),
  facturas: [],
}

describe('sincronizarPublicidad', () => {
  it('guarda las quincenas y la fecha del último dato, sin tocar la fila de HighLevel', async () => {
    await sql()`update sync_estado set error = 'x' where fuente = 'ghl'`
    const r = await sincronizarPublicidad({ leer: async () => lectura, hoy: '2026-11-30' })
    expect(r.quincenas).toBe(1)
    const [fila] = await sql()<{ id: string; valores: Record<string, number> }[]>`select id, valores from quincenas_publicidad`
    expect(fila.id).toBe('2026-11-Q2')
    expect(fila.valores['publicidad-inversion']).toBeCloseTo(27)
    const estado = await leerEstadoSync('publicidad')
    expect(estado.ultimaOk).not.toBeNull()
    expect(estado.error).toBeNull()
    expect(estado.ultimoDato).toBe('2026-11-19')
    expect((await leerEstadoSync('ghl')).error).toBe('x')
  })

  it('si la lectura falla, conserva lo que había y guarda el error', async () => {
    await sql()`insert into quincenas_publicidad (id, valores) values ('2026-11-Q1', '{"publicidad-clicks": 4}')`
    const falla = async () => { throw new Error('La hoja de Google Ads no está compartida por enlace') }
    await expect(sincronizarPublicidad({ leer: falla })).rejects.toThrow()
    const filas = await sql()<{ id: string }[]>`select id from quincenas_publicidad`
    expect(filas.map((f) => f.id)).toEqual(['2026-11-Q1'])
    expect((await leerEstadoSync('publicidad')).error).toContain('compartida')
  })
})
