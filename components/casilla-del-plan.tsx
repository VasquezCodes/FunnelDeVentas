'use client'

/**
 * La casilla numérica del plan: la de cada mes en la hoja y la de cada
 * hipótesis. Guarda como texto lo que se teclea —«0,» es un estado real a
 * medio escribir— y sube el número a cada cambio.
 */

import { useState } from 'react'

import { Input } from '@/components/ui/input'
import { aNumero } from '@/lib/plan/casilla'
import { cn } from '@/lib/utils'

/** Hasta cuatro decimales: un reparto de un tercio es 33,3333 %. */
const PATRON_DECIMAL = /^\d*(?:[.,]\d{0,4})?$/
const PATRON_ENTERO = /^\d*$/

export const comoTexto = (valor: number) => String(Number(valor.toFixed(4))).replace('.', ',')

interface CasillaProps {
  valor: number
  etiqueta: string
  /** El valor es una fracción y se teclea en puntos: 0,65 ↔ «65». */
  porcentaje?: boolean
  entero?: boolean
  onCambio: (valor: number) => void
  className?: string
}

export function Casilla({ valor, etiqueta, porcentaje, entero, onCambio, className }: CasillaProps) {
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
