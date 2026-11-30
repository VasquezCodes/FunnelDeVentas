/**
 * Un Postgres real sin Docker, para desarrollo y para los tests de la base.
 * En la VPS la base es el contenedor postgres:18-alpine; aquí, el mismo
 * Postgres 18 con los binarios de `embedded-postgres`.
 *
 *   node scripts/pg-embebido.mjs        → base de desarrollo en :5433 (.pgdata/)
 */
import EmbeddedPostgres from 'embedded-postgres'
import { existsSync } from 'node:fs'

export async function arrancar({ directorio, puerto, persistente }) {
  const pg = new EmbeddedPostgres({
    databaseDir: directorio,
    user: 'funnel',
    password: 'funnel',
    port: puerto,
    persistent: persistente,
    onLog: () => {},
  })
  const nueva = !existsSync(directorio)
  if (nueva) await pg.initialise()
  await pg.start()
  if (nueva) await pg.createDatabase('funnel')
  return pg
}

if (process.argv[1]?.endsWith('pg-embebido.mjs')) {
  const pg = await arrancar({ directorio: '.pgdata', puerto: 5433, persistente: true })
  console.log('Postgres de desarrollo en postgres://funnel:funnel@127.0.0.1:5433/funnel (Ctrl+C para parar)')
  const parar = async () => { await pg.stop(); process.exit(0) }
  process.on('SIGINT', parar)
  process.on('SIGTERM', parar)
}
