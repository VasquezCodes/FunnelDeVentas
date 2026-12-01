/** Qué decir en el tablero sobre la última sincronización de una fuente (HighLevel; Meta + Google). */

export interface EstadoSync {
  ultimaOk: Date | null
  error: string | null
  /** AAAA-MM-DD del dato más reciente, si la fuente lo sabe. */
  ultimoDato: string | null
}

const UMBRAL_MIN = 60
/** Una fuente puede sincronizar bien y no traer nada nuevo (un script que se paró): más de esto, se avisa. */
const UMBRAL_DATO_DIAS = 2

export interface AvisoSync {
  nivel: 'ok' | 'incidencia'
  texto: string
  /** Cuánto hace de la última sincronización buena («6 min», «2 h»), o null si nunca la hubo. */
  hace: string | null
}

export function avisoDeSync(nombre: string, estado: EstadoSync, ahora: Date): AvisoSync {
  if (!estado.ultimaOk) {
    return { nivel: 'incidencia', hace: null, texto: `Todavía no hay datos de ${nombre}` + (estado.error ? `: ${estado.error}` : '') }
  }
  const minutos = Math.max(0, Math.round((ahora.getTime() - estado.ultimaOk.getTime()) / 60_000))
  const hace = minutos < 60 ? `${minutos} min` : `${Math.round(minutos / 60)} h`
  if (estado.error) {
    return { nivel: 'incidencia', hace, texto: `La última sincronización con ${nombre} falló (${estado.error}). Datos de hace ${hace}` }
  }
  if (minutos > UMBRAL_MIN) return { nivel: 'incidencia', hace, texto: `Datos de ${nombre} de hace ${hace}: la sincronización lleva parada` }
  if (estado.ultimoDato) {
    const dias = (Date.parse(ahora.toISOString().slice(0, 10)) - Date.parse(estado.ultimoDato)) / 86_400_000
    if (dias > UMBRAL_DATO_DIAS) {
      const [, mes, dia] = estado.ultimoDato.split('-')
      return { nivel: 'incidencia', hace, texto: `Los datos de ${nombre} no se actualizan desde el ${dia}/${mes}` }
    }
  }
  return { nivel: 'ok', hace, texto: `Datos de ${nombre} de hace ${hace}` }
}
