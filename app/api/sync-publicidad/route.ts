/** Sincroniza la publicidad, Meta + Google Ads (lib/publicidad/sincronizar.ts). La llama el cron de la VPS. */
import { sincronizarPublicidad } from '@/lib/publicidad/sincronizar'
import { rutaDeSync } from '@/lib/reales/ruta-sync'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export const POST = rutaDeSync('sync-publicidad', () => sincronizarPublicidad())
