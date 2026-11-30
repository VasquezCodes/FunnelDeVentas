/** Qué decir en el tablero sobre la última sincronización con HighLevel. */

export interface EstadoSync {
  ultimaOk: Date | null
  error: string | null
}

const UMBRAL_MIN = 60

export function avisoDeSync(estado: EstadoSync, ahora: Date): { nivel: 'ok' | 'incidencia'; texto: string } {
  if (!estado.ultimaOk) {
    return { nivel: 'incidencia', texto: 'Todavía no hay datos de HighLevel' + (estado.error ? `: ${estado.error}` : '') }
  }
  const minutos = Math.max(0, Math.round((ahora.getTime() - estado.ultimaOk.getTime()) / 60_000))
  const hace = minutos < 60 ? `${minutos} min` : `${Math.round(minutos / 60)} h`
  if (estado.error) {
    return { nivel: 'incidencia', texto: `La última sincronización con HighLevel falló (${estado.error}). Datos de hace ${hace}` }
  }
  if (minutos > UMBRAL_MIN) return { nivel: 'incidencia', texto: `Datos de HighLevel de hace ${hace}: la sincronización lleva parada` }
  return { nivel: 'ok', texto: `Datos de HighLevel de hace ${hace}` }
}
