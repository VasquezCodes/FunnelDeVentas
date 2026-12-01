/**
 * Lectura de Odoo, en solo lectura: la vista `bi.facturas_completas` con el
 * rol `funnel_lectura`, por la red `odoo-lectura` de la VPS
 * (despliegue/conectar-odoo.sh).
 */

import postgres from 'postgres'

import { exigir } from '@/lib/http'
import type { LineaOdoo } from '@/lib/odoo/contar'

export async function leerOdoo(desde: string): Promise<LineaOdoo[]> {
  const url = new URL(exigir('ODOO_URL', 'Odoo'))
  // La clave va aparte de la dirección para no tener que escaparla.
  url.password = exigir('ODOO_LECTURA_CLAVE', 'Odoo')
  // Una sola conexión: el rol tiene un tope y lo comparten producción y pruebas.
  const odoo = postgres(url.href, { max: 1, onnotice: () => {} })
  try {
    // Sumado por día, cuenta, tipo, departamento y producto: unos miles de filas en vez de cientos de miles de líneas.
    // Del producto se quita el código: «[E-VEN-001] Setup (Flecha)» → «Setup (Flecha)».
    const filas = await odoo<LineaOdoo[]>`
      select "Fecha Contable"::text as fecha, "Cuenta"::text as cuenta, "Tipo" as tipo, "Departamento" as departamento,
             regexp_replace("Producto", '^\\[[^]]*\\]\\s*', '') as producto, sum("Calculo")::float8 as importe
      from bi.facturas_completas
      where "Fecha Contable" >= ${desde} and "Cuenta" is not null and "Calculo" <> 0
        and ("Cuenta"::text like '705%' or "Tipo" ilike '%captaci_n%')
      group by 1, 2, 3, 4, 5`
    // Odoo nunca está vacío: si lo parece, la vista o el permiso han cambiado, y un cero parecería bueno.
    if (filas.length === 0) throw new Error(`Odoo no trae ninguna factura desde el ${desde}.`)
    return filas
  } finally {
    await odoo.end({ timeout: 5 })
  }
}
