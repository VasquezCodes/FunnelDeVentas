/**
 * El plan de ventas: lo que se teclea arriba y la hoja calculada debajo.
 *
 * Es la hoja «Plan de Ventas» del libro, pero viva: las entradas se editan
 * aquí y el plan se recalcula al teclear (lib/plan/calculo.ts).
 */

import type { Metadata } from 'next'
import { connection } from 'next/server'
import { TriangleAlert } from 'lucide-react'

import { EditorDelPlan } from '@/components/editor-del-plan'
import { entradasVigentes, type EntradasVigentes } from '@/lib/plan/entradas-guardadas'

export const metadata: Metadata = { title: 'Plan de ventas' }

export default async function PaginaDelPlan() {
  // Lo guardado tiene que verse al recargar, no cuando caduque una caché.
  await connection()

  let vigentes: EntradasVigentes
  try {
    vigentes = await entradasVigentes()
  } catch (error) {
    return (
      <main className="mx-auto flex min-h-screen max-w-184 flex-col justify-center px-6 py-16">
        <div className="flex items-start gap-3">
          <TriangleAlert
            strokeWidth={1.5}
            className="mt-0.5 size-5 shrink-0"
            style={{ color: 'var(--estado-alerta)' }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h1 className="font-display text-xl leading-tight font-semibold tracking-tight">
              No se pudieron leer las entradas del plan
            </h1>
            <p className="cifra mt-3 text-xs leading-relaxed wrap-break-word text-muted-foreground">
              {error instanceof Error ? error.message : String(error)}
            </p>
          </div>
        </div>
      </main>
    )
  }

  return <EditorDelPlan entradas={vigentes.entradas} procedencia={vigentes.procedencia} />
}
