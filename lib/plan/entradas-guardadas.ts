/**
 * Las versiones del plan guardadas desde la pantalla del plan y, mientras
 * nadie haya guardado nada, las entradas del libro enlazado.
 *
 * Viven en `configuracion`, como el enlace del plan: un solo documento
 * `{ versiones: [...] }`, en el orden en que se guardaron. Antes se guardaban
 * unas entradas sueltas; si aparecen, cuentan como una versión que rige desde
 * su primer mes.
 */

import 'server-only'

import { sql } from '@/lib/db'
import type { EntradasDelPlan, MesDelPlan, VariableDeGastos } from '@/lib/plan/calculo'
import { entradasDelLibro } from '@/lib/plan/entradas-del-libro'
import { limpiarEntradas } from '@/lib/plan/entradas-validas'
import { enlaceDelPlan } from '@/lib/plan/enlace'
import { cachearLecturaDelPlan, descargarLibro } from '@/lib/plan/graph'
import { conHistorico, type VersionDelPlan } from '@/lib/plan/versiones'

const CLAVE = 'entradas-del-plan'

export interface VersionGuardada extends VersionDelPlan {
  /** Cuándo se guardó, en ISO. */
  en: string
}

export interface EntradasVigentes {
  /** Las que se editan: las de la última versión, con el histórico abierto. */
  entradas: EntradasDelPlan
  /** Las guardadas, para que la hoja enseñe cada mes con la suya. */
  versiones: VersionGuardada[]
  procedencia: { tipo: 'guardadas'; en: string } | { tipo: 'libro'; libro: string }
}

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null

/**
 * Las versiones guardadas antes de que el plan calculara los gastos de
 * captación no traen sus hipótesis: se completan con las del libro 0426, el
 * enlazado entonces. Lo que sí traen no se toca.
 */
const GASTOS_DE_ANTES: Record<VariableDeGastos, number> = {
  SDRO_Leads: 1800,
  SDRO_Fijo: 2300,
  SDRO_Fijo2: 1800,
  SDRO_Variable: 0.05,
  SDRO_VariablePorVenta: 0,
  EO_Fijo: 200,
  EO_Variable: 80,
  EO_VariableCada: 1000,
  EO_NuevasCampañas: 750,
  EO_NuevasCampañasCada: 3,
  Contratación_EV: 400,
  Contratación_EV_MesesAntes: 2,
  MB_CosteMens: 146.25,
  Referidos_ComVenta: 500,
  Afiliados_ComVenta: 500,
  Herramientas_Prospeccion: 1866.88,
  Contenido_CosteMens: 558.445,
  Tools_EV_HypertideSetup: 1277.47,
  Tools_EV_HypertideSetupMeses: 12,
  Tools_EV_HypertideSetupFecha: 46048,
}

const conGastos = (entradas: unknown) =>
  esObjeto(entradas) && esObjeto(entradas.variables)
    ? { ...entradas, variables: { ...GASTOS_DE_ANTES, ...entradas.variables } }
    : entradas

function limpiarVersiones(valor: unknown, actualizadoEn: Date): VersionGuardada[] {
  const crudas = esObjeto(valor) && Array.isArray(valor.versiones)
    ? valor.versiones
    : [{ desde: esObjeto(valor) ? valor.mesInicial : null, entradas: valor, en: actualizadoEn.toISOString() }]

  return crudas.map((cruda: unknown, i: number) => {
    const v = esObjeto(cruda) ? cruda : {}
    const limpias = limpiarEntradas(conGastos(v.entradas))
    if (!limpias.ok) throw new Error(`Las entradas guardadas del plan no se pueden leer (versión ${i + 1}). ${limpias.mensaje}`)
    const desde = esObjeto(v.desde) ? v.desde : {}
    if (!Number.isInteger(desde.anio) || !Number.isInteger(desde.mes) || (desde.mes as number) < 1 || (desde.mes as number) > 12) {
      throw new Error(`La versión ${i + 1} del plan guardado no dice desde qué mes rige.`)
    }
    return {
      desde: { anio: desde.anio as number, mes: desde.mes as number },
      entradas: limpias.entradas,
      en: typeof v.en === 'string' ? v.en : actualizadoEn.toISOString(),
    }
  })
}

/**
 * Las versiones guardadas, o null si nunca se guardó nada.
 *
 * Sin base de datos también da null, como el enlace del plan: el tablero
 * sigue con el plan del libro en vez de caerse. Lo que sí lanza es encontrar
 * algo guardado que ya no vale: calcular con eso, o ignorarlo en silencio,
 * enseñaría un plan que nadie eligió.
 */
export async function leerVersiones(): Promise<VersionGuardada[] | null> {
  let fila: { valor: unknown; actualizado_en: Date } | undefined
  try {
    ;[fila] = await sql()<{ valor: unknown; actualizado_en: Date }[]>`
      select valor, actualizado_en from configuracion where clave = ${CLAVE}`
  } catch (error) {
    console.error('[plan] No se pudieron leer las entradas guardadas; se sigue con el libro.', error)
    return null
  }
  if (!fila) return null
  return limpiarVersiones(fila.valor, fila.actualizado_en)
}

/** Añade una versión. Se lee y se escribe en la misma transacción: dos guardados a la vez no se pisan. */
export async function guardarVersion(entradas: EntradasDelPlan, desde: MesDelPlan): Promise<void> {
  await sql().begin(async (tx) => {
    const [fila] = await tx<{ valor: unknown; actualizado_en: Date }[]>`
      select valor, actualizado_en from configuracion where clave = ${CLAVE} for update`
    const versiones = fila ? limpiarVersiones(fila.valor, fila.actualizado_en) : []
    versiones.push({ desde, entradas, en: new Date().toISOString() })
    await tx`
      insert into configuracion (clave, valor) values (${CLAVE}, ${tx.json({ versiones } as never)})
      on conflict (clave) do update set valor = excluded.valor, actualizado_en = now()`
  })
}

export async function entradasVigentes(): Promise<EntradasVigentes> {
  const versiones = await leerVersiones()
  if (versiones?.length) {
    const ultima = versiones.at(-1)!
    return { entradas: conHistorico(ultima.entradas), versiones, procedencia: { tipo: 'guardadas', en: ultima.en } }
  }

  const { url, version } = await enlaceDelPlan()
  const delLibro = cachearLecturaDelPlan(`entradas-del-plan-con-gastos:${url}|${version}`, async () => {
    const { contenido, nombre } = await descargarLibro(url)
    return { entradas: entradasDelLibro(contenido), libro: nombre }
  })
  const { entradas, libro } = await delLibro()
  return { entradas: conHistorico(entradas), versiones: [], procedencia: { tipo: 'libro', libro } }
}
