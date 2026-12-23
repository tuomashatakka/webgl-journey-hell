import { CHORD_BAY, JUNCTION_BAY, REJOIN_BAY } from '../stations'
import type { Bay } from '../stations'


/**
 * What can be seen of the line from inside each of its bays, by bay id.
 *
 * Reach alone (scene.ts) draws every bay within 420 m, and on a ring that is
 * mostly bays with rock between them and the eye. An enclosed bay is seen
 * through from one mouth to the other and no further, so the walk out from the
 * eye's bay, each way round, goes on through the open air and through one
 * enclosed bay, and stops inside the next. The chord hangs between the two
 * bays it joins: it is seen from wherever either is, and sees what both do.
 */
export function sightLines (bays: Bay[]): Set<number>[] {
  const n    = bays.length
  const from = bays.map((_, i) => {
    const seen = new Set([ i ])
    for (const step of [ 1, n - 1 ])
      for (let k = 1, passed = 0; k < n && passed < 2; k++) {
        const j = (i + k * step) % n
        seen.add(j)
        passed += bays[j].open > 0 ? 0 : 1
      }
    return seen
  })
  for (const seen of from)
    if (seen.has(JUNCTION_BAY) || seen.has(REJOIN_BAY))
      seen.add(CHORD_BAY.id)
  from[CHORD_BAY.id] = new Set([ CHORD_BAY.id, ...from[JUNCTION_BAY], ...from[REJOIN_BAY] ])
  return from
}
