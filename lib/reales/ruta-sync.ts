/**
 * El manejador de una ruta de sincronización: la llama el cron de la VPS cada
 * 10 minutos con `Authorization: Bearer $SYNC_SECRETO`. 401 sin la clave, 500
 * con el motivo si la sincronización falla.
 */

import { claveValida } from '@/lib/reales/clave'

export function rutaDeSync(etiqueta: string, sincronizar: () => Promise<object>) {
  return async function POST(request: Request) {
    const recibida = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '')
    if (!claveValida(recibida, process.env.SYNC_SECRETO)) {
      return Response.json({ ok: false }, { status: 401 })
    }
    try {
      return Response.json({ ok: true, ...(await sincronizar()) })
    } catch (error) {
      console.error(`[${etiqueta}]`, error)
      return Response.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 500 })
    }
  }
}
