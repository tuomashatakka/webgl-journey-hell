// THE TURNBACK's end: the cliff the station is a hole in.
//
// A rock face in the plane where the bay ends, built in that plane's own frame:
// x left, y up from the rail, z along the track (so the face looks down -z at
// whoever is coming). The mesh is an annulus. Its inside edge is the mouth's own
// outline, so the hole is the topology and nothing is discarded; its rings
// open out from there, a hand apart at the mouth and a few metres at the edge,
// which puts the triangles where the train passes closest.
//
// The relief is what rock does. Buttresses with chimneys between them; beds a
// few metres thick, dipping, each standing proud of the next or behind it with
// an undercut at its foot; joints that cut the beds into blocks; and a lean, out
// at the foot and back at the brow. It fades to nothing at the mouth.

import { createMeshBuilder } from '𐕣/geometry/meshBuilder'
import type { MeshBuilder } from '𐕣/geometry/meshBuilder'
import { cells2, fbm2, ridged2 } from '𐕣/math/noise'
import { hash1, mix, smoothstep } from '𐕣/math/scalar'
import { Theme } from '../stations'
import { portalFor } from './profiles'


/** Vertices round the mouth, and rings from it to the edge. */
const AROUND = 112
const RINGS  = 48

/** How much wider the last ring is than the first. */
const SPREAD = 22

/** The face's reach from the mouth's middle: to either side, up and down. */
const WIDE = 150
const HIGH = 78
const DEEP = 105

/** The mouth's middle, up from the rail. */
const MIDDLE = 2.6

/** Metres from the mouth over which the relief comes up from nothing. */
const DRESSED = 9

/** Thickness of a bed, and its dip across the face. */
const BED = 6.5
const DIP = 0.16

/** The lining that stands out of the rock round the mouth. */
const COLLAR_THICK = 0.55
const COLLAR_PROUD = 0.7

const outline = (portalFor(Theme.STATION) ?? []) as P2[]

/** Obstruction lamps on arms out of the rock, (left, up) from the rail: a column of them either side of the mouth. */
export const CLIFF_LAMPS: P2[] = [ -18, 18 ].flatMap(x => [ -20, 12, 32, 52 ].map((y): P2 => [ x, y ]))

/** How far an obstruction lamp stands off the rock. */
export const CLIFF_ARM = 3.2

type P2 = [ number, number ]
type P3 = [ number, number, number ]

/** Distance from a point to the mouth's outline, metres. */
function fromMouth (x: number, y: number): number {
  let best = Infinity
  outline.forEach(([ ax, ay ], i) => {
    const [ bx, by ] = outline[(i + 1) % outline.length]
    const ex         = bx - ax
    const ey         = by - ay
    const t          = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)))
    best             = Math.min(best, Math.hypot(x - ax - ex * t, y - ay - ey * t))
  })
  return best
}

/** How far the rock stands out of the plane at (x, y), metres toward the train. */
export function cliffRelief (x: number, y: number): number {
  const buttress = ridged2(x * 0.013 + 3.1, y * 0.004 + 1.7) * 15
  const chimney  = 1 - smoothstep(0, 0.045, Math.abs(fbm2(x * 0.017 + 8.2, y * 0.005 + 4.4) - 0.5))

  const h    = (y + x * DIP + (fbm2(x * 0.03 + 1.3, y * 0.03) - 0.5) * 7) / BED
  const bed  = Math.floor(h)
  const f    = h - bed
  const beds = mix(hash1(bed), hash1(bed + 1), smoothstep(0.84, 1, f)) * 3.4 + f * 0.9

  const block = cells2(x / 5.2 + bed * 3.7, h * 1.4)
  const joint = 1 - smoothstep(0, 0.16, block.edge)
  const rough = (fbm2(x * 0.31, y * 0.31) - 0.5) * 1.6
  const lean  = y < 0 ? -y * 0.38 : -y * 0.14

  const rock = buttress - chimney * 6 + beds + block.id * 1.9 - joint * 0.9 + rough + lean
  return rock * smoothstep(0, DRESSED, fromMouth(x, y))
}

/** Where a ray from the mouth's middle at `angle` leaves the outline. */
function mouthAt (angle: number): P2 {
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  let reach = 0
  outline.forEach(([ ax, ay ], i) => {
    const [ bx, by ] = outline[(i + 1) % outline.length]
    const ex         = bx - ax
    const ey         = by - ay
    const det        = ex * dy - ey * dx
    if (Math.abs(det) < 1e-9)
      return

    const qy = ay - MIDDLE
    const t  = (ex * qy - ey * ax) / det
    const k  = (dx * qy - dy * ax) / det
    if (t > 0 && k >= -1e-9 && k <= 1 + 1e-9)
      reach = Math.max(reach, t)
  })
  return [ dx * reach, MIDDLE + dy * reach ]
}

/** The directions the mesh is cut in: even, with the nearest moved onto each corner of the mouth. */
function spokes (): number[] {
  const angles = Array.from({ length: AROUND }, (_, i) => i / AROUND * Math.PI * 2)
  for (const [ x, y ] of outline) {
    const a                                                 = (Math.atan2(y - MIDDLE, x) + Math.PI * 2) % (Math.PI * 2)
    angles[Math.round(a / (Math.PI * 2) * AROUND) % AROUND] = a
  }
  return angles
}

/** The far end of a spoke: an oval, its brow broken by gullies. */
function edgeAt (angle: number): P2 {
  const dx    = Math.cos(angle)
  const dy    = Math.sin(angle)
  const x     = dx * WIDE
  const crest = HIGH * (0.62 + 0.75 * fbm2(x * 0.021 + 5.5, 2.2)) + (cells2(x / 9, 0.5).id - 0.5) * 9
  return [ x, MIDDLE + dy * (dy > 0 ? crest : DEEP) ]
}

/** The face's vertices, ring by ring from the mouth outward: AROUND to a ring. */
export function cliffPoints (): P3[] {
  const ends = spokes().map(a => [ mouthAt(a), edgeAt(a) ])
  return Array.from({ length: RINGS + 1 }, (_, k) => {
    const t = (SPREAD ** (k / RINGS) - 1) / (SPREAD - 1)
    return ends.map(([ a, b ]): P3 => {
      const x = mix(a[0], b[0], t)
      const y = mix(a[1], b[1], t)
      return [ x, y, -cliffRelief(x, y) ]
    })
  }).flat()
}

/** Normal at vertex (k, i) from its neighbours on the mesh, facing the train. */
function normalAt (at: (k: number, i: number) => P3, k: number, i: number): P3 {
  const a     = at(Math.min(RINGS, k + 1), i)
  const b     = at(Math.max(0, k - 1), i)
  const c     = at(k, i + 1)
  const d     = at(k, i - 1)
  const u     = [ a[0] - b[0], a[1] - b[1], a[2] - b[2] ]
  const v     = [ c[0] - d[0], c[1] - d[1], c[2] - d[2] ]
  const n: P3 = [ u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0] ]
  const l     = (Math.hypot(...n) || 1) * (n[2] > 0 ? -1 : 1)
  return [ n[0] / l, n[1] / l, n[2] / l ]
}

/** How open the rock is at (k, i): less where it lies behind what surrounds it. */
function openness (at: (k: number, i: number) => P3, k: number, i: number): number {
  let proud = 0
  for (const [ dk, di ] of [[ 3, 0 ], [ -3, 0 ], [ 0, 3 ], [ 0, -3 ], [ 2, 2 ], [ -2, 2 ], [ 2, -2 ], [ -2, -2 ]])
    proud -= at(Math.min(RINGS, Math.max(0, k + dk)), i + di)[2] / 8
  return Math.min(1, Math.max(0.25, 0.85 - (proud + at(k, i)[2]) * 0.35))
}

/**
 * The face. `end` is the arc length of its plane. A vertex's uv.x is the arc
 * length it takes its air from: the mouth stands in the station's light as the
 * boundary does, and the rock beyond a few metres in the turnback's own dark.
 */
export function buildCliff (end: number): MeshBuilder {
  const b      = createMeshBuilder()
  const points = cliffPoints()
  const at     = (k: number, i: number) => points[k * AROUND + (i + AROUND) % AROUND]
  points.forEach(([ x, y, z ], j) => {
    const k  = Math.floor(j / AROUND)
    const i  = j % AROUND
    const n  = normalAt(at, k, i)
    const ao = openness(at, k, i)
    b.vertex(x, y, z, n[0] * ao, n[1] * ao, n[2] * ao, end - 40 * smoothstep(0, 16, fromMouth(x, y)), 0)
  })
  for (let k = 0; k < RINGS; k++)
    for (let i = 0; i < AROUND; i++) {
      const j = (i + 1) % AROUND
      const p = k * AROUND
      const q = p + AROUND
      b.face(p + i, p + j, q + j)
      b.face(p + i, q + j, q + i)
    }
  return b
}

/** The concrete lining's end, standing out of the rock round the mouth. */
export function buildCollar (end: number): MeshBuilder {
  const b    = createMeshBuilder()
  const face = (corners: P3[], n: P3) => {
    const ids = corners.map(c => b.vertex(...c, ...n, end, 0))
    b.face(ids[0], ids[1], ids[2])
    b.face(ids[0], ids[2], ids[3])
  }
  // The outline runs anticlockwise with x to the right; here x is to the left,
  // so it is walked as it stands and the faces come out toward the train.
  const out = outline.map(([ x, y ]): P2 => {
    const l = Math.hypot(x, y - MIDDLE)
    return [ x + x / l * COLLAR_THICK * 1.2, y + (y - MIDDLE) / l * COLLAR_THICK * 1.2 ]
  })
  outline.forEach((p, i) => {
    const j = (i + 1) % outline.length
    // The sill is under the deck: the lining stands on it.
    if (p[1] < 0 && outline[j][1] < 0)
      return

    const q        = outline[j]
    const l        = Math.hypot(q[0] - p[0], q[1] - p[1])
    const nx       = (q[1] - p[1]) / l
    const ny       = -(q[0] - p[0]) / l
    const z        = -COLLAR_PROUD
    const [ a, c ] = [ out[i], out[j] ]
    face([[ p[0], p[1], z ], [ q[0], q[1], z ], [ c[0], c[1], z ], [ a[0], a[1], z ]], [ 0, 0, -1 ])
    face([[ p[0], p[1], 0 ], [ q[0], q[1], 0 ], [ q[0], q[1], z ], [ p[0], p[1], z ]], [ -nx, -ny, 0 ])
    face([[ a[0], a[1], z ], [ c[0], c[1], z ], [ c[0], c[1], 0.3 ], [ a[0], a[1], 0.3 ]], [ nx, ny, 0 ])
  })
  return b
}
