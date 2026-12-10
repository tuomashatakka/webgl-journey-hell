// Every journey, in channel order, as the index and the title card know them:
// metadata only, so listing them loads none of them. A journey's code is
// loaded by slug (./load) when a page or the broadcast needs it.
//
// Adding a journey = a folder with journey.ts and meta.ts, one line here, one
// line in ./load, a poster and a spec (docs/adding-a-journey.md).

import type { JourneyMeta } from '𐕣/journey/definition'
import liminal from './liminal/meta'
import switchback from './switchback/meta'
import natatorium from './natatorium/meta'
import stairwell from './stairwell/meta'
import skybridges from './skybridges/meta'
import foundry from './foundry/meta'
import hollowOrchard from './hollow-orchard/meta'
import loopLine from './loop-line/meta'
import scenicRoute from './scenic-route/meta'
import stillwaterService from './stillwater-service/meta'
import veilbreak from './veilbreak/meta'


export const JOURNEYS: readonly JourneyMeta[] = [
  liminal,
  switchback,
  natatorium,
  stairwell,
  skybridges,
  foundry,
  hollowOrchard,
  loopLine,
  scenicRoute,
  stillwaterService,
  veilbreak,
]

export function journeyMeta (slug: string): JourneyMeta | undefined {
  return JOURNEYS.find(j => j.slug === slug)
}
