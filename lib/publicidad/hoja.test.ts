import { describe, expect, it } from 'vitest'

import { leerHoja } from '@/lib/publicidad/hoja'

process.env.GOOGLE_SHEET_ID = 'hoja'
const CABECERA = '"fecha","campaign_id","campana","tipo","moneda","coste","impresiones","clics","conversiones"'
const csv = (...filas: string[]) =>
  new Response([CABECERA, ...filas].join('\n'), { status: 200, headers: { 'content-type': 'text/csv; charset=utf-8' } })
const leer = (r: Response) => leerHoja({ fetch: (async () => r) as typeof fetch })

describe('leerHoja', () => {
  it('suma las campañas del mismo día y lee la coma decimal', async () => {
    const dias = await leer(
      csv(
        '"2026-01-01","1","Búsquedas, generales","SEARCH","USD","14,700162","700","27","8"',
        '"2026-01-01","2","PMAX","PMAX","USD","1,3","300","3","0"',
        '"2026-01-02","1","Búsquedas, generales","SEARCH","USD","2","10","1","0"',
      ),
    )
    expect(dias).toHaveLength(2)
    expect(dias[0].fecha).toBe('2026-01-01')
    expect(dias[0].usd).toBeCloseTo(16.000162)
    expect(dias[0]).toMatchObject({ impresiones: 1000, clics: 30 })
  })

  it('una cabecera distinta lanza', async () => {
    const r = new Response('"fecha","coste"\n"2026-01-01","1"', { headers: { 'content-type': 'text/csv' } })
    await expect(leer(r)).rejects.toThrow(/cabecera/)
  })

  it('una fila en otra moneda lanza', async () => {
    await expect(leer(csv('"2026-01-01","1","X","SEARCH","EUR","1","1","1","0"'))).rejects.toThrow(/EUR/)
  })

  it('si Google devuelve una página en vez del CSV, la hoja no está compartida', async () => {
    const r = new Response('<html>Iniciar sesión</html>', { status: 200, headers: { 'content-type': 'text/html' } })
    await expect(leer(r)).rejects.toThrow(/no está compartida por enlace/)
  })
})

describe('leerHoja sin datos fiables', () => {
  it('una hoja con solo la cabecera es un error, no un gasto 0', async () => {
    await expect(leer(csv())).rejects.toThrow(/no trae ninguna fila/)
  })

  it('una celda vacía es un error, no un 0', async () => {
    await expect(leer(csv('"2026-01-01","1","X","SEARCH","USD","","10","1","0"'))).rejects.toThrow(/no se entiende/)
  })
})
