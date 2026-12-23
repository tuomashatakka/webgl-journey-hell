// The attendant (docs/the-attendant.md) on the crown of the breakwater. He
// stands thirty metres ahead of the rider, and goes on being thirty metres ahead,
// not walking, down the whole of the wall; and where the wall has gone down into
// the sea he is at the same height, over the water.

import type { Standing } from '𐕣/gl/attendant'
import { smoothstep } from '𐕣/math/scalar'
import { BREAKWATER } from './breakwater'
import type { Act } from './timeline'


const AHEAD = 27

/** His feet over the crest: on the coping of its wave wall. */
const LIFT = 2.4

/** The seconds of the act he is there for, and how long the picture takes to lose him. */
const FROM = 3
const TO   = 25
const GOES = 0.8

const AIR = [ 0.36, 0.39, 0.39 ] as const

/** Where he is, `local` seconds into the act, for an eye at `eye`; or null. */
export function standingOnTheWall (act: Act, local: number, eye: readonly number[]): Standing | null {
  if (act !== 'breakwater' || local < FROM || local > TO)
    return null
  return {
    at:   [ BREAKWATER.wall + 1.6, BREAKWATER.top + LIFT, eye[2] - AHEAD ],
    air:  AIR,
    haze: 0.18,
    tear: smoothstep(TO - GOES, TO, local),
  }
}
