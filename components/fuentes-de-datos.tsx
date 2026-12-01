'use client'

/**
 * De dónde salen los reales, arriba a la derecha.
 *
 * Cerrado es una pastilla con las marcas y un punto de estado: verde si todo
 * llega al día, ámbar si alguna fuente se ha parado. Al pasar el ratón (o
 * pulsar, en el móvil) se abre el detalle: qué trae cada fuente y cuándo se
 * leyó por última vez.
 */

import { Popover } from '@base-ui/react/popover'

import type { AvisoSync } from '@/lib/reales/aviso'
import type { Fuente } from '@/lib/reales/fuentes'
import { LOGOS, PilaDeLogos } from '@/components/logos-fuentes'
import { cn } from '@/lib/utils'

export interface EstadoDeFuente extends AvisoSync {
  clave: Fuente
  nombre: string
}

const QUE_TRAE: Record<Fuente, string> = {
  ghl: 'Embudo: leads, llamadas, discoveries, propuestas y ventas',
  publicidad: 'Publicidad: inversión, impresiones y clics',
  odoo: 'Ingresos y gasto de captación, de las facturas',
}

function PuntoDeEstado({ nivel }: { nivel: AvisoSync['nivel'] }) {
  const color = nivel === 'ok' ? 'var(--estado-ok)' : 'var(--estado-alerta)'
  return (
    <span aria-hidden="true" className="relative flex size-2 shrink-0">
      {/* El latido solo cuando todo va bien: dice «en vivo» sin palabras. */}
      {nivel === 'ok' && (
        <span
          className="absolute inset-0 animate-ping rounded-full opacity-40 motion-reduce:hidden"
          style={{ backgroundColor: color }}
        />
      )}
      <span className="relative size-2 rounded-full" style={{ backgroundColor: color }} />
    </span>
  )
}

export function FuentesDeDatos({ fuentes }: { fuentes: EstadoDeFuente[] }) {
  if (fuentes.length === 0) return null

  const conIncidencia = fuentes.filter((f) => f.nivel === 'incidencia').length
  const nivel: AvisoSync['nivel'] = conIncidencia > 0 ? 'incidencia' : 'ok'
  const resumen =
    conIncidencia === 0 ? 'Al día' : conIncidencia === 1 ? '1 por revisar' : `${conIncidencia} por revisar`

  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={120}
        aria-label={`Fuentes de datos: ${resumen}`}
        className={cn(
          'flex h-9 shrink-0 items-center gap-2.5 cuenco-s border bg-card pr-3 pl-1.5',
          'transition-colors duration-200 hover:bg-[color-mix(in_oklab,var(--foreground)_4%,var(--card))]',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          'data-popup-open:bg-[color-mix(in_oklab,var(--foreground)_4%,var(--card))]',
        )}
        style={{ borderColor: 'var(--regla)' }}
      >
        <PilaDeLogos logos={fuentes.flatMap((f) => LOGOS[f.clave])} />
        <span className="hidden flex-col items-start gap-1 leading-none xl:flex">
          <span className="text-[0.625rem] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            Fuentes
          </span>
          <span className="text-xs font-medium text-foreground">{resumen}</span>
        </span>
        <PuntoDeEstado nivel={nivel} />
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={10} className="z-50">
          <Popover.Popup
            className={cn(
              'w-[min(22rem,calc(100vw-2rem))] cuenco-l border p-2',
              'origin-(--transform-origin) transition-[opacity,transform] duration-200 ease-(--ease-fluid)',
              'data-ending-style:scale-[0.98] data-ending-style:opacity-0',
              'data-starting-style:scale-[0.98] data-starting-style:opacity-0',
            )}
            style={{
              background: 'var(--popover)',
              borderColor: 'var(--regla)',
              boxShadow: 'var(--sombra-alta)',
            }}
          >
            <div className="px-3 pt-2.5 pb-2">
              <Popover.Title className="text-[0.625rem] font-medium tracking-[0.14em] text-muted-foreground uppercase">
                Datos en vivo de
              </Popover.Title>
              <Popover.Description className="mt-1 text-xs text-muted-foreground">
                Los reales llegan solos de cada sistema, sin teclearlos.
              </Popover.Description>
            </div>

            <ul className="flex flex-col">
              {fuentes.map((f) => (
                <li
                  key={f.clave}
                  className="flex items-start gap-3 rounded-[calc(var(--cuenco-l)-0.5rem)] px-3 py-2.5"
                  style={
                    f.nivel === 'incidencia'
                      ? { background: 'color-mix(in oklab, var(--estado-alerta) 7%, transparent)' }
                      : undefined
                  }
                >
                  <span className="mt-0.5 flex w-10 shrink-0 justify-start">
                    <PilaDeLogos logos={LOGOS[f.clave]} tamano="size-7" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium text-foreground">{f.nombre}</span>
                      <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                        {f.hace ? `hace ${f.hace}` : 'sin datos'}
                        <PuntoDeEstado nivel={f.nivel} />
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{QUE_TRAE[f.clave]}</span>
                    {f.nivel === 'incidencia' && (
                      <span className="mt-1.5 block text-xs leading-snug" style={{ color: 'var(--estado-alerta)' }}>
                        {f.texto}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
