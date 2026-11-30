/**
 * Healthcheck del contenedor: sano solo si la base responde. `publicar.sh`
 * espera a que lo esté antes de dar la versión por buena.
 */
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    await sql()`select 1`
    return Response.json({ ok: true })
  } catch (error) {
    console.error('[salud] La base no responde:', error)
    return Response.json({ ok: false }, { status: 503 })
  }
}
