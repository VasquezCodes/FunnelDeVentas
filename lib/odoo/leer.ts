/**
 * Lectura de Odoo, en solo lectura: la vista `bi.facturas_completas` con el
 * rol `funnel_lectura`, por la red `odoo-lectura` de la VPS
 * (despliegue/conectar-odoo.sh).
 */

import postgres from 'postgres'

import { exigir } from '@/lib/http'
import type { LineaOdoo } from '@/lib/odoo/contar'
import type { FacturaAds } from '@/lib/publicidad/tipos'

async function conOdoo<T>(leer: (odoo: postgres.Sql) => Promise<T>): Promise<T> {
  const url = new URL(exigir('ODOO_URL', 'Odoo'))
  // La clave va aparte de la dirección para no tener que escaparla.
  url.password = exigir('ODOO_LECTURA_CLAVE', 'Odoo')
  // Una sola conexión: el rol tiene un tope y lo comparten producción y pruebas.
  const odoo = postgres(url.href, { max: 1, onnotice: () => {} })
  try {
    return await leer(odoo)
  } finally {
    await odoo.end({ timeout: 5 })
  }
}

export function leerOdoo(desde: string): Promise<LineaOdoo[]> {
  return conOdoo(async (odoo) => {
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
  })
}

/**
 * Lo que Meta y Google facturaron cada mes, en euros. Sin la campaña LATAM de
 * Meta, que va en otra cuenta publicitaria: sus leads tampoco cuentan en el embudo.
 */
export function leerFacturasAds(desde: string): Promise<FacturaAds[]> {
  return conOdoo(
    (odoo) => odoo<FacturaAds[]>`
      select to_char("Fecha Contable", 'YYYY-MM') as mes,
             case when "Nombre Comercial" = 'Meta' then 'meta' else 'google' end as plataforma,
             (-sum("Calculo"))::float8 as eur
      from bi.facturas_completas
      where "Fecha Contable" >= ${desde} and "Departamento" = 'Publicidad'
        and "Nombre Comercial" in ('Meta', 'Google Ireland Limited')
        and coalesce("Descripción", '') not ilike '%latam%'
      group by 1, 2`,
  )
}
