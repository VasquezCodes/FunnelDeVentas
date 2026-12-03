import { Building2, FileText, Handshake, Link2, Mail, Megaphone, Radar, type LucideIcon } from 'lucide-react'

import type { Canal } from '@/lib/tipos'

/**
 * Un icono por canal, elegido por cómo llega el lead: la publicidad se
 * anuncia, la prospección rastrea, el referido llega de un apretón de manos,
 * el afiliado por una red que reparte, el contenido por algo que se publica,
 * la newsletter por correo y el interno desde dentro de la casa.
 *
 * Están los siete y no solo los que hoy llevan cifra: el icono es la segunda
 * señal de identidad del canal —la primera es el color— y en un tramo
 * estrecho es la ÚNICA que cabe. Un canal sin icono sería una mancha de
 * color sin nombre.
 */
export const ICONO_CANAL: Record<Canal, LucideIcon> = {
  publicidad: Megaphone,
  prospeccion: Radar,
  referidos: Handshake,
  afiliados: Link2,
  contenido: FileText,
  newsletter: Mail,
  interno: Building2,
}
