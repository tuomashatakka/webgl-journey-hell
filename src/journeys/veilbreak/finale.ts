// The finale: what the walk comes to once it has stopped. The static comes up
// out of the tide over everything, the picture goes white, and a scan going
// out from where the walk stands resolves, out of the white, a clean white city
// of needles: the walk is on the top terrace of one of them, and the scan goes
// on going out over it. A few seconds of that, and the sky over it tears:
// black inside, violet at the lips, and the black runs down it; what was
// behind the veil the whole way comes through the tears, and the picture is
// moshed to pieces.
//
// All of it is counted in seconds after the stop (`ended`, kinematics.ts). The
// simulation works out what of it is on and uploads it (uFinale); the shader
// (glsl/utopia, glsl/rip), the damage (glitch.ts), the glass (lens.ts) and
// the soundtrack take these constants for the rest.

import { smoothstep } from '𐕣/math/scalar'

/** The static: seconds after the stop at which it comes up out of the tide, and how long it takes to climb over the sky. */
export const SNOW_AT   = 7.5
export const SNOW_RISE = 4.5

/** The white: when the static begins to go to it, and when it is whole and the white city is there under it. */
export const WHITE_FROM = 10.6
export const UTOPIA_AT  = 12.4

/**
 * Seconds into the white city: the white gone from the eye (the first scan
 * goes on out, resolving the city as it goes), the sky tearing, what is
 * behind it coming through, and the mosh, which takes MOSH_RAMP to be whole.
 */
export const SETTLE    = 0.7
export const RIP_AT    = 4.6
export const REACH_AT  = 6.6
export const MOSH_AT   = 10.6
export const MOSH_RAMP = 7

/** Seconds after RIP_AT at which each of the three tears begins: the long one ahead, one high on the left, one low on the right. */
export const TEARS = [ 0, 1.7, 3.1 ] as const

/** A scan goes out from the terrace every PULSE seconds, SCAN metres a second. */
export const PULSE = 2.2
export const SCAN  = 900

/** The terrace: its floor, metres over the white city's ground, its radius, and how far in from its edge the walk stands. */
export const TERRACE   = 342
export const TERRACE_R = 7
export const BACK      = 2.6

/** Seconds the ending holds the picture before the signal's own clock starts: until the mosh is well in. */
export const FINALE_HOLD = UTOPIA_AT + MOSH_AT + 4

/**
 * How calm the ending is `ended` seconds after the stop, 0..1: the heart, the
 * dark in the mix and the hardness of the film settle as the static goes
 * white, are gone in the white city, and come back as the sky tears.
 */
export function calmAt (ended: number): number {
  return smoothstep(SNOW_AT + 2, UTOPIA_AT, ended) * (1 - smoothstep(UTOPIA_AT + RIP_AT, UTOPIA_AT + MOSH_AT + 3, ended))
}

/**
 * How still the picture is, 0..1: no twitch and no damage from as the static
 * goes white until the mosh, whatever the sky does.
 */
export function stillAt (ended: number): number {
  return smoothstep(SNOW_AT + 2, UTOPIA_AT, ended) * (1 - smoothstep(UTOPIA_AT + MOSH_AT - 1, UTOPIA_AT + MOSH_AT + 2, ended))
}

// perf: no draw and no state: constants, and two small pure functions the
// simulation calls once a frame. The damage mirrors the stillness with these
// same numbers (glitch.ts).
