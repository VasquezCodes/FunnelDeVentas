/**
 * Lo que las reglas leen de una oportunidad de HighLevel (API v2,
 * `GET /opportunities/search`). Es un subconjunto: la API trae más campos y
 * las reglas no los necesitan.
 */

import type { Canal } from '@/lib/tipos'

export interface CampoPersonalizado {
  id: string
  fieldValueDate?: number
  fieldValueArray?: string[]
  fieldValueString?: string
}

export interface Oportunidad {
  id: string
  name: string
  pipelineId: string
  pipelineStageId: string
  status: string
  source?: string | null
  createdAt: string
  lastStageChangeAt?: string | null
  contactId: string
  contact?: { tags?: string[] } | null
  customFields?: CampoPersonalizado[]
  attributions?: Record<string, unknown>[]
}

/** Los canales del plan, más el que no se pudo atribuir. */
export type CanalCrm = Canal | 'sin-identificar'

export const PIPELINE_11 = 'W3gMBpNxsCvJV5j38EsX'
export const PIPELINE_12 = '7wn63eSZv7hQEReQSDOk'
export const PIPELINE_2 = '6gTqij1a8kHlRuWknkeY'

/** Las oportunidades de los tres pipelines que cuenta el embudo. */
export interface Embudo {
  p11: Oportunidad[]
  p12: Oportunidad[]
  p2: Oportunidad[]
}
