/** Levanta un Postgres desechable para `npm run test:db` y lo tira al acabar. */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { arrancar } from '../scripts/pg-embebido.mjs'

export default async function () {
  const base = mkdtempSync(join(tmpdir(), 'funnel-pg-'))
  const directorio = join(base, 'datos')
  const pg = await arrancar({ directorio, puerto: 5434, persistente: false })
  process.env.DATABASE_URL = 'postgres://funnel:funnel@127.0.0.1:5434/funnel'
  return async () => {
    await pg.stop()
    rmSync(base, { recursive: true, force: true })
  }
}
