// Small vector maths on [x, y, z] tuples, for the journeys' CPU paths. Each
// function returns a new tuple; the arithmetic is written out so that every
// result is bit-identical to the inline form it replaces.

import { mix } from '𑁦/math/scalar'


export type V3 = [ number, number, number ]

/** Componentwise mix(a, b, t): a·(1 − t) + b·t. */
export function lerp3 (a: V3, b: V3, t: number): V3 {
  return [ mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t) ]
}

/** The cross product a × b. */
export function cross3 (a: V3, b: V3): V3 {
  return [ a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0] ]
}

/** The unit vector along v (v itself when it has no length). */
export function norm3 (v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [ v[0] / l, v[1] / l, v[2] / l ]
}
