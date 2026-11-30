/**
 * Google Ads, de la hoja «BF Dashboard – Google Ads (script)» que un script de
 * Google Ads rellena a diario (pestaña `datos`, una fila por día y campaña, en
 * USD). Se lee como CSV, sin credenciales: la hoja está compartida por enlace.
 */

import { exigir } from '@/lib/http'
import type { DiaAds } from '@/lib/publicidad/tipos'

const CABECERA = ['fecha', 'campaign_id', 'campana', 'tipo', 'moneda', 'coste', 'impresiones', 'clics', 'conversiones']

/** Una línea de CSV con campos entre comillas (los nombres de campaña llevan comas). */
function campos(linea: string): string[] {
  const salida: string[] = []
  let actual = ''
  let dentro = false
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i]
    if (dentro && c === '"' && linea[i + 1] === '"') {
      actual += '"'
      i++
    } else if (c === '"') dentro = !dentro
    else if (c === ',' && !dentro) {
      salida.push(actual)
      actual = ''
    } else actual += c
  }
  salida.push(actual)
  return salida
}

/**
 * La hoja usa formato español: coma decimal y, si lo hubiera, punto de miles.
 * shortcut: un número con solo punto se lee como miles («1.234» = 1234); si la hoja cambia de configuración regional, la validación lo detecta.
 */
function numero(texto: string): number {
  // Una celda vacía no es un 0: Number('') daría 0 y el gasto de ese día desaparecería sin aviso.
  const valor = texto.trim() === '' ? NaN : Number(texto.replace(/\./g, '').replace(',', '.'))
  if (!Number.isFinite(valor)) throw new Error(`La hoja de Google Ads tiene un número que no se entiende: «${texto}».`)
  return valor
}

export async function leerHoja(opciones: { fetch?: typeof fetch } = {}): Promise<DiaAds[]> {
  const pedir = opciones.fetch ?? fetch
  const id = exigir('GOOGLE_SHEET_ID', 'la hoja de Google Ads')
  const respuesta = await pedir(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=datos`)
  if (!respuesta.ok) throw new Error(`Google respondió ${respuesta.status} al pedir la hoja de Google Ads.`)
  // Sin permiso, Google no da un error: da una página de acceso.
  if (!(respuesta.headers.get('content-type') ?? '').includes('text/csv')) {
    throw new Error('La hoja de Google Ads no está compartida por enlace: Google devuelve una página de acceso en vez de los datos.')
  }

  const [cabecera, ...filas] = (await respuesta.text()).split(/\r?\n/).filter((l) => l.trim() !== '').map(campos)
  if (cabecera?.join(',') !== CABECERA.join(',')) {
    throw new Error(`La cabecera de la hoja de Google Ads no es la esperada: «${cabecera?.join(',')}».`)
  }

  if (filas.length === 0) throw new Error('La hoja de Google Ads no trae ninguna fila: el script no la ha rellenado.')

  const porDia = new Map<string, DiaAds>()
  for (const [fecha, , , , moneda, coste, impresiones, clics] of filas) {
    if (moneda !== 'USD') throw new Error(`La hoja de Google Ads trae una fila en ${moneda} (${fecha}); se esperaba USD.`)
    const dia = porDia.get(fecha) ?? { fecha, usd: 0, impresiones: 0, clics: 0 }
    dia.usd += numero(coste)
    dia.impresiones += numero(impresiones)
    dia.clics += numero(clics)
    porDia.set(fecha, dia)
  }
  return [...porDia.values()].sort((a, b) => a.fecha.localeCompare(b.fecha))
}
