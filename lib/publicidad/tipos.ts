/** Lo que se lee de las plataformas de anuncios, día a día, antes de pasarlo a euros. */

export interface DiaAds {
  /** AAAA-MM-DD, en la zona horaria de la cuenta de cada plataforma. */
  fecha: string
  usd: number
  impresiones: number
  clics: number
}

export interface LecturaPublicidad {
  meta: DiaAds[]
  google: DiaAds[]
  /** Fecha → euros por dólar, del BCE. */
  tipos: Map<string, number>
}
