/** Sincroniza HighLevel (lib/crm/sincronizar.ts). La llama el cron de la VPS. */
import { sincronizar } from '@/lib/crm/sincronizar'
import { rutaDeSync } from '@/lib/reales/ruta-sync'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export const POST = rutaDeSync('sync-ghl', () => sincronizar())
