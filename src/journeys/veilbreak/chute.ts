// The way down into the brood hall. The quay's end is heaped up against the
// hall's berm, and the walk climbs the heap to a terrace at its foot; in the
// terrace, under the berm's face, is a hole, and the hole is a chute: a tube
// that falls through the berm, steep as a slide, to the hall's floor. The walk
// slows at the lip and looks away from it, as if there were another way, and
// the crust it is standing on gives: it drops a notch and goes down the chute,
// and the chute puts it out into the hall.
//
// The simulation (kinematics.ts) walks the heap and slides the chute, and the
// shader (glsl/chute.ts) builds both, from these numbers: metres into the
// quay's band along the route, and metres up from the route's floor.

import { smoothstep } from '𐕣/math/scalar'

/** The heap: level ground until MOUND_FROM, then up to a terrace MOUND metres high by MOUND_TO (24 degrees at the steepest). */
export const MOUND_FROM = 120
export const MOUND_TO   = 150
export const MOUND      = 9

/** The berm's face, where it stands on the terrace; it leans back BERM_LEAN of a metre a metre, up to its top. */
export const BERM_FACE = 155
export const BERM_LEAN = 0.35
export const BERM_TOP  = 14

/**
 * The chute: its floor lies level under the terrace, CHUTE_TOP up, from a
 * metre and a half behind CHUTE_AT; from there it falls to the hall's floor at
 * CHUTE_TO, leaving the lip at 30 degrees, 53 at its steepest and 10 at its
 * foot; and it is CHUTE_R round.
 */
export const CHUTE_AT  = 151.5
export const CHUTE_TO  = 160
export const CHUTE_TOP = 8.6
export const CHUTE_R   = 2.2

/** The chute's fall at its lip and at its foot, as gradients. */
export const CHUTE_LIP_SLOPE  = -Math.tan(Math.PI / 6)
export const CHUTE_FOOT_SLOPE = -Math.tan(Math.PI / 18)

/** The crust over the chute's top end, from its back to LIP: what the walk is standing on when it gives. */
export const LIP = 152.8

/** Seconds the crust takes to give once it starts to, and the drop's onto the chute's floor after it. */
export const CRACK = 0.35
export const DROP  = 0.3

/** How high the ground the walk climbs is, `z` metres into the quay's band. */
export function moundAt (z: number): number {
  return MOUND * smoothstep(MOUND_FROM, MOUND_TO, z)
}

/** How high the chute's floor is, `z` metres into the quay's band: a cubic (Hermite) from the lip to the foot, level either side. */
export function chuteFloor (z: number): number {
  const l = CHUTE_TO - CHUTE_AT
  const s = Math.min(1, Math.max(0, (z - CHUTE_AT) / l))
  return ((2 * s - 3) * s * s + 1) * CHUTE_TOP + ((s - 2) * s + 1) * s * l * CHUTE_LIP_SLOPE + (s - 1) * s * s * l * CHUTE_FOOT_SLOPE
}

// perf: no draw: constants, and two closed forms the simulation asks once a frame.
