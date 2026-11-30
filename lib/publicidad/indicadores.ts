/**
 * Los ids de publicidad que manda Meta + Google: solo los que cuadran con las cifras de control
 * (scripts/validar-publicidad.mts; enero–octubre de 2026, impresiones y clics exactos, inversión a ±0,2 %).
 */
export const INDICADORES_PUBLICIDAD: ReadonlySet<string> = new Set([
  'publicidad-inversion',
  'publicidad-impresiones',
  'publicidad-clicks',
])
