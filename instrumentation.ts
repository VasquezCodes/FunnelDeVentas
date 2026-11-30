/**
 * Al arrancar el servidor se aplican las migraciones pendientes. Si fallan,
 * el servidor no arranca: mejor caído y con el motivo en el log que sirviendo
 * contra una base a medias. En la VPS eso deja la app sin sanar y
 * `publicar.sh` vuelve a la versión anterior.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { migrar } = await import('@/lib/db')
  await migrar()
}
