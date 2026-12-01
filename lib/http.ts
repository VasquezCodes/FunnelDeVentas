/** Lo común a leer las APIs externas (HighLevel, Meta): variables obligatorias y reintentos. */

export const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** La variable de entorno, o un error que dice qué falta y para qué. */
export function exigir(nombre: string, para: string): string {
  const valor = process.env[nombre]
  if (!valor) throw new Error(`Falta ${nombre}: sin ella no se puede leer ${para}.`)
  return valor
}

const INTENTOS = 5

/**
 * Repite los cortes de red, los 429 y los 5xx con espera creciente (1 s, 2 s, 4 s…). Devuelve la
 * última respuesta: la buena, una que no merece reintento o la del último
 * intento; decidir qué error dar es cosa de quien llama.
 */
export async function pedirConReintentos(
  pedir: () => Promise<Response>,
  esperar: (ms: number) => Promise<void>,
): Promise<Response> {
  for (let intento = 1; ; intento++) {
    // Un corte de red se reintenta como un 5xx; en el último intento se lanza tal cual.
    const respuesta = await pedir().catch((error: unknown) => {
      if (intento === INTENTOS) throw error
      return null
    })
    const reintentable = !respuesta || respuesta.status === 429 || respuesta.status >= 500
    if (respuesta && (respuesta.ok || !reintentable || intento === INTENTOS)) return respuesta
    await esperar(1000 * 2 ** (intento - 1))
  }
}
