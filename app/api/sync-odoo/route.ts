/** Sincroniza ingresos y gasto de captación desde Odoo (lib/odoo/sincronizar.ts). La llama el cron de la VPS. */
import { sincronizarOdoo } from '@/lib/odoo/sincronizar'
import { rutaDeSync } from '@/lib/reales/ruta-sync'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

export const POST = rutaDeSync('sync-odoo', () => sincronizarOdoo())
