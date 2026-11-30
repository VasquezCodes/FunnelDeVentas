'use client'

/**
 * El tablero.
 *
 * ── La forma ─────────────────────────────────────────────────────────────
 * Arriba, el título y el mes con las cuatro cifras que lo resumen. Debajo,
 * las cuatro secciones de análisis en un carrusel, ocupando el mismo sitio.
 *
 * La cabecera NO se desliza. Es la respuesta a «¿cómo vamos?» y tiene que
 * estar siempre delante; lo que rota es el detalle, que es lo que se
 * consulta de una cosa cada vez.
 *
 * ── El orden del carrusel es un argumento ────────────────────────────────
 * Embudo → Canales → Ingresos → Histórico. Es la secuencia en que alguien
 * investiga un mes malo: dónde se rompió, por qué, qué costó, y si viene
 * pasando. No es un orden alfabético ni estético.
 */

import { useMemo, useState } from 'react'
import { ChartLine, Coins, Funnel, Magnet, TriangleAlert } from 'lucide-react'

import type { Indicador, Meta, Periodo, Real, TasaDelPlan, TipoPeriodo } from '@/lib/tipos'
import { compararTodos } from '@/lib/comparacion'
import { compararPeriodos } from '@/lib/periodos'
import { filasDeCanal, canalMasDeteriorado } from '@/lib/canales'
import { idsDeQuincenas } from '@/lib/reales/mes'

import { Chasis, type Vista } from '@/components/chasis'
import { DialogoConfirmar } from '@/components/dialogo-confirmar'
import { periodoInicial } from '@/components/periodo-inicial'
import { SelectorPeriodo } from '@/components/selector-periodo'
import { CabeceraMes } from '@/components/cabecera-mes'
import { Carrusel, type Panel } from '@/components/carrusel'
import { Embudo } from '@/components/embudo'
import { Canales } from '@/components/canales'
import { Dinero } from '@/components/dinero'
import { Tendencias } from '@/components/tendencias'
import type { PuntoDeSerie } from '@/components/graficos/fichas'
import { CapturaManual } from '@/components/captura-manual'
import { guardarMes } from '@/app/captura/acciones'

export interface DatosPrecargados {
  indicadores: Indicador[]
  periodos: Periodo[]
  metasPorPeriodo: Record<string, Meta[]>
  realesPorPeriodo: Record<string, Real[]>
  /** Las tasas del plan (hoja «Variables»). */
  tasas?: TasaDelPlan[]
  /** De dónde salieron las cifras del plan. Del pie solo queda el aviso de filas perdidas. */
  procedencia?: {
    libro: string
    modificadoEn: string
    meses: number
    incidencias: string[]
  } | null
  /** Por qué no se pudieron leer los resultados guardados, o null. */
  errorReales?: string | null
  /** Cómo fue la última sincronización de cada fuente (lib/reales/aviso.ts). */
  avisosSync?: { nivel: 'ok' | 'incidencia'; texto: string }[]
  /** La fecha de hoy (ISO), según el servidor. */
  hoy?: string
}

/** Sin tasas: una constante, para que el valor por defecto no cambie en cada render. */
const SIN_TASAS: TasaDelPlan[] = []

/** Indicadores que tiene sentido graficar en la serie temporal. */
const GRAFICABLES = new Set(['embudo', 'dinero', 'captacion'])

export function Tablero({
  indicadores,
  periodos,
  metasPorPeriodo,
  realesPorPeriodo,
  tasas = SIN_TASAS,
  procedencia = null,
  errorReales = null,
  avisosSync = [],
  hoy,
}: DatosPrecargados) {
  const [vista, setVista] = useState<Vista>('tablero')
  const [tipo, setTipo] = useState<TipoPeriodo>('mes')
  /** Casillas cambiadas y sin guardar en la captura. */
  const [pendientes, setPendientes] = useState(0)

  const porTipo = useMemo(
    () => periodos.filter((p) => p.tipo === tipo).sort((a, b) => compararPeriodos(b, a)),
    [periodos, tipo],
  )

  /** Periodos con resultado capturado. El selector los marca. */
  const conDato = useMemo(
    () =>
      new Set(
        periodos.filter((p) => (realesPorPeriodo[p.id] ?? []).length > 0).map((p) => p.id),
      ),
    [periodos, realesPorPeriodo],
  )

  /** Se abre en el periodo de hoy. El porqué y sus respaldos, en el módulo. */
  const periodoPorDefecto = useMemo(
    () => periodoInicial(porTipo, conDato, hoy),
    [porTipo, conDato, hoy],
  )

  const [periodoId, setPeriodoId] = useState<string>(periodoPorDefecto)

  /**
   * Al cambiar de grano el periodo elegido deja de existir —'2026-09' no está
   * entre las quincenas— y hay que sustituirlo.
   *
   * El respaldo era «el primero de la lista», y como la lista va de más
   * reciente a más antigua, pulsar «Quincena» mientras mirabas septiembre de
   * 2026 te dejaba en la segunda quincena de diciembre de 2028: el otro
   * extremo del plan, tres años más allá y sin un solo dato.
   *
   * Lo que se espera es quedarse donde estabas, solo que con otro grano. Por
   * eso se busca primero un periodo del MISMO mes; solo si no lo hay se cae
   * al periodo por defecto, que es el de hoy.
   *
   * Se corrige durante el render y no en un efecto, que es el patrón que
   * documenta React para ajustar estado derivado: así no se llega a pintar un
   * fotograma con el periodo equivocado.
   */
  const anterior = periodos.find((p) => p.id === periodoId)
  const periodo =
    porTipo.find((p) => p.id === periodoId) ??
    (anterior
      ? porTipo.find((p) => p.anio === anterior.anio && p.mes === anterior.mes)
      : undefined) ??
    porTipo.find((p) => p.id === periodoPorDefecto) ??
    porTipo[0]

  if (periodo && periodo.id !== periodoId) setPeriodoId(periodo.id)

  const comparativas = useMemo(() => {
    if (!periodo) return []
    return compararTodos(
      indicadores,
      metasPorPeriodo[periodo.id] ?? [],
      realesPorPeriodo[periodo.id] ?? [],
    )
  }, [indicadores, periodo, metasPorPeriodo, realesPorPeriodo])

  /**
   * Solo los indicadores de cabecera: las etapas del embudo, el ingreso y la
   * captación. El catálogo tiene 52 filas, pero 21 son desgloses por canal y
   * 12 son insumos. Contarlas todas para marcar el raíl asustaría sin
   * informar: la mitad serían los canales que el plan deja sin asignar, que
   * no están fuera de plan — están vacíos.
   */
  const cabeceras = useMemo(
    () =>
      comparativas.filter(
        (c) =>
          c.indicador.etapa !== null ||
          c.indicador.id === 'ingreso-total' ||
          c.indicador.id === 'captacion-total',
      ),
    [comparativas],
  )

  const canales = useMemo(() => filasDeCanal(comparativas), [comparativas])
  const canalCaro = useMemo(() => canalMasDeteriorado(canales), [canales])

  const graficables = useMemo(
    () => indicadores.filter((i) => i.grupo && GRAFICABLES.has(i.grupo) && !i.canal),
    [indicadores],
  )

  const serie: PuntoDeSerie[] = useMemo(
    () =>
      periodos
        .filter((p) => p.tipo === 'mes')
        .sort(compararPeriodos)
        .map((p) => ({
          periodo: p,
          comparativas: compararTodos(
            indicadores,
            metasPorPeriodo[p.id] ?? [],
            realesPorPeriodo[p.id] ?? [],
          ),
        })),
    [periodos, indicadores, metasPorPeriodo, realesPorPeriodo],
  )

  /**
   * La historia de las fichas del Embudo, los Canales y el Dinero: los
   * periodos del grano elegido, en orden, con sus comparativas. En meses es
   * la misma serie de arriba; si algún día el plan trae quincenas, las
   * fichas las recorren de quincena en quincena. La Serie sigue mensual.
   */
  const serieDelTipo: PuntoDeSerie[] = useMemo(
    () =>
      tipo === 'mes'
        ? serie
        : porTipo
            .slice()
            .sort(compararPeriodos)
            .map((p) => ({
              periodo: p,
              comparativas: compararTodos(
                indicadores,
                metasPorPeriodo[p.id] ?? [],
                realesPorPeriodo[p.id] ?? [],
              ),
            })),
    [tipo, serie, porTipo, indicadores, metasPorPeriodo, realesPorPeriodo],
  )

  const [indicadorTendencia, setIndicadorTendencia] = useState<string>(
    () => graficables.find((i) => i.id === 'ingreso-total')?.id ?? graficables[0]?.id ?? '',
  )

  /**
   * Con cambios sin guardar en la captura, cambiar de mes, de grano o de
   * vista pregunta antes de perderlos: son hasta 104 casillas por mes.
   *
   * La pregunta la hace un cuadro de la propia app (`DialogoConfirmar`) y no
   * `window.confirm`, así que la respuesta ya no llega en el acto: en vez de
   * preguntar «¿puedo?», se guarda lo que se iba a hacer y se ejecuta cuando
   * la persona confirma. Sin cambios pendientes no se pregunta nada.
   */
  const [salidaPendiente, setSalidaPendiente] = useState<(() => void) | null>(null)

  const alSalir = (hazlo: () => void) => {
    if (pendientes === 0) {
      hazlo()
      return
    }
    // Se guarda en una función que devuelve la función: `setState` llama a lo
    // que le pases si es una función, y guardaría su resultado en vez de ella.
    setSalidaPendiente(() => hazlo)
  }

  const confirmarSalida = () => {
    salidaPendiente?.()
    setSalidaPendiente(null)
    // Lo pendiente deja de estarlo: lo tecleado se descarta al cambiar de
    // periodo o de vista, y si no se pusiera a cero la siguiente salida
    // volvería a preguntar por unos cambios que ya no existen.
    setPendientes(0)
  }

  const cambiarPeriodo = (id: string) => alSalir(() => setPeriodoId(id))
  const cambiarTipo = (t: TipoPeriodo) => alSalir(() => setTipo(t))
  const cambiarVista = (v: Vista) => {
    if (v === vista) return
    alSalir(() => setVista(v))
  }

  /**
   * ¿El plan trae quincenas?
   *
   * Hoy no: el Excel tiene 33 columnas mensuales y nada más. Y el conmutador
   * Mes/Quincena no era inofensivo — al pulsar «Quincena» la lista quedaba
   * vacía, `periodo` se volvía undefined y la vista entera caía al mensaje
   * de «el plan no trajo ningún periodo». Se pinta solo si hay de los dos.
   *
   * La capacidad no se ha quitado: en cuanto una fuente entregue quincenas,
   * el conmutador reaparece solo.
   */
  const hayVariosTipos = useMemo(
    () => new Set(periodos.map((p) => p.tipo)).size > 1,
    [periodos],
  )

  const controles = periodo ? (
    <SelectorPeriodo
      periodos={porTipo}
      actual={periodo}
      onCambiar={cambiarPeriodo}
      tipo={tipo}
      onCambiarTipo={cambiarTipo}
      conDato={conDato}
      hayVariosTipos={hayVariosTipos}
    />
  ) : null

  if (!periodo) {
    return (
      <Chasis vista={vista} onCambiarVista={cambiarVista}>
        <p className="text-muted-foreground">
          El plan no trajo ningún periodo. Revisa la conexión con el Excel.
        </p>
      </Chasis>
    )
  }

  /**
   * Se captura por mes. Si el tablero está en la vista Quincena, se abre el
   * mes de esa quincena.
   */
  const mesCaptura =
    periodo.tipo === 'mes'
      ? periodo
      : (periodos.find(
          (p) => p.tipo === 'mes' && p.anio === periodo.anio && p.mes === periodo.mes,
        ) ?? null)

  /**
   * El aviso de cambios sin guardar. Se monta en las DOS salidas del
   * componente: la pregunta se dispara desde la captura, pero también desde
   * el tablero —cambiar de mes tras volver sin guardar—, y un cuadro montado
   * en una sola rama no aparecería en la otra.
   */
  const avisoSalir = (
    <DialogoConfirmar
      abierto={salidaPendiente !== null}
      titulo="Hay cambios sin guardar"
      descripcion={
        pendientes === 1
          ? 'Has cambiado 1 cifra y no la has guardado. Si sales ahora se pierde.'
          : `Has cambiado ${pendientes} cifras y no las has guardado. Si sales ahora se pierden.`
      }
      accion="Salir sin guardar"
      cancelar="Seguir editando"
      onConfirmar={confirmarSalida}
      onCancelar={() => setSalidaPendiente(null)}
    />
  )

  if (vista === 'captura' && mesCaptura) {
    const [idQ1, idQ2] = idsDeQuincenas(mesCaptura.id)
    return (
      <Chasis vista={vista} onCambiarVista={cambiarVista} controles={controles}>
        {avisoSalir}
        <CapturaManual
          mes={mesCaptura}
          periodoActivo={periodo}
          indicadores={indicadores}
          metasQ1={metasPorPeriodo[idQ1] ?? []}
          metasQ2={metasPorPeriodo[idQ2] ?? []}
          realesQ1={realesPorPeriodo[idQ1] ?? []}
          realesQ2={realesPorPeriodo[idQ2] ?? []}
          tasas={tasas}
          plan={procedencia ? { libro: procedencia.libro, modificadoEn: procedencia.modificadoEn } : null}
          // Guardar reemplaza las dos quincenas enteras: si no se pudo leer lo
          // guardado, guardar ahora borraría lo que no se ha cargado.
          bloqueo={
            errorReales
              ? 'No se puede guardar: los resultados guardados no se pudieron leer, y guardar ahora borraría lo que no se ha cargado.'
              : null
          }
          onGuardar={(q1, q2, clave) => guardarMes({ mesId: mesCaptura.id, q1, q2, clave })}
          onCambiosPendientes={setPendientes}
        />
      </Chasis>
    )
  }

  /** ¿Alguna etapa del embudo cerró fuera de plan? Marca el raíl. */
  const embudoAvisa = cabeceras.some((c) => c.indicador.etapa !== null && c.estado === 'fuera')
  const dineroAvisa = comparativas.find((c) => c.indicador.id === 'ingreso-total')?.estado === 'fuera'

  /*
   * Cada icono del raíl nombra la pregunta de su sección, no el tipo de
   * gráfico que la contesta: el embudo para dónde se estrecha, un imán para
   * la captación —de dónde vienen los leads—, monedas para el ingreso y una
   * línea en el tiempo para saber si viene pasando.
   */
  const paneles: Panel[] = [
    {
      id: 'embudo',
      clave: 'Embudo',
      icono: Funnel,
      titulo: 'Comparativa mes a mes',
      avisa: embudoAvisa,
      contenido: (
        <Embudo
          serie={serieDelTipo}
          periodoId={periodo.id}
          tasas={tasas}
          onCambiarPeriodo={cambiarPeriodo}
        />
      ),
    },
    {
      id: 'canales',
      clave: 'Canales',
      icono: Magnet,
      titulo: 'Procedencia y coste de captación',
      // Sin subtítulo se pierde la frase que decía QUÉ canal se ha encarecido.
      // El punto del raíl sigue avisando de que hay algo que mirar, y el
      // canal concreto se ve al entrar, en su celda.
      avisa: canalCaro !== null,
      contenido: <Canales serie={serieDelTipo} periodoId={periodo.id} tasas={tasas} />,
    },
    {
      id: 'dinero',
      clave: 'Ingresos',
      icono: Coins,
      titulo: 'Ventas e ingresos recurrentes',
      avisa: dineroAvisa,
      contenido: <Dinero serie={serieDelTipo} periodoId={periodo.id} />,
    },
    {
      id: 'serie',
      clave: 'Histórico',
      icono: ChartLine,
      titulo: 'Si es un mal mes o una tendencia',
      contenido: (
        <Tendencias
          serie={serie}
          indicadorId={indicadorTendencia}
          periodoId={periodo.id}
          onCambiarIndicador={setIndicadorTendencia}
          indicadores={graficables}
        />
      ),
    },
  ]

  return (
    <Chasis vista={vista} onCambiarVista={cambiarVista} controles={controles}>
      {avisoSalir}
      <div className="flex flex-col gap-8">
        <CabeceraMes periodo={periodo} comparativas={comparativas} />
        {errorReales && <AvisoReales motivo={errorReales} />}
        {avisosSync.length > 0 && (
          <div className="flex flex-col gap-1">
            {avisosSync.map((a) => (
              <AvisoSync key={a.texto} {...a} />
            ))}
          </div>
        )}
        <Carrusel paneles={paneles} />
        {procedencia && procedencia.incidencias.length > 0 && (
          <AvisoIncidencias incidencias={procedencia.incidencias} />
        )}
      </div>
    </Chasis>
  )
}

/* ── Incidencias────────────────────────────────────────────────────────── */

/**
 * Filas del catálogo que no aparecieron en el Excel. Es lo único que queda
 * del antiguo pie de procedencia: una fila perdida deja una cifra en blanco
 * sin avisar, y eso sí hay que decirlo. Si no falta ninguna, no se pinta.
 */
function AvisoIncidencias({ incidencias }: { incidencias: string[] }) {
  return (
    <p
      className="flex items-start gap-2 text-xs leading-relaxed"
      style={{ color: 'var(--estado-alerta)' }}
    >
      {/* Ámbar y no carmín: es un aviso, y los avisos llevan su estado. */}
      <TriangleAlert strokeWidth={1.5} aria-hidden="true" className="mt-[0.1rem] size-4 shrink-0" />
      <span>
        {incidencias.length} filas del catálogo no se encontraron en el Excel (
        {incidencias.slice(0, 4).join(', ')}
        {incidencias.length > 4 ? '…' : ''}). Puede que las hayan renombrado.
      </span>
    </p>
  )
}

/**
 * Los resultados guardados no se pudieron leer. Se dice, y el tablero enseña
 * el plan sin reales: nunca se cae a datos de ejemplo.
 */
function AvisoReales({ motivo }: { motivo: string }) {
  return (
    <p
      className="flex items-start gap-2 text-xs leading-relaxed"
      style={{ color: 'var(--estado-alerta)' }}
    >
      <TriangleAlert strokeWidth={1.5} aria-hidden="true" className="mt-[0.1rem] size-4 shrink-0" />
      <span>
        No se pudieron leer los resultados guardados ({motivo}). El tablero enseña el plan sin
        reales.
      </span>
    </p>
  )
}

/** Cuándo se leyó una fuente por última vez; en ámbar si falló, lleva más de una hora sin leerse o sus datos se pararon. */
function AvisoSync({ nivel, texto }: { nivel: 'ok' | 'incidencia'; texto: string }) {
  return (
    <p
      className="flex items-center gap-2 text-xs text-muted-foreground"
      style={nivel === 'incidencia' ? { color: 'var(--estado-alerta)' } : undefined}
    >
      {nivel === 'incidencia' && (
        <TriangleAlert strokeWidth={1.5} aria-hidden="true" className="size-4 shrink-0" />
      )}
      {texto}
    </p>
  )
}
