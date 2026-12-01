/** Lo que se lee de las plataformas de anuncios, día a día, antes de pasarlo a euros. */

export interface DiaAds {
  /** AAAA-MM-DD, en la zona horaria de la cuenta de cada plataforma. */
  fecha: string
  usd: number
  impresiones: number
  clics: number
}

/** Lo que Meta o Google facturaron en un mes, en euros, según Odoo. */
export interface FacturaAds {
  /** AAAA-MM, de la fecha contable. */
  mes: string
  plataforma: 'meta' | 'google'
  eur: number
}

export interface LecturaPublicidad {
  meta: DiaAds[]
  google: DiaAds[]
  /** Fecha → euros por dólar, del BCE. */
  tipos: Map<string, number>
  /** Las facturas de las plataformas en Odoo: con ellas, un mes ya facturado vale lo pagado. */
  facturas: FacturaAds[]
}
