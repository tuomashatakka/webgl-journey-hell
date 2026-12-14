// The route's structure, declared once (𐕣/journey/timeline), and the escalation
// the three laps carry. Position is metres along the ring.
//
// Six chapters to a lap, three laps, and then the walk stops in front of what
// it has been walking toward. Nothing here is a table the shader mirrors: the
// simulation (kinematics.ts) evaluates these curves and uploads the answers.
// Every curve is a function of the distance walked and strictly rising, so a
// lap seam shows nothing: the world is periodic in the lap and only the rot
// tells one lap from the next.

import type { TimelineSpec } from '𐕣/journey/timeline'
import { clamp01, smoothstep } from '𐕣/math/scalar'
import { FINALE_HOLD, SNOW_AT } from './finale'

/**
 * The chapters of a lap: what each place is (the name the code and the spec
 * know it by, and the heading's until the simulation gives the hour its own),
 * their lengths in metres, and the walk's speed through each, metres a second.
 */
export const VEILBREAK_CHAPTERS = [
  { name: 'THE RED CONCOURSE', length: 168, speed: 6.4 },
  { name: 'THE RING ROAD', length: 192, speed: 7.6 },
  { name: 'BLACKWATER QUAY', length: 168, speed: 7 },
  { name: 'THE BROOD HALL', length: 144, speed: 5.6 },
  { name: 'THE LONG SPAN', length: 192, speed: 8 },
  { name: 'THE MOURNING', length: 168, speed: 6.2 },
] as const

/**
 * What the heading calls each hour: the eighteen chapters as the walk comes to
 * them, and the stop. The same place has a worse name every time round.
 */
export const VEILBREAK_HOURS = [
  'A RED ROOM HOLDING ITS BREATH',
  'THE GROUND FORGETS ITS WEIGHT',
  'A TIDE WITH NO MOON TO ANSWER',
  'A LULLABY FOR THE UNBORN',
  'THE LONG WAY OVER NOTHING',
  'A GARDEN OF PATIENT STONES',

  'THE PILLARS LEARN TO BREATHE',
  'A SKY HUNG HEAVY WITH HOUSES',
  'WHAT IS MOORED BELOW IS DREAMING',
  'SHELLS AS THIN AS EYELIDS',
  'THE CABLES UNCLASP THEIR HANDS',
  'THE STONES HAVE TURNED TO LISTEN',

  'WE WERE WALKING INSIDE ITS RIBS',
  'THE SLEEPER ON THE ROOFS WAKES',
  'A HARBOUR OF MOUTHS, SINGING',
  'DOWN THE THROAT OF THE HOUR',
  'ALL THAT HANGS REACHES FOR YOU',
  'THE MOURNERS WERE NEVER STONE',

  'NO HOUR ANSWERS TO ITS NAME',
] as const

/**
 * The hour the heading gives the first chapter. They are counted on round a
 * clock's face from there, so the nineteenth, the stop, is the second XII.
 */
const FIRST_HOUR = 6

/** Three times round what is left of the ring. */
const VEILBREAK_LAPS = 3

/** One lap, metres: 43 cells of 24 m, the pitch every repeated thing in the shader divides. */
export const VEILBREAK_LAP = VEILBREAK_CHAPTERS.reduce((t, c) => t + c.length, 0)

/** Where the walk stops. */
export const VEILBREAK_END = VEILBREAK_LAPS * VEILBREAK_LAP

/**
 * Seconds the ending plays at full picture before the signal's own clock
 * starts: the unravelling, the static, the white city and its tearing
 * (finale.ts). The picture begins to fail `CONFIG.signal.graceSeconds` after
 * that, with what came through the tears hanging over the city, moshed.
 */
const VEILBREAK_HOLD = FINALE_HOLD

/**
 * The lap the cliff's shelf lets go in, from zero, how far into that lap the
 * walk is when it does, metres, the seconds after that at which the first of
 * it (its middle block) is down at the road's level and the road begins to
 * go, and the seconds each block further from the middle is behind the last.
 */
export const VEILBREAK_FALL = { lap: 1, at: 206, lands: 3.6, step: 0.8 } as const

export const VEILBREAK_TIMELINE: TimelineSpec = {
  lap:       VEILBREAK_CHAPTERS.map(c => ({ name: c.name, length: c.length })),
  ending:    { kind: 'laps', laps: VEILBREAK_LAPS, hold: VEILBREAK_HOLD, stops: true },
  numbering: 'HOUR',
}

/** The hour of the k-th heading, from zero: VI, VII ... XII, I ... XII. */
export function hourOf (k: number): number {
  return (FIRST_HOUR - 1 + k) % 12 + 1
}

/** How far the rot has come, 0..1 over the three laps: linear in the distance walked. */
export function rotAt (laps: number): number {
  return clamp01(laps / VEILBREAK_LAPS)
}

/**
 * The black tide, metres against the route's floor. Fourteen metres down at
 * the start, a little over a metre under the quay's lip by the end of the
 * second lap, over the floor from the brood hall of the third; then `ended`
 * seconds of the ending bring it up a metre more, to the chest, as the static
 * comes up out of it.
 */
export function tideAt (laps: number, ended: number): number {
  const u = rotAt(laps)
  return -14 * (1 - u) ** 2.2 + 0.4 * u ** 8 + smoothstep(1, SNOW_AT + 2, ended) ** 1.5
}

/** How much of every floor stands under seepage, 0..1: the puddles join before the tide arrives to cover them. */
export function seepAt (laps: number): number {
  return 1 - Math.exp(-1.2 * laps)
}

/** How far the city has come down, 0..1: towers lean, sink and are bitten through. */
export function collapseAt (laps: number): number {
  const u = rotAt(laps)
  return u * u
}

/**
 * How far the picture has lost its way, 0..1. Nothing of it in the first
 * chapters, a little by the end of the first lap, most of it by the end of the
 * third; and `ended` seconds of the ending take what is left.
 */
export function lostAt (laps: number, ended: number): number {
  const u = rotAt(laps)
  return 0.72 * smoothstep(0.08, 1, u) ** 1.6 + 0.28 * smoothstep(0, 22, ended)
}

// perf: no draw and no state: six small pure functions of the distance walked,
// evaluated once a frame by the simulation. The shader mirrors none of them.
