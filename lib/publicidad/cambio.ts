/** Tipos de cambio USD→EUR del BCE, día a día (vía api.frankfurter.app, como el artefacto). */

export async function leerTipos(
  desde: string,
  hasta: string,
  opciones: { fetch?: typeof fetch } = {},
): Promise<Map<string, number>> {
  const pedir = opciones.fetch ?? fetch
  const respuesta = await pedir(`https://api.frankfurter.app/${desde}..${hasta}?from=USD&to=EUR`)
  if (!respuesta.ok) throw new Error(`El servicio de tipos de cambio respondió ${respuesta.status}.`)
  const cuerpo = (await respuesta.json()) as { rates: Record<string, { EUR: number }> }
  return new Map(Object.entries(cuerpo.rates).map(([fecha, { EUR }]) => [fecha, EUR]))
}
