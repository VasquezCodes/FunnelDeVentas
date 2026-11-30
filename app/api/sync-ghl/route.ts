/**
 * Lanza una sincronización con HighLevel. La llama el cron de la VPS cada
 * 10 minutos, con `Authorization: Bearer $SYNC_SECRETO`.
 */
import { sincronizar } from '@/lib/crm/sincronizar'
import { claveValida } from '@/lib/reales/clave'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function POST(request: Request) {
  const recibida = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '')
  if (!claveValida(recibida, process.env.SYNC_SECRETO)) {
    return Response.json({ ok: false }, { status: 401 })
  }
  try {
    return Response.json({ ok: true, ...(await sincronizar()) })
  } catch (error) {
    console.error('[sync-ghl]', error)
    return Response.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 500 })
  }
}
