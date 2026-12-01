/** Lo que se teclea en una casilla numérica del plan, leído como número. */

/**
 * Texto de la casilla → número. null para el vacío y el separador suelto.
 * Se acepta la coma decimal porque es la que trae el teclado en español.
 */
export function aNumero(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.')
  if (limpio === '' || limpio === '.') return null
  const valor = Number(limpio)
  return Number.isFinite(valor) && valor >= 0 ? valor : null
}
