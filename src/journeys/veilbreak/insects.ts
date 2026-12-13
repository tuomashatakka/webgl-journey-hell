// What walks on the glass. Now and then an insect is on the lens: a fly lands
// on it out of the air, or a roach comes in over its top or bottom edge. It
// walks about in darts, stops to turn on the spot or to clean itself, and
// leaves: the fly takes off from the glass toward whoever is looking and is
// gone past them, the roach goes out over the nearer edge, and the one a slip
// puts there (`sudden`) is not there from one frame to the next.
//
// Each visit begins when the walk passes its mark (kinematics.ts). After that
// it is a pure function of its age, walked out from its number every frame (no
// state and no allocation), so a seek lands on it exactly. The simulation hands
// the pose to the lens (lens.ts), which walks the legs out of it.
//
// Places are in heights of the picture from its middle, +x to the right and +y
// up, so a turn is a turn on every screen. A fly keeps within 0.55 across and
// 0.4 up and down, and a roach comes and goes over the top or the bottom edge,
// which are 0.5 from the middle on every screen.

import { hash1, smoothstep } from '𐕣/math/scalar'

/** What is on the glass: the shader's `uBugPose.x`. */
export const FLY   = 1

const ROACH = 2

/**
 * The visits: [ lap, metres into the lap the walk is at when it comes (as the
 * slips count them, from the lap's start, 26 m short of the first gate), kind,
 * seconds it stays, 1 for a slip's, which jolts the picture as it comes and
 * is gone in a frame ]. None in the concourse, which has enough going on.
 */
export const VISITS: readonly (readonly [ number, number, number, number, number ])[] = [
  [ 0, 232, FLY, 7.5, 0 ], // the ring road: the first of them
  [ 0, 606, ROACH, 5.5, 0 ], // the brood hall
  [ 0, 940, FLY, 8.5, 0 ], // the mourning
  [ 1, 230, ROACH, 5, 0 ], // the ring road
  [ 1, 452, FLY, 7, 0 ], // the quay
  [ 1, 760, ROACH, 2.3, 1 ], // the long span: a slip
  [ 1, 1004, FLY, 8, 0 ], // the mourning
  [ 2, 236, FLY, 6.5, 0 ], // the ring road
  [ 2, 392, ROACH, 5, 0 ], // the quay
  [ 2, 636, FLY, 7, 0 ], // the brood hall
  [ 2, 800, ROACH, 1.9, 1 ], // the long span: a slip
  [ 2, 968, FLY, 6, 0 ], // the mourning
]

const TAU = Math.PI * 2

/** Body lengths by kind, heights of the picture: a fly of seven millimetres and a roach of eleven on a laptop's screen. */
export const LENGTH = [ 0, 0.032, 0.05 ] as const

/** How far one stride takes it, body lengths: one cycle of its tripod gait. */
export const STRIDE = [ 0, 0.5, 0.9 ] as const

/** How far from the middle a fly keeps, and where a roach is out of the picture. */
const KEEP_X = 0.55
const KEEP_Y = 0.4
const OUT_Y  = 0.6

/** Seconds a fly takes to land and to take off, and a roach to make for its edge. */
const LAND  = 0.45
const OFF   = 0.6
const LEAVE = 0.75

/** What the lens is told of the one on the glass, filled in place. */
export interface InsectPose {

  /** FLY, ROACH, or 0: nothing on the glass. */
  kind: number;

  /** Where its middle is, heights of the picture from the picture's middle. */
  x: number;
  y: number;

  /** The way its head points, radians from +x, counterclockwise. */
  heading: number;

  /** Strides its legs have walked: the phase of the tripod gait. */
  gait: number;

  /** 1 while it darts, a half while it turns on the spot, 0 stood still. */
  pace: number;

  /** 0..1, how far its front legs are up at its head, cleaning. */
  groom: number;

  /** 0 on the glass, 1 in the air in front of it: nearer the eye, bigger and out of focus. */
  lift: number;
}

/** The j-th choice of visit v, 0..1. */
function pick (v: number, j: number): number {
  return hash1(v * 31.7 + j * 1.913 + 0.47)
}

/** An angle into -pi..pi. */
function wrap (a: number): number {
  return a - TAU * Math.floor((a + Math.PI) / TAU)
}

/**
 * The pose `at` seconds into the wandering of visit v: from where it is on
 * the glass at `t0`, turn, dart, stop, again, until `at`. Only the part of a
 * visit between its coming and its going.
 */
function wander (v: number, kind: number, t0: number, at: number, out: InsectPose): void {
  const fly    = kind === FLY
  const stride = STRIDE[kind] * LENGTH[kind]
  let t        = t0
  for (let j = 0; j < 40 && t <= at; j++) {
    const k = 8 + j * 6

    // A turn, on the spot: anywhere, unless the dart after it would leave the
    // glass, when it turns back toward the middle instead.
    const speed = fly ? 0.07 + 0.09 * pick(v, k) : 0.3 + 0.25 * pick(v, k)
    const run   = fly ? 0.2 + 0.35 * pick(v, k + 1) : 0.18 + 0.32 * pick(v, k + 1)
    const len   = speed * run
    let to      = out.heading + (pick(v, k + 2) - 0.5) * (fly ? 2.6 : 1.8)
    const ex = out.x + Math.cos(to) * len
    const ey = out.y + Math.sin(to) * len
    if (Math.abs(ex) > KEEP_X || Math.abs(ey) > KEEP_Y)
      to = Math.atan2(-out.y, -out.x) + (pick(v, k + 3) - 0.5) * 0.7

    const turn = wrap(to - out.heading)
    const spin = 0.1 + 0.22 * Math.abs(turn)
    if (at < t + spin) {
      const u      = smoothstep(0, 1, (at - t) / spin)
      out.heading += turn * u
      out.gait    += Math.abs(turn) * 0.45 * u
      out.pace     = 0.5
      return
    }
    t           += spin
    out.heading += turn
    out.gait    += Math.abs(turn) * 0.45

    // A dart: away, and stopped, in a smooth push.
    const cx = Math.cos(out.heading)
    const cy = Math.sin(out.heading)
    if (at < t + run) {
      const u = (at - t) / run
      const s = smoothstep(0, 1, u)
      out.x    += cx * len * s
      out.y    += cy * len * s
      out.gait += len * s / stride
      out.pace  = Math.sqrt(Math.sin(Math.PI * u))
      return
    }
    t        += run
    out.x    += cx * len
    out.y    += cy * len
    out.gait += len / stride

    // A stop: a fly that stops for long enough cleans itself; a roach's feelers work.
    const rest = fly ? 0.35 + 1.15 * pick(v, k + 4) : 0.1 + 0.5 * pick(v, k + 4)
    if (at < t + rest) {
      const s = at - t
      if (fly && rest > 0.7 && pick(v, k + 5) < 0.55)
        out.groom = smoothstep(0, 0.18, s) * (1 - smoothstep(rest - 0.18, rest, s))
      return
    }
    t += rest
  }
}

/**
 * Where the one on the glass is, `age` seconds into visit `v`, filled into
 * `out`: kind 0 when there is none (before its first visit, after the last,
 * between them, or a visit's time out).
 */
export function insectAt (v: number, age: number, out: InsectPose): void {
  out.kind    = 0
  out.x       = 0
  out.y       = 0
  out.heading = 0
  out.pace    = 0
  out.groom   = 0
  out.lift    = 0
  out.gait    = 0
  if (v < 0 || v >= VISITS.length)
    return

  const [ , , kind, stay, sudden ] = VISITS[v]
  if (age < 0 || age >= stay)
    return
  out.kind = kind

  if (kind === FLY) {
    // It lands off the middle, on one side or the other, out of the air in
    // front of the glass along the way it faces; and sits a moment as its wings settle.
    out.x       = (pick(v, 0) < 0.5 ? -1 : 1) * (0.14 + 0.3 * pick(v, 1))
    out.y       = -0.3 + 0.55 * pick(v, 2)
    out.heading = pick(v, 3) * TAU
    if (age < LAND) {
      const u   = 1 - smoothstep(0, 1, age / LAND)
      out.x    -= Math.cos(out.heading) * 0.09 * u
      out.y    -= Math.sin(out.heading) * 0.09 * u - 0.05 * u
      out.lift  = u
      return
    }

    const settle = LAND + 0.25 + 0.6 * pick(v, 4)
    const off    = stay - OFF
    wander(v, kind, settle, Math.min(age, off), out)
    if (age < off)
      return

    // It takes off: up off the glass toward the eye, and away to one side, fast.
    const u   = (age - off) / OFF
    const way = pick(v, 5) * TAU
    out.pace  = 0
    out.groom = 0
    out.lift  = smoothstep(0, 0.5, u)
    out.x    += Math.cos(way) * 1.2 * u * u
    out.y    += Math.sin(way) * 1.2 * u * u + 0.1 * u
    return
  }

  // A roach comes in over the top or the bottom, facing in; one a slip puts
  // there is on the glass already, wherever it is.
  const top   = pick(v, 0) < 0.5 ? 1 : -1
  out.x       = -0.4 + 0.8 * pick(v, 1)
  out.y       = sudden ? -0.3 + 0.6 * pick(v, 2) : top * OUT_Y
  out.heading = sudden ? pick(v, 3) * TAU : -top * Math.PI / 2 + (pick(v, 3) - 0.5) * 0.8

  let start   = 0
  if (!sudden) {
    // In: one long run onto the glass.
    const run    = 0.45 + 0.2 * pick(v, 4)
    const len    = 0.28 + 0.12 * pick(v, 5)
    const stride = STRIDE[kind] * LENGTH[kind]
    const s      = smoothstep(0, 1, Math.min(age / run, 1))
    out.x       += Math.cos(out.heading) * len * s
    out.y       += Math.sin(out.heading) * len * s
    out.gait     = len * s / stride
    if (age < run) {
      out.pace = 1
      return
    }
    start = run
  }

  const leave = sudden ? stay : stay - LEAVE
  wander(v, kind, start, Math.min(age, leave), out)
  if (age < leave)
    return

  // Out: it turns for the nearer edge, top or bottom, and runs.
  const u      = (age - leave) / LEAVE
  const edge   = out.y < 0 ? -1 : 1
  const to     = edge * Math.PI / 2 + (pick(v, 6) - 0.5) * 0.5
  const turn   = wrap(to - out.heading)
  const len    = Math.abs(edge * OUT_Y - out.y) / Math.max(Math.abs(Math.sin(to)), 0.3)
  const s      = smoothstep(0.2, 1, u)
  const stride = STRIDE[kind] * LENGTH[kind]
  out.heading += turn * smoothstep(0, 0.25, u)
  out.x       += Math.cos(to) * len * s
  out.y       += Math.sin(to) * len * s
  out.gait    += Math.abs(turn) * 0.45 * smoothstep(0, 0.25, u) + len * s / stride
  out.pace     = u < 0.25 ? 0.5 : 1
}

// perf: no draw. A frame with something on the glass walks its visit from the
// start (at most forty turns, darts and stops of a few multiplies, a hash or
// two each) and fills one object in place; a frame without stops at a compare.
