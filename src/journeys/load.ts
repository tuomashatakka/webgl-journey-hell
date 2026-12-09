// A journey's code, by slug, loaded when it is needed: each is its own chunk,
// so a page carries one journey and the index carries none.

import type { JourneyDefinition } from '𑁦/journey/definition'


const LOADERS: Record<string, Loader> = {
  'liminal':            () => import('./liminal/journey'),
  'switchback':         () => import('./switchback/journey'),
  'natatorium':         () => import('./natatorium/journey'),
  'stairwell':          () => import('./stairwell/journey'),
  'skybridges':         () => import('./skybridges/journey'),
  'foundry':            () => import('./foundry/journey'),
  'hollow-orchard':     () => import('./hollow-orchard/journey'),
  'loop-line':          () => import('./loop-line/journey'),
  'scenic-route':       () => import('./scenic-route/journey'),
  'stillwater-service': () => import('./stillwater-service/journey'),
  'veilbreak':          () => import('./veilbreak/journey'),
}

type Loader = () => Promise<{ default: JourneyDefinition }>

/** The journey's definition, or null for a slug that names none. */
export async function loadJourney (slug: string): Promise<JourneyDefinition | null> {
  const load = LOADERS[slug]
  return load ? (await load()).default : null
}
