/** Las fuentes de las que llegan reales sin teclearlos. Sin imports de servidor: también la usa la captura. */

import { INDICADORES_CRM } from '@/lib/crm/embudo'
import { INDICADORES_ODOO } from '@/lib/odoo/contar'
import { INDICADORES_PUBLICIDAD } from '@/lib/publicidad/indicadores'

export type Fuente = 'ghl' | 'publicidad' | 'odoo'

export interface DefFuente {
  clave: Fuente
  /** Cómo se nombra en los avisos: «Datos de <nombre> de hace…». */
  nombre: string
  /** Dónde guarda su sincronización las quincenas que cuenta. */
  tabla: string
  /** La marca corta junto a la cifra, en la captura. */
  marca: string
  /** Los indicadores que manda: ni se teclean ni se recalculan. */
  ids: ReadonlySet<string>
}

export const FUENTES: readonly DefFuente[] = [
  { clave: 'ghl', nombre: 'HighLevel', tabla: 'quincenas_crm', marca: 'CRM', ids: INDICADORES_CRM },
  { clave: 'publicidad', nombre: 'Meta + Google', tabla: 'quincenas_publicidad', marca: 'Ads', ids: INDICADORES_PUBLICIDAD },
  { clave: 'odoo', nombre: 'Odoo', tabla: 'quincenas_odoo', marca: 'Odoo', ids: INDICADORES_ODOO },
]

export const IDS_CON_FUENTE: ReadonlySet<string> = new Set(FUENTES.flatMap((f) => [...f.ids]))

export const fuenteDe = (indicadorId: string): DefFuente | undefined => FUENTES.find((f) => f.ids.has(indicadorId))
