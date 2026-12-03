'use client'

/**
 * El plan de ventas, editable.
 *
 * Arriba lo que se teclea —las ventas de cada mes y su reparto por canal— y
 * debajo la hoja calculada, con las filas y el orden de la hoja «Plan de
 * Ventas» del libro. Las hipótesis (tasas, precios, churn) van plegadas. El cálculo corre aquí, en el navegador,
 * a cada tecla: es una función pura y son unos pocos miles de números.
 *
 * Una casilla vacía vale cero, como en el libro. Si lo tecleado no se puede
 * calcular (una tasa a cero), la hoja se queda con lo último que sí se podía
 * y se dice por qué.
 */

import { useMemo, useState, useTransition } from 'react'
import { TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'

import { guardarPlan } from '@/app/plan/acciones'
import { DialogoClave } from '@/components/dialogo-clave'
import { PlanDeNegocio } from '@/components/plan-de-negocio'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { aNumero } from '@/lib/plan/casilla'
import { formatearValor } from '@/lib/comparacion'
import { construirPeriodoMes } from '@/lib/periodos'
import { calcularPlan, type EntradasDelPlan, type VariableDelPlan } from '@/lib/plan/calculo'
import type { EntradasVigentes } from '@/lib/plan/entradas-guardadas'
import { limpiarEntradas } from '@/lib/plan/entradas-validas'
import { CANALES, NOMBRE_CANAL } from '@/lib/tipos'
import { cn } from '@/lib/utils'

type Formato = 'porcentaje' | 'moneda' | 'numero'

/** Las variables, agrupadas y con el nombre que tienen en la hoja «Variables». */
const GRUPOS: Array<{ titulo: string; variables: Array<[VariableDelPlan, string, Formato]> }> = [
  {
    titulo: 'Embudo',
    variables: [
      ['CVR_Llamada', 'Tasa de conversión a llamada', 'porcentaje'],
      ['CVR_Cualificación', 'Tasa de cualificación (discovery)', 'porcentaje'],
      ['CVR_Propuestas', 'Tasa de propuestas', 'porcentaje'],
      ['CVR_Cierre', 'Tasa de cierre', 'porcentaje'],
    ],
  },
  {
    titulo: 'Publicidad',
    variables: [
      ['CVR_LinkCTR', 'Link CTR', 'porcentaje'],
      ['CVR_Publicidad', 'CVR Publicidad', 'porcentaje'],
      ['CPM', 'CPM', 'moneda'],
    ],
  },
  { titulo: 'Prospección', variables: [['CVR_Prospección', 'CVR Prospección', 'porcentaje']] },
  {
    titulo: 'Referidos',
    variables: [
      ['CVR_Referidos', 'CVR Referidos', 'porcentaje'],
      ['CVR_Referidos_Reactiv', 'Contactos por reactivación', 'numero'],
    ],
  },
  {
    titulo: 'Afiliados',
    variables: [
      ['CVR_Afiliados', 'CVR Afiliados', 'porcentaje'],
      ['CVR_Afiliados_Reactiv', 'Contactos por reactivación', 'numero'],
    ],
  },
  {
    titulo: 'Contenido',
    variables: [
      ['CVR_Contenido', 'CVR Contenido', 'porcentaje'],
      ['CVR_VisitasContenidoLargo', 'Visitas por contenido largo', 'numero'],
    ],
  },
  {
    titulo: 'Newsletter',
    variables: [
      ['CVR_Newsletter', 'CVR Newsletter', 'porcentaje'],
      ['CVR_Apertura', 'CVR Apertura', 'porcentaje'],
    ],
  },
  {
    titulo: 'Precios',
    variables: [
      ['Setup', 'Setup FLECHA', 'moneda'],
      ['Mensualidad', 'Mensualidad FLECHA', 'moneda'],
      ['SetupARCO', 'Setup ARCO', 'moneda'],
      ['MensualidadARCO', 'Mensualidad ARCO', 'moneda'],
    ],
  },
  {
    titulo: 'Recurrencia',
    variables: [
      ['Churn', 'Churn FLECHA', 'porcentaje'],
      ['ARCOCada', '1 venta ARCO cada… ventas FLECHA', 'numero'],
      ['OtrosIngresos', 'Otros ingresos, sobre ARCO + FLECHA', 'porcentaje'],
      ['OtrosIngresosComisión', 'Comisión de ventas en otros ingresos', 'porcentaje'],
    ],
  },
  {
    titulo: 'Mes anterior al plan',
    variables: [
      ['Mens_Anterior', 'Mensualidades FLECHA', 'numero'],
      ['Setup_Anterior', 'Ventas FLECHA', 'numero'],
      ['MensARCO_Anterior', 'Mensualidades ARCO', 'numero'],
      ['SetupARCO_Anterior', 'Ventas ARCO', 'numero'],
    ],
  },
]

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
}

const SUFIJO: Record<Formato, string> = { porcentaje: '%', moneda: '€', numero: '' }

/** Hasta cuatro decimales: un reparto de un tercio es 33,3333 %. */
const PATRON_DECIMAL = /^\d*(?:[.,]\d{0,4})?$/
const PATRON_ENTERO = /^\d*$/

const comoTexto = (valor: number) => String(Number(valor.toFixed(4))).replace('.', ',')

interface CasillaProps {
  valor: number
  etiqueta: string
  /** El valor es una fracción y se teclea en puntos: 0,65 ↔ «65». */
  porcentaje?: boolean
  entero?: boolean
  onCambio: (valor: number) => void
  className?: string
}

/**
 * Una casilla numérica. Guarda como texto lo que se teclea —«0,» es un estado
 * real a medio escribir— y sube el número a cada cambio.
 */
function Casilla({ valor, etiqueta, porcentaje, entero, onCambio, className }: CasillaProps) {
  const [texto, setTexto] = useState(() => comoTexto(porcentaje ? valor * 100 : valor))
  return (
    <Input
      inputMode={entero ? 'numeric' : 'decimal'}
      aria-label={etiqueta}
      value={texto}
      onChange={(evento) => {
        const nuevo = evento.target.value
        if (!(entero ? PATRON_ENTERO : PATRON_DECIMAL).test(nuevo)) return
        setTexto(nuevo)
        const numero = aNumero(nuevo) ?? 0
        onCambio(porcentaje ? numero / 100 : numero)
      }}
      // Se escribe sobre el renglón: solo la raya de abajo marca la casilla,
      // y con el 3:1 del contorno de campos. Una rejilla de cajas cansa.
      className={cn(
        'cifra h-8 rounded-none rounded-t-[4px] border-0 border-b bg-card px-2 text-right md:text-[0.8125rem] dark:bg-card',
        'hover:border-foreground focus-visible:border-brand',
        valor === 0 && 'text-muted-foreground',
        className,
      )}
    />
  )
}

export interface EditorDelPlanProps {
  entradas: EntradasDelPlan
  procedencia: EntradasVigentes['procedencia']
  /** El libro enlazado: de él salen las entradas sin guardar y el plan de gastos de captación. */
  libro: { nombre: string | null; modificadoEn: string | null }
}

export function EditorDelPlan({ entradas: iniciales, procedencia, libro }: EditorDelPlanProps) {
  const [entradas, setEntradas] = useState(iniciales)
  // Lo último que se pudo calcular: es lo que enseña la hoja.
  const [calculables, setCalculables] = useState(iniciales)
  const [guardadas, setGuardadas] = useState(procedencia.tipo === 'guardadas' ? iniciales : null)
  const [pidiendoClave, setPidiendoClave] = useState(false)
  const [errorDeClave, setErrorDeClave] = useState<string | null>(null)
  const [guardando, iniciarGuardado] = useTransition()

  const revision = useMemo(() => limpiarEntradas(entradas), [entradas])
  const plan = useMemo(() => calcularPlan(calculables), [calculables])
  const meses = useMemo(() => plan.meses.map(({ anio, mes }) => construirPeriodoMes(anio, mes)), [plan.meses])

  const cambiar = (siguientes: EntradasDelPlan) => {
    setEntradas(siguientes)
    if (limpiarEntradas(siguientes).ok) setCalculables(siguientes)
  }
  const cambiarMes = (k: number, cambio: (mes: EntradasDelPlan['meses'][number]) => EntradasDelPlan['meses'][number]) =>
    cambiar({ ...entradas, meses: entradas.meses.map((m, i) => (i === k ? cambio(m) : m)) })

  const guardar = (clave: string) =>
    iniciarGuardado(async () => {
      const resultado = await guardarPlan({ entradas, clave })
      if (resultado.ok) {
        setGuardadas(entradas)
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
          disabled={!revision.ok || guardadas === entradas || guardando}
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

      {/* Plegadas: mes a mes solo se teclean las ventas y su reparto. Las
          hipótesis se tocan de tarde en tarde. */}
      <details className="seccion-hoja mt-8">
        <summary className="eyebrow cursor-pointer">Hipótesis del plan: tasas, precios y churn</summary>
        <div className="mt-4 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {GRUPOS.map((grupo) => (
            <fieldset key={grupo.titulo} className="min-w-0">
              <legend className="text-sm font-medium">{grupo.titulo}</legend>
              <div className="mt-2 space-y-1.5">
                {grupo.variables.map(([id, nombre, formato]) => (
                  <label key={id} className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                    <span className="min-w-0">{nombre}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <Casilla
                        valor={entradas.variables[id]}
                        etiqueta={`${grupo.titulo}: ${nombre}`}
                        porcentaje={formato === 'porcentaje'}
                        onCambio={(valor) => cambiar({ ...entradas, variables: { ...entradas.variables, [id]: valor } })}
                        className="w-20"
                      />
                      <span className="cifra w-3" aria-hidden="true">
                        {SUFIJO[formato]}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </details>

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
        descripcion="Escribe la contraseña de captura para guardar las entradas del plan."
        onConfirmar={guardar}
        onCancelar={() => setPidiendoClave(false)}
      />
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
