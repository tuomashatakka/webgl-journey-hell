// What people left: suitcases, cartons and umbrellas, and the numerals the
// shelves and the carousel are numbered with. Everything stands on y and is
// turned by a yaw.

import { hash1 } from '𐕣/math/scalar'
import type { MaterialKey, Stage } from './stage'


const HIDES: MaterialKey[] = [ 'caseTan', 'caseGrey', 'caseGreen', 'navy', 'caseRed' ]

/** Seven segments of a digit, clockwise from the top, then the middle, as bits. */
const SEGMENTS = [ 0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f ]

/** Where each segment lies in a digit two units tall and one wide: x, y, and whether it stands. */
const STROKES = [[ 0, 1, 0 ], [ 0.5, 0.5, 1 ], [ 0.5, -0.5, 1 ], [ 0, -1, 0 ], [ -0.5, -0.5, 1 ], [ -0.5, 0.5, 1 ], [ 0, 0, 0 ]] as const

type V3 = [number, number, number]

/** A point offset in a thing's own frame, turned by its yaw. */
function placed (o: V3, yaw: number, x: number, y: number, z: number): V3 {
  return [ o[0] + x * Math.cos(yaw) + z * Math.sin(yaw), o[1] + y, o[2] + z * Math.cos(yaw) - x * Math.sin(yaw) ]
}

/** A suitcase stood on its long side, w x h x d: two shells, the band they close on, a handle, two catches. */
function suitcase (stage: Stage, at: V3, w: number, h: number, d: number, yaw: number, hide: MaterialKey): void {
  stage.box(hide, placed(at, yaw, 0, h / 2, 0), [ w, h, d ], yaw)
  stage.box('rubber', placed(at, yaw, 0, h / 2, 0), [ w + 0.012, h + 0.012, 0.022 ], yaw)
  stage.box('rubber', placed(at, yaw, 0, h + 0.045, 0), [ 0.15, 0.018, 0.026 ], yaw)
  for (const side of [ -1, 1 ]) {
    stage.box('rubber', placed(at, yaw, side * 0.07, h + 0.02, 0), [ 0.014, 0.045, 0.022 ], yaw)
    stage.box('stainless', placed(at, yaw, side * w * 0.32, h + 0.004, 0), [ 0.05, 0.014, 0.05 ], yaw)
  }
}

/** A carton with a strip of tape over its top. */
function carton (stage: Stage, at: V3, w: number, h: number, d: number, yaw: number): void {
  stage.box('carton', placed(at, yaw, 0, h / 2, 0), [ w, h, d ], yaw)
  stage.box('caseTan', placed(at, yaw, 0, h / 2, 0), [ 0.05, h + 0.004, d + 0.004 ], yaw)
}

/** A furled umbrella leaning from its foot to its crook. */
export function umbrella (stage: Stage, foot: V3, top: V3): void {
  const at = (t: number): V3 => [ 0, 1, 2 ].map(k => foot[k] + (top[k] - foot[k]) * t) as V3
  stage.bar('stainless', foot, at(0.12), 0.006, 5)
  stage.bar('navy', at(0.1), at(0.78), 0.032, 7)
  stage.bar('caseTan', at(0.78), top, 0.012, 6)
}

/**
 * A run of left things along a shelf from `a` to `b` (metres along `along`),
 * the same every time for a seed, none past the shelf's `depth` or `height`.
 */
export function leftThings (stage: Stage, along: 'x' | 'z', a: number, b: number, across: number, y: number, depth: number, height: number, seed: number): void {
  const face = along === 'x' ? 0 : Math.PI / 2
  let at     = a + 0.08
  for (let i = 0; at < b - 0.3; i++) {
    const h1    = hash1(seed * 7.7 + i * 3.1)
    const h2    = hash1(seed * 3.3 + i * 5.9)
    const h3    = hash1(seed * 1.9 + i * 8.3)
    const w     = Math.min(0.42 + h1 * 0.36, b - at - 0.06)
    const h     = Math.min(0.34 + h2 * 0.24, height - 0.1)
    const c     = at + w / 2
    const o: V3 = along === 'x' ? [ c, y, across ] : [ across, y, c ]
    if (h3 < 0.66)
      suitcase(stage, o, w, h, Math.min(0.18 + h3 * 0.12, depth), face + (h2 - 0.5) * 0.2, HIDES[Math.floor(h1 * 97) % HIDES.length])
    else if (h3 < 0.86)
      carton(stage, o, w * 0.8, h * 0.8, Math.min(0.4, depth), face + (h1 - 0.5) * 0.3)
    at += w + 0.05 + h2 * h3 * 0.5
  }
}

/** A number on a plate facing `normal` along `along`, each digit `size` tall. */
export function numeral (stage: Stage, value: number, at: V3, facing: 'x' | 'z', sign: 1 | -1, size: number, mat: MaterialKey): void {
  const digits = String(value)
  const right  = facing === 'x' ? -sign : sign
  const thick  = size * 0.14
  for (const [ i, digit ] of [ ...digits ].entries()) {
    const middle = (i - (digits.length - 1) / 2) * size * 0.75
    for (const [ k, [ sx, sy, stands ]] of STROKES.entries()) {
      if (!(SEGMENTS[Number(digit)] >> k & 1))
        continue

      const u    = (middle + sx * size * 0.46) * right
      const long = size * 0.46
      const wide = stands ? thick : long
      const tall = stands ? long : thick
      const v    = at[1] + sy * size * 0.44
      if (facing === 'x')
        stage.box(mat, [ at[0], v, at[2] + u ], [ 0.008, tall, wide ])
      else
        stage.box(mat, [ at[0] + u, v, at[2] ], [ wide, tall, 0.008 ])
    }
  }
}
