'use client'

/**
 * El plan de ventas, editable.
 *
 * Arriba lo que se teclea —las ventas de cada mes y su reparto por canal— y
 * debajo la hoja calculada, con las filas y el orden de la hoja «Plan de
 * Ventas» del libro. Las hipótesis (tasas, precios, churn) van dibujadas
 * aparte (`HipotesisDelPlan`). El cálculo corre aquí, en el navegador, a
 * cada tecla: es una función pura y son unos pocos miles de números.
 *
 * Una casilla vacía vale cero, como en el libro. Si lo tecleado no se puede
 * calcular (una tasa a cero), la hoja se queda con lo último que sí se podía
 * y se dice por qué.
 */

import { useMemo, useState, useTransition } from 'react'
import { TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'

import { guardarPlan } from '@/app/plan/acciones'
import { Casilla, comoTexto } from '@/components/casilla-del-plan'
import { DialogoClave } from '@/components/dialogo-clave'
import { HipotesisDelPlan } from '@/components/hipotesis-del-plan'
import { PlanDeNegocio } from '@/components/plan-de-negocio'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatearValor } from '@/lib/comparacion'
import { construirPeriodoMes } from '@/lib/periodos'
import { calcularPlan, type EntradasDelPlan, type MesDelPlan } from '@/lib/plan/calculo'
import type { EntradasVigentes } from '@/lib/plan/entradas-guardadas'
import { limpiarEntradas } from '@/lib/plan/entradas-validas'
import {
  antesDe,
  componerPlan,
  desdePropuesto,
  mesesDe,
  mismoMes,
  primerMesCambiado,
  type VersionDelPlan,
} from '@/lib/plan/versiones'
import { CANALES, NOMBRE_CANAL } from '@/lib/tipos'
import { cn } from '@/lib/utils'

/** El rótulo que abre cada bloque de la hoja, por la fila con la que empieza. */
const BLOQUES: Record<string, string> = {
  Ventas_ARCO: 'Unidades',
  Publicidad_Clicks: 'Publicidad',
  Prospeccion_Contactos: 'Prospección',
  Referidos_Contactos: 'Referidos',
  Afiliados_Contactos: 'Afiliados',
  Contenido_Visitas: 'Contenido',
  Newsletter_AEmail: 'Newsletter',
  'FLECHA Mensualidad': 'Euros',
  Gastos_Publicidad: 'Gastos de captación',
}

export interface EditorDelPlanProps {
  entradas: EntradasDelPlan
  procedencia: EntradasVigentes['procedencia']
  /** El libro enlazado: de él salen las entradas sin guardar y el plan de gastos de captación. */
  libro: { nombre: string | null; modificadoEn: string | null }
  /** Las versiones guardadas: cada mes de la hoja se enseña con la que lo rige. */
  versiones: VersionDelPlan[]
  /** El mes en curso: desde él rige, si no se dice otra cosa, un cambio de hipótesis. */
  hoy: MesDelPlan
}

export function EditorDelPlan({ entradas: iniciales, procedencia, libro, versiones, hoy }: EditorDelPlanProps) {
  const [entradas, setEntradas] = useState(iniciales)
  // Lo último que se pudo calcular: es lo que enseña la hoja.
  const [calculables, setCalculables] = useState(iniciales)
  const [guardadas, setGuardadas] = useState(procedencia.tipo === 'guardadas' ? iniciales : null)
  const [pidiendoClave, setPidiendoClave] = useState(false)
  const [errorDeClave, setErrorDeClave] = useState<string | null>(null)
  // El mes desde el que rige el cambio, elegido al guardar. Hasta entonces, el propuesto.
  const [desdeElegido, setDesdeElegido] = useState<MesDelPlan | null>(null)
  const [guardando, iniciarGuardado] = useTransition()

  const revision = useMemo(() => limpiarEntradas(entradas), [entradas])
  const ultima = versiones.at(-1)?.entradas
  const propuesto = useMemo(() => (ultima ? desdePropuesto(ultima, entradas, hoy) : null), [ultima, entradas, hoy])
  // Sin versiones guardadas no hay pasado que conservar: rige desde el primer mes.
  const desde = ultima ? (desdeElegido ?? propuesto) : entradas.mesInicial
  // La hoja enseña lo que quedaría al guardar: los meses de antes de `desde`, con su versión.
  const plan = useMemo(
    () =>
      versiones.length === 0
        ? calcularPlan(calculables)
        : componerPlan([...versiones, { desde, entradas: calculables }], mesesDe(calculables)),
    [versiones, calculables, desde],
  )
  // Ventas o reparto cambiados antes de `desde`: con ese mes no se guardarían.
  const perdido = useMemo(() => {
    if (!ultima || !desde) return null
    const primero = primerMesCambiado(ultima, entradas)
    return primero && antesDe(primero, desde) ? primero : null
  }, [ultima, entradas, desde])
  const meses = useMemo(() => plan.meses.map(({ anio, mes }) => construirPeriodoMes(anio, mes)), [plan.meses])

  const cambiar = (siguientes: EntradasDelPlan) => {
    setEntradas(siguientes)
    if (limpiarEntradas(siguientes).ok) setCalculables(siguientes)
  }
  const cambiarMes = (k: number, cambio: (mes: EntradasDelPlan['meses'][number]) => EntradasDelPlan['meses'][number]) =>
    cambiar({ ...entradas, meses: entradas.meses.map((m, i) => (i === k ? cambio(m) : m)) })

  const guardar = (clave: string) =>
    iniciarGuardado(async () => {
      const resultado = await guardarPlan({ entradas, desde, clave })
      if (resultado.ok) {
        setGuardadas(entradas)
        setDesdeElegido(null)
        setPidiendoClave(false)
        toast.success('Plan guardado')
      } else if (resultado.motivo === 'clave') {
        setErrorDeClave(resultado.mensaje)
      } else {
        setPidiendoClave(false)
        toast.error('No se pudo guardar el plan', { description: resultado.mensaje })
      }
    })

  const columnaFija = 'sticky left-0 z-10 bg-background'

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl leading-tight font-semibold tracking-tight">Plan de ventas</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {guardadas === null && procedencia.tipo === 'libro'
              ? `Entradas traídas de «${procedencia.libro}». Todavía no se han guardado aquí.`
              : guardadas === entradas
                ? 'Guardado.'
                : 'Hay cambios sin guardar.'}
          </p>
        </div>
        <Button
          size="lg"
          disabled={!revision.ok || guardadas === entradas || !desde || guardando}
          onClick={() => {
            setErrorDeClave(null)
            setPidiendoClave(true)
          }}
        >
          Guardar el plan
        </Button>
      </header>

      {!revision.ok && (
        <p role="alert" className="mt-4 flex items-start gap-2 text-sm" style={{ color: 'var(--estado-critico)' }}>
          <TriangleAlert strokeWidth={1.5} aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {revision.mensaje} La hoja de abajo sigue con los últimos valores válidos.
        </p>
      )}

      <PlanDeNegocio
        libro={libro.nombre}
        modificadoEn={libro.modificadoEn}
        // Sin plan guardado, cambiar de libro trae sus entradas y pisa lo tecleado.
        bloqueo={entradas !== (guardadas ?? iniciales) ? 'Guarda los cambios antes de cambiar el libro.' : null}
      />

      <HipotesisDelPlan
        variables={entradas.variables}
        mesAnterior={
          construirPeriodoMes(
            entradas.mesInicial.mes === 1 ? entradas.mesInicial.anio - 1 : entradas.mesInicial.anio,
            entradas.mesInicial.mes === 1 ? 12 : entradas.mesInicial.mes - 1,
          ).etiqueta
        }
        onCambio={(variable, valor) => cambiar({ ...entradas, variables: { ...entradas.variables, [variable]: valor } })}
      />

      {/* La hoja se desplaza dentro de su caja, de alto la pantalla: con el
          scroll lateral es la única forma de que los meses se queden arriba. */}
      <section
        aria-labelledby="titulo-hoja"
        className="seccion-hoja mt-8 *:data-[slot=table-container]:max-h-[calc(100dvh-7rem)]"
      >
        <h2 id="titulo-hoja" className="eyebrow">
          Plan mes a mes
        </h2>
        <Table className="mt-4 border-separate border-spacing-0 text-[0.8125rem]">
          <TableHeader className="sticky top-0 z-20 bg-background shadow-[0_1px_0_var(--regla)]">
            <TableRow className="hover:bg-transparent">
              <TableHead className={cn(columnaFija, 'min-w-56')}>
                <span className="sr-only">Fila</span>
              </TableHead>
              {meses.map((mes) => {
                // «Abr 2026»: el mes es lo que se busca; el año, contexto.
                const [nombre, anio] = mes.etiquetaCorta.split(' ')
                return (
                  <TableHead key={mes.id} className="h-11 min-w-22 text-right font-medium">
                    {nombre} <span className="font-normal text-muted-foreground">{anio}</span>
                  </TableHead>
                )
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            <Rotulo columnas={meses.length + 1} className={columnaFija}>
              Lo que se teclea
            </Rotulo>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="row" className={cn(columnaFija, 'h-10')}>
                Ventas FLECHA
              </TableHead>
              {entradas.meses.map((mes, k) => (
                <TableCell key={k} className="p-1">
                  <Casilla
                    valor={mes.ventas}
                    etiqueta={`Ventas FLECHA, ${meses[k]?.etiqueta}`}
                    entero
                    onCambio={(ventas) => cambiarMes(k, (m) => ({ ...m, ventas }))}
                  />
                </TableCell>
              ))}
            </TableRow>
            {CANALES.map((canal) => (
              <TableRow key={canal} className="hover:bg-transparent">
                <TableHead scope="row" className={cn(columnaFija, 'h-10 pl-6 font-normal text-muted-foreground')}>
                  {NOMBRE_CANAL[canal]} (%)
                </TableHead>
                {entradas.meses.map((mes, k) => (
                  <TableCell key={k} className="p-1">
                    <Casilla
                      valor={mes.reparto[canal]}
                      etiqueta={`Reparto de ${NOMBRE_CANAL[canal]}, ${meses[k]?.etiqueta}`}
                      porcentaje
                      onCambio={(peso) => cambiarMes(k, (m) => ({ ...m, reparto: { ...m.reparto, [canal]: peso } }))}
                    />
                  </TableCell>
                ))}
              </TableRow>
            ))}
            <TableRow className="hover:bg-transparent">
              <TableHead scope="row" className={cn(columnaFija, 'h-10 pl-6 font-normal text-muted-foreground')}>
                Sin repartir
              </TableHead>
              {entradas.meses.map((mes, k) => {
                const resto = 1 - CANALES.reduce((suma, canal) => suma + mes.reparto[canal], 0)
                const cuadra = Math.abs(resto) < 0.00005
                return (
                  <TableCell
                    key={k}
                    className={cn('cifra px-2.5 text-right', cuadra && 'text-muted-foreground')}
                    style={cuadra ? undefined : { color: 'var(--estado-alerta)' }}
                  >
                    {cuadra ? '0 %' : `${comoTexto(resto * 100)} %`}
                  </TableCell>
                )
              })}
            </TableRow>

            {plan.filas.map((fila) => {
              const id = fila.clave ?? fila.etiqueta
              return [
                BLOQUES[id] && (
                  <Rotulo key={`bloque-${id}`} columnas={meses.length + 1} className={columnaFija}>
                    {BLOQUES[id]}
                  </Rotulo>
                ),
                // Raya fina entre filas para seguir una fila de punta a punta, y
                // al pasar el ratón se marca entera, nombre incluido.
                <TableRow
                  key={id}
                  className="hover:bg-transparent *:border-b *:border-(--regla-fina) [&:hover>*]:bg-muted"
                >
                  <TableHead
                    scope="row"
                    className={cn(
                      columnaFija,
                      'h-9',
                      fila.canal ? 'pl-6 font-normal text-muted-foreground' : 'font-medium',
                    )}
                  >
                    {fila.etiqueta}
                  </TableHead>
                  {fila.valores.map((valor, k) => (
                    <TableCell
                      key={k}
                      // Los ceros en gris: lo que hay se lee primero.
                      className={cn(
                        'cifra px-2.5 py-1.5 text-right',
                        valor === 0 ? 'text-muted-foreground' : !fila.canal && 'font-medium',
                      )}
                    >
                      {formatearValor(valor, fila.unidad)}
                    </TableCell>
                  ))}
                </TableRow>,
              ]
            })}
          </TableBody>
        </Table>
      </section>

      <DialogoClave
        abierto={pidiendoClave}
        guardando={guardando}
        error={errorDeClave}
        titulo="Guardar el plan"
        descripcion={
          ultima
            ? 'Elige desde qué mes rige el cambio. Los meses anteriores se quedan con el plan que tenían.'
            : 'Escribe la contraseña de captura para guardar las entradas del plan.'
        }
        onConfirmar={guardar}
        onCancelar={() => {
          setDesdeElegido(null)
          setPidiendoClave(false)
        }}
      >
        {ultima && desde && (
          <>
            <label htmlFor="desde-del-cambio" className="mt-5 block text-sm font-medium">
              Rige desde
            </label>
            {/* Nativo y no el Select de la casa: el diálogo vive en la capa
                superior del navegador y un desplegable en portal quedaría debajo. */}
            <select
              id="desde-del-cambio"
              value={`${desde.anio}-${desde.mes}`}
              disabled={guardando}
              onChange={(evento) => {
                const [anio, mes] = evento.target.value.split('-').map(Number)
                setDesdeElegido({ anio, mes })
              }}
              className="mt-1.5 h-10 w-full cuenco-s border bg-card px-3 text-sm"
              style={{ borderColor: 'var(--input)' }}
            >
              {mesesDe(entradas).map((m) => (
                <option key={`${m.anio}-${m.mes}`} value={`${m.anio}-${m.mes}`}>
                  {construirPeriodoMes(m.anio, m.mes).etiqueta}
                  {propuesto && mismoMes(m, propuesto) ? ' (propuesto)' : ''}
                </option>
              ))}
            </select>
            {perdido && (
              <p className="mt-2 flex items-start gap-1.5 text-xs" style={{ color: 'var(--estado-alerta)' }}>
                <TriangleAlert strokeWidth={1.5} aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                Has cambiado {construirPeriodoMes(perdido.anio, perdido.mes).etiqueta}: rigiendo desde un mes posterior,
                ese cambio no se guarda.
              </p>
            )}
          </>
        )}
      </DialogoClave>
    </div>
  )
}

/** La fila que titula un bloque de la hoja. */
function Rotulo({ columnas, className, children }: { columnas: number; className?: string; children: React.ReactNode }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableHead scope="colgroup" colSpan={columnas} className="h-auto p-0 pt-7 pb-1.5">
        <span className={cn('eyebrow inline-block px-2', className)}>{children}</span>
      </TableHead>
    </TableRow>
  )
}
