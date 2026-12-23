// The attendant (docs/the-attendant.md) on PLATFORM SIX. He stands behind the row
// of columns; the train brings one of them across him, and when it has gone by
// there is nobody there, and somebody further down the platform.

import type { Standing } from '𐕣/gl/attendant'
import type { BaySpan } from './stations'
import type { ClosedCurve } from '𐕣/geometry/curve'
import { Theme } from './stations'


/** The columns, as dressing.ts sets them: the first one's distance into the bay, their spacing, their distance off the rails. */
const FIRST   = 4.5
const SPACING = 9
const COLUMN  = 4.7
const DECK    = 0.92

/** Where he stands: this far off the rails, and this far past his column. */
const STAND = 6.4
const PAST  = 3

/** The columns he stands behind, in the order they take him. */
const BEHIND = [ 5, 9, 13, 17 ]

/** He is not drawn further off than this. */
const REACH = 70

/** Where the train is when column `c` (a distance along the line) is square across him. */
function wipedAt (c: number): number {
  const share = COLUMN / STAND
  return c - PAST * share / (1 - share)
}

/** Where he is for a train at `s`, or null. */
export function standingAt (curve: ClosedCurve, spans: readonly BaySpan[], s: number, medium: ArrayLike<number>): Standing | null {
  const bay = spans.find(b => b.bay.theme === Theme.STATION && s >= b.s0 && s < b.s1)
  if (!bay)
    return null

  const column = BEHIND.map(k => bay.s0 + FIRST + k * SPACING).find(c => s < wipedAt(c) && c < bay.s1 - 3)
  if (column === undefined || column + PAST - s > REACH)
    return null

  const { pos, right, up } = curve.frameAtDistance(column + PAST)
  return {
    at:   [ pos.x + right.x * STAND + up.x * DECK, pos.y + right.y * STAND + up.y * DECK, pos.z + right.z * STAND + up.z * DECK ],
    air:  [ medium[0], medium[1], medium[2] ],
    haze: 1 - Math.exp(-medium[3] * (column + PAST - s)),
    tear: 0,
  }
}
