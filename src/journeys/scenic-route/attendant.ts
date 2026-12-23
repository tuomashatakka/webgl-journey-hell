// The attendant (docs/the-attendant.md) in the rear-view mirror, and nowhere
// else. The first time he is looked for he is standing on the boot of the car,
// which is doing seventy; then the mirror is empty; then he is in the back seat.

import type { Standing } from '𐕣/gl/attendant'
import { Kind, getRoute, spanAt } from './course'
import type { ScenicView } from './kinematics'


/** The sections the mirror has him in, each in quarters: a place in the first and the third, nobody in the others. */
const HAUNTS: readonly Kind[] = [ Kind.COUNTY, Kind.COAST ]
const QUARTERS                = 4

/** How much of its quarter a sighting lasts, and how much of that the mirror takes to lose him. */
const SHOWN = 0.62
const GOES  = 0.06

/** Metres from the driver's eye: behind it, to its right, and his feet under it. */
const BOOT = { behind: 2.3, right: 0.3, under: 0.75 } as const
const SEAT = { behind: 1.15, right: 0.4, under: 1.5 } as const

/** Where the mirror has him, or null. */
export function standingBehind ({ s, camPos, carFwd, carRight, fogCol }: ScenicView): Standing | null {
  const span    = spanAt(getRoute(), s)
  const quarter = (s - span.s0) / (span.s1 - span.s0) * QUARTERS
  const into    = quarter % 1
  if (!HAUNTS.includes(span.section.kind) || Math.floor(quarter) % 2 === 1 || into > SHOWN)
    return null

  const { behind, right, under } = quarter < 2 ? BOOT : SEAT
  return {
    at: [
      camPos[0] - carFwd[0] * behind + carRight[0] * right,
      camPos[1] - carFwd[1] * behind - under,
      camPos[2] - carFwd[2] * behind + carRight[2] * right,
    ],
    air:  fogCol,
    haze: 0,
    tear: Math.max(0, (into - SHOWN + GOES) / GOES),
  }
}
