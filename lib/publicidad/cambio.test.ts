import { describe, expect, it } from 'vitest'

import { leerTipos } from '@/lib/publicidad/cambio'

describe('leerTipos', () => {
  it('devuelve fecha → euros por dólar', async () => {
    let url = ''
    const fetchFalso = async (u: string | URL | Request) => {
      url = String(u)
      return new Response(JSON.stringify({ rates: { '2026-01-02': { EUR: 0.85 }, '2026-01-05': { EUR: 0.86 } } }))
    }
    const tipos = await leerTipos('2026-01-01', '2026-01-05', { fetch: fetchFalso as typeof fetch })
    expect([...tipos]).toEqual([['2026-01-02', 0.85], ['2026-01-05', 0.86]])
    expect(url).toContain('2026-01-01..2026-01-05')
    expect(url).toContain('from=USD&to=EUR')
  })

  it('un 5xx lanza', async () => {
    const fetchFalso = async () => new Response('caído', { status: 503 })
    await expect(leerTipos('2026-01-01', '2026-01-05', { fetch: fetchFalso as typeof fetch })).rejects.toThrow(/503/)
  })
})
