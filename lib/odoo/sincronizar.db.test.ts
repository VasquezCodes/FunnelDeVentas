import { beforeEach, describe, expect, it } from 'vitest'

import { migrar, sql } from '@/lib/db'
import { sincronizarOdoo } from '@/lib/odoo/sincronizar'
import { leerEstadoSync, leerQuincenas } from '@/lib/reales/almacen'

beforeEach(async () => {
  await migrar()
  await sql()`truncate quincenas_odoo`
  await sql()`update sync_estado set ultima_ok = null, ultimo_intento = null, error = null, ultimo_dato = null`
})

describe('sincronizarOdoo', () => {
  it('guarda ingresos y captación, y el tablero los lee', async () => {
    const leer = async () => [
      { fecha: '2026-11-20', cuenta: '70500102', tipo: 'Servicios mensuales', departamento: null, producto: 'Setup (Flecha)', importe: 500 },
      { fecha: '2026-11-21', cuenta: '62701001', tipo: 'Gastos Indirectos Captación', departamento: 'Publicidad', producto: null, importe: -80 },
    ]
    const r = await sincronizarOdoo({ leer, hoy: '2026-11-30' })
    expect(r.quincenas).toBe(1)
    const estado = await leerEstadoSync('odoo')
    expect(estado.error).toBeNull()
    expect(estado.ultimoDato).toBe('2026-11-21')
    const quincenas = await leerQuincenas()
    expect(quincenas['2026-11-Q2']).toMatchObject({ 'ingreso-flecha-setup': 500, 'captacion.publicidad': 80 })
  })

  it('si Odoo falla, no toca lo guardado y deja el error', async () => {
    await sql()`insert into quincenas_odoo (id, valores) values ('2026-11-Q1', '{"ingreso-otros": 7}')`
    await expect(sincronizarOdoo({ leer: async () => { throw new Error('Odoo no responde') } })).rejects.toThrow()
    expect((await sql()<{ id: string }[]>`select id from quincenas_odoo`).map((f) => f.id)).toEqual(['2026-11-Q1'])
    expect((await leerEstadoSync('odoo')).error).toContain('Odoo no responde')
  })
})
