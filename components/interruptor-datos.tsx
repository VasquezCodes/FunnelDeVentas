/**
 * Reales o ejemplo, en la barra. Con el mismo dibujo que el selector de
 * vistas: dos estados excluyentes, los dos visibles. Es un enlace y no un
 * estado del cliente: los datos se leen en el servidor, y así la dirección
 * (`/?datos=ejemplo`) se puede compartir.
 */

import Link from 'next/link'
import { Database, FlaskConical, type LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

const OPCIONES: Array<{ ejemplo: boolean; etiqueta: string; href: string; Icono: LucideIcon }> = [
  { ejemplo: false, etiqueta: 'Reales', href: '/', Icono: Database },
  { ejemplo: true, etiqueta: 'Ejemplo', href: '/?datos=ejemplo', Icono: FlaskConical },
]

export function InterruptorDatos({ ejemplo }: { ejemplo: boolean }) {
  return (
    <nav aria-label="Datos" className="flex shrink-0 items-center gap-0.5 rounded-md bg-muted p-[3px]">
      {OPCIONES.map((o) => {
        const activa = o.ejemplo === ejemplo
        return (
          <Link
            key={o.etiqueta}
            href={o.href}
            aria-current={activa ? 'true' : undefined}
            className={cn(
              'flex h-8 items-center gap-1.5 rounded-md pr-3 pl-2 text-sm font-medium',
              'transition-[background-color,color,box-shadow] duration-200',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              activa ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
            style={{ transitionTimingFunction: 'var(--ease-fluid)' }}
          >
            <o.Icono strokeWidth={1.5} aria-hidden="true" className={cn('size-4 shrink-0', activa && 'text-brand')} />
            {o.etiqueta}
          </Link>
        )
      })}
    </nav>
  )
}
