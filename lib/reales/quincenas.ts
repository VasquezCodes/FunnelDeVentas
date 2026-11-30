/** Contar por quincenas (UTC, días 1–15 = Q1), común al embudo y a la publicidad. */

import type { ValoresPorQuincena } from '@/lib/reales/mes'

/** '2026-11-16T…' → '2026-11-Q2'. */
export function quincenaDe(ms: number): string {
  const iso = new Date(ms).toISOString()
  return `${iso.slice(0, 7)}-${Number(iso.slice(8, 10)) <= 15 ? 'Q1' : 'Q2'}`
}

/** Todas las quincenas desde la primera con datos hasta la de hoy, con todos los `ids` y 0 donde no hubo nada. */
export function rellenar(conteo: Map<string, Map<string, number>>, ids: readonly string[], hoy: string): ValoresPorQuincena {
  const salida: ValoresPorQuincena = {}
  const primera = [...conteo.keys()].sort()[0]
  if (!primera) return salida
  const ultima = quincenaDe(Date.parse(`${hoy}T00:00:00Z`))

  let [anio, mes] = primera.split('-').map(Number)
  let q = primera.endsWith('Q1') ? 1 : 2
  for (;;) {
    const id = `${anio}-${String(mes).padStart(2, '0')}-Q${q}`
    const fila = conteo.get(id)
    salida[id] = Object.fromEntries(ids.map((i) => [i, fila?.get(i) ?? 0]))
    if (id === ultima) return salida
    if (q === 1) q = 2
    else {
      q = 1
      mes += 1
      if (mes === 13) {
        mes = 1
        anio += 1
      }
    }
  }
}
