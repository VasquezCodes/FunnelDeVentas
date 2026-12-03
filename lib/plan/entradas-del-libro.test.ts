import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'

import { VARIABLES_DEL_PLAN } from '@/lib/plan/calculo'
import { entradasDelLibro } from '@/lib/plan/entradas-del-libro'

const serial = (anio: number, mes: number) => Date.UTC(anio, mes - 1, 1) / 86_400_000 + 25569

function escribir(libro: XLSX.WorkBook): ArrayBuffer {
  return XLSX.write(libro, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

describe('entradasDelLibro', () => {
  it('toma las ventas y el reparto desde MesActual, y las variables por su nombre', () => {
    const libro = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(
      libro,
      XLSX.utils.aoa_to_sheet([
        [null, serial(2026, 8), serial(2026, 9), serial(2026, 10)],
        ['Setup (Ventas FLECHA)', 3, 1, 5],
        ['Distribución por Canales de Captación (%)'],
        ['Publicidad', 0.5, 1, 0.65],
        ['Prospección', 0.5, null, 0.2],
        ['Referidos', null, null, 0.05],
        ['Afiliados'],
        ['Contenido'],
        ['Newsletter'],
        ['Interno', null, null, 0.1],
      ]),
      'PV Input',
    )
    // Cada variable en su celda, con su posición como valor: A2 = 1, A3 = 2…
    XLSX.utils.book_append_sheet(
      libro,
      XLSX.utils.aoa_to_sheet([[serial(2026, 9)], ...VARIABLES_DEL_PLAN.map((_, i) => [i + 1]), [100], [50]]),
      'Variables',
    )
    libro.Workbook = {
      Names: [
        { Name: 'MesActual', Ref: 'Variables!$A$1' },
        ...VARIABLES_DEL_PLAN.map((Name, i) => ({ Name, Ref: `Variables!$A$${i + 2}` })),
        // Dos herramientas: las demás no tienen casilla y cuentan como cero.
        { Name: 'Tools_EV_Clay', Ref: `Variables!$A$${VARIABLES_DEL_PLAN.length + 2}` },
        { Name: 'Tools_EV_Apollo', Ref: `Variables!$A$${VARIABLES_DEL_PLAN.length + 3}` },
      ],
    }

    const entradas = entradasDelLibro(escribir(libro))

    expect(entradas.mesInicial).toEqual({ anio: 2026, mes: 9 })
    // Agosto queda fuera: es anterior a MesActual.
    expect(entradas.meses.map((m) => m.ventas)).toEqual([1, 5])
    expect(entradas.meses[1].reparto).toEqual({
      publicidad: 0.65,
      prospeccion: 0.2,
      referidos: 0.05,
      afiliados: 0,
      contenido: 0,
      newsletter: 0,
      interno: 0.1,
    })
    expect(entradas.variables.CVR_Llamada).toBe(1)
    expect(entradas.variables.MensARCO_Anterior).toBe(VARIABLES_DEL_PLAN.indexOf('MensARCO_Anterior') + 1)
    // Las herramientas de prospección son la suma de las de cada aplicación.
    expect(entradas.variables.Herramientas_Prospeccion).toBe(150)
  })

  it('dice qué nombres faltan en vez de calcular con huecos', () => {
    const libro = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet([[null]]), 'PV Input')
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet([[0.6]]), 'Variables')
    libro.Workbook = { Names: [{ Name: 'CVR_Llamada', Ref: 'Variables!$A$1' }] }

    expect(() => entradasDelLibro(escribir(libro))).toThrow(/CVR_Cierre.*MesActual/)
  })
})
