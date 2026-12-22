// The breakwater beside the trestle, and what stands far out past it.
//
// A rubble mound of tetrapods under a crown wall, slumped at its south end,
// with the surf and spray the sea throws at it; and the three colossi the
// haze never resolves.

import { hash1 } from '𐕣/math/scalar'
import { flumeDistance } from './fittings'
import { SEABED } from './rigs'
import type { Stage, Style } from './stage'


/**
 * The breakwater beside the trestle, in plan a straight run along z: a crown
 * wall on the west, a crest berm, then an armour slope of tetrapods falling
 * east to a toe in the sea a few metres short of the trestle. The south end
 * has slumped: the crest sinks, the wall's panels have gone over and the head
 * is a scatter in the sea.
 */
export const BREAKWATER = {
  north: 34,
  south: -40,
  wall:  49.6,
  crest: 53.4,
  toe:   62.8,
  top:   5,
  foot:  -1.8,

  /** Where the armour meets sea level, the spray cells' pitch along z, and its lean downwind. */
  surf:  60.3,
  spray: 5,
  drift: 0.7,
} as const

const BW = BREAKWATER

const PANEL = 6

const TETRAPOD = { leg: 1.25, hub: 0.5, tip: 0.3, sides: 8 } as const

type V3 = [number, number, number]

type M3 = [V3, V3, V3]

/** How far the crest has sunk at z: nothing at the root, metres at the head. */
function slump (z: number): number {
  const t = clamp01((-z - 8) / (-BW.south - 8))
  return t * t * 3.4 + t * Math.sin(z * 0.61) * 0.35
}

function clamp01 (x: number): number {
  return Math.min(1, Math.max(0, x))
}

/** A uniform random rotation from three hashes (the columns of the matrix). */
function randomRotation (seed: number): M3 {
  const u1             = hash1(seed * 1.13 + 0.7)
  const u2             = hash1(seed * 2.71 + 1.9) * Math.PI * 2
  const u3             = hash1(seed * 3.97 + 4.1) * Math.PI * 2
  const a              = Math.sqrt(1 - u1)
  const b              = Math.sqrt(u1)
  const [ x, y, z, w ] = [ a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3) ]
  return [
    [ 1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w) ],
    [ 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w) ],
    [ 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y) ],
  ]
}

function apply (m: M3, v: V3): V3 {
  return [
    m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
    m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
    m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2],
  ]
}

/** Any two unit vectors perpendicular to d and to each other. */
function basis (d: V3): [V3, V3] {
  const h: V3 = Math.abs(d[1]) < 0.9 ? [ 0, 1, 0 ] : [ 1, 0, 0 ]
  let a: V3   = [ d[1] * h[2] - d[2] * h[1], d[2] * h[0] - d[0] * h[2], d[0] * h[1] - d[1] * h[0] ]
  const l     = Math.hypot(...a)
  a           = [ a[0] / l, a[1] / l, a[2] / l ]
  return [ a, [ d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0] ]]
}

/**
 * A tetrapod: four truncated cones from one hub along the axes of a
 * tetrahedron, fat where they meet and blunt at the ends, each with a flat cap.
 */
function tetrapod (stage: Stage, c: V3, seed: number, scale = 1): void {
  const g                 = stage.geometry('concrete')
  const rot               = randomRotation(seed)
  const { sides }         = TETRAPOD
  const [ leg, hub, tip ] = [ TETRAPOD.leg * scale, TETRAPOD.hub * scale, TETRAPOD.tip * scale ]
  const lean              = (hub - tip) / leg
  const k                 = 1 / Math.hypot(1, lean)
  const axes: V3[]        = [[ 0, 1, 0 ], [ 0.943, -0.333, 0 ], [ -0.471, -0.333, 0.816 ], [ -0.471, -0.333, -0.816 ]]
  for (const axis of axes) {
    const d        = apply(rot, axis)
    const [ a, b ] = basis(d)
    const ring     = (r: number, along: number, normal: boolean): number[] => {
      const out: number[] = []
      for (let i = 0; i < sides; i++) {
        const t  = i / sides * Math.PI * 2
        const rx = a[0] * Math.cos(t) + b[0] * Math.sin(t)
        const ry = a[1] * Math.cos(t) + b[1] * Math.sin(t)
        const rz = a[2] * Math.cos(t) + b[2] * Math.sin(t)
        const n  = normal ? [ (rx + d[0] * lean) * k, (ry + d[1] * lean) * k, (rz + d[2] * lean) * k ] : d
        out.push(g.vertex(c[0] + d[0] * along + rx * r, c[1] + d[1] * along + ry * r, c[2] + d[2] * along + rz * r, n[0], n[1], n[2], 0, 0))
      }
      return out
    }
    const base = ring(hub, 0, true)
    const end  = ring(tip, leg, true)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      g.face(base[i], base[j], end[j])
      g.face(base[i], end[j], end[i])
    }

    const cap = ring(tip, leg, false)
    for (let i = 1; i < sides - 1; i++)
      g.face(cap[0], cap[i], cap[i + 1])
  }
}

/** A box turned by `rot` about its centre. */
export function turnedBox (stage: Stage, mat: Style['mat'], c: V3, half: V3, rot: M3): void {
  const g      = stage.geometry(mat)
  const corner = (sx: number, sy: number, sz: number): V3 => {
    const o = apply(rot, [ sx * half[0], sy * half[1], sz * half[2] ])
    return [ c[0] + o[0], c[1] + o[1], c[2] + o[2] ]
  }
  const faces: [number, number, number][][] = [
    [[ -1, -1, 1 ], [ 1, -1, 1 ], [ 1, 1, 1 ], [ -1, 1, 1 ]],
    [[ 1, -1, -1 ], [ -1, -1, -1 ], [ -1, 1, -1 ], [ 1, 1, -1 ]],
    [[ -1, 1, 1 ], [ 1, 1, 1 ], [ 1, 1, -1 ], [ -1, 1, -1 ]],
    [[ -1, -1, -1 ], [ 1, -1, -1 ], [ 1, -1, 1 ], [ -1, -1, 1 ]],
    [[ 1, -1, 1 ], [ 1, -1, -1 ], [ 1, 1, -1 ], [ 1, 1, 1 ]],
    [[ -1, -1, -1 ], [ -1, -1, 1 ], [ -1, 1, 1 ], [ -1, 1, -1 ]],
  ]
  for (const f of faces)
    g.quad(corner(...f[0]), corner(...f[1]), corner(...f[2]), corner(...f[3]))
}

/** A rotation tipping +y toward `dir` (in the xy plane) by `angle`, then turned about y by `yaw`. */
export function tip (angle: number, yaw: number): M3 {
  const c  = Math.cos(angle)
  const s  = Math.sin(angle)
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  // Rz(-angle) tips +y toward +x; then Ry(yaw).
  const rz: M3 = [[ c, -s, 0 ], [ s, c, 0 ], [ 0, 0, 1 ]]
  return rz.map(col => [ col[0] * cy + col[2] * sy, col[1], -col[0] * sy + col[2] * cy ]) as M3
}

/** The mound's profile at z, west to east, as (x, y) pairs over the sea bed. */
function profile (z: number): [number, number][] {
  const sink = slump(z)
  return [
    [ BW.wall - 6, SEABED ],
    [ BW.wall - 4.5, 4.1 - sink ],
    [ BW.wall, 4.1 - sink ],
    [ BW.wall, 3 - sink ],
    [ BW.crest + 0.4, 3.4 - sink ],
    [ BW.toe - 1.2, BW.foot - 1.2 ],
    [ BW.toe + 1.5, SEABED ],
  ]
}

/** The rock core: the profile swept along z, faces wound outward. */
function mound (stage: Stage): void {
  const g    = stage.geometry('rock')
  const step = 2
  for (let z = BW.north; z > BW.south; z -= step) {
    const p0 = profile(z)
    const p1 = profile(z - step)
    for (let i = 0; i < p0.length - 1; i++)
      g.quad([ p0[i][0], p0[i][1], z ], [ p0[i + 1][0], p0[i + 1][1], z ],
             [ p1[i + 1][0], p1[i + 1][1], z - step ], [ p1[i][0], p1[i][1], z - step ])
  }
  for (const [ z, sign ] of [[ BW.north, 1 ], [ BW.south, -1 ]] as const) {
    const p = profile(z)
    for (let i = 1; i < p.length - 1; i++) {
      const [ a, b ] = sign > 0 ? [ p[i + 1], p[i] ] : [ p[i], p[i + 1] ]
      g.tri(p[0][0], p[0][1], z, a[0], a[1], z, b[0], b[1], z)
    }
  }
}

/** The armour: two staggered layers of tetrapods from the crest berm down to the toe. */
function armour (stage: Stage): void {
  const pitch = 2.15
  const fall  = Math.hypot(BW.toe - BW.crest, BW.top - BW.foot)
  const down  = [ (BW.toe - BW.crest) / fall, (BW.foot - BW.top) / fall ]
  const out   = [ -down[1], down[0] ]
  let seed    = 0
  for (let layer = 0; layer < 2; layer++)
    for (let z = BW.north - 1 - layer * pitch / 2; z > BW.south + 1; z -= pitch)
      for (let v = -1.6 - layer * pitch / 2; v < fall + 0.5; v += pitch * 0.86) {
        seed += 1

        const sink   = slump(z)
        const loose  = clamp01(sink / 3)
        const jitter = (hash1(seed * 1.7) - 0.5) * 0.7 + loose * hash1(seed * 5.1) * 3
        const along  = v + jitter
        const lift   = layer === 0 ? -0.95 : -0.3
        let x = BW.crest + down[0] * along + out[0] * lift
        let y = BW.top + down[1] * along + out[1] * lift
        if (along < 0) {
          x = BW.crest + along * 0.9
          y = BW.top + lift
        }
        y -= sink * (1 - clamp01(along / fall) * 0.6)

        const zz = z + (hash1(seed * 2.3) - 0.5) * 0.8
        if (layer === 1 && hash1(seed * 7.9) < 0.12 + loose * 0.4)
          continue
        if (flumeDistance(x, zz) < 3)
          continue
        tetrapod(stage, [ x, y, zz ], seed * 0.137)
      }

  // The head has gone: units rolled off into the sea round where it stood.
  for (let k = 0; k < 26; k++) {
    const a = hash1(k * 4.3) * Math.PI * 1.2 - 0.3
    const r = 3 + hash1(k * 6.1) * 8
    const x = BW.crest + 2 + Math.cos(a) * r * 0.9
    const z = BW.south + 2 - Math.sin(a) * r
    if (flumeDistance(x, z) < 3)
      continue
    tetrapod(stage, [ x, -1.2 + hash1(k * 1.9) * 1.6, z ], 50 + k * 0.37)
  }
}

/** The crown wall in poured panels: a wave-return nose to seaward, a walk on top, lamps. */
function crownWall (stage: Stage): void {
  const { span, bar } = stage
  for (let z = BW.north, i = 0; z > BW.south + 0.1; z -= PANEL, i++) {
    const z0   = z - PANEL + 0.03
    const z1   = z - 0.03
    const mid  = (z0 + z1) / 2
    const sink = slump(mid)
    const base = 3 - sink
    if (sink > 1.6 && hash1(i * 3.7) < 0.55)
      continue
    if (sink > 0.9) {
      // Undermined: the panel has gone over seaward onto the armour.
      const angle = 0.5 + hash1(i * 1.3) * 0.7
      const rot   = tip(angle, (hash1(i * 2.9) - 0.5) * 0.3)
      const h     = 2.2
      const c     = apply(rot, [ 0, h, 0 ])
      turnedBox(stage, 'concrete', [ BW.wall + 1 + c[0], base + c[1] - 0.5, mid ], [ 1, h, PANEL / 2 - 0.4 ], rot)
      continue
    }
    span('concrete', [ BW.wall, base, z0 ], [ BW.wall + 2, 6.9 - sink, z1 ])
    span('concrete', [ BW.wall, 6.9 - sink, z0 ], [ BW.wall + 2.7, 7.4 - sink, z1 ])
    span('concrete', [ BW.wall + 2, 6.55 - sink, z0 ], [ BW.wall + 2.35, 6.9 - sink, z1 ])
    // A handrail along the walk on top, posts every 1.5 m.
    for (let w = z0 + 0.4; w < z1; w += 1.5)
      bar('galvanised', [ BW.wall + 0.25, 7.4 - sink, w ], [ BW.wall + 0.25, 8.45 - sink, w ], 0.03, 5)
    bar('galvanised', [ BW.wall + 0.25, 8.45 - sink, z0 + 0.1 ], [ BW.wall + 0.25, 8.45 - sink, z1 - 0.1 ], 0.035, 6)
    bar('galvanised', [ BW.wall + 0.25, 7.95 - sink, z0 + 0.1 ], [ BW.wall + 0.25, 7.95 - sink, z1 - 0.1 ], 0.025, 5)
    if (i % 2 === 0) {
      const top = 7.4 - sink
      bar('steel', [ BW.wall + 2.2, top, mid ], [ BW.wall + 2.2, top + 4.2, mid ], 0.08, 8)
      bar('steel', [ BW.wall + 2.2, top + 4.2, mid ], [ BW.wall + 3.4, top + 4.4, mid ], 0.05, 6)
      span('galvanised', [ BW.wall + 3.1, top + 4.24, mid - 0.14 ], [ BW.wall + 3.7, top + 4.42, mid + 0.14 ])
      stage.box({ mat: 'lamp', firstLap: 2 }, [ BW.wall + 3.4, top + 4.21, mid ], [ 0.5, 0.04, 0.22 ])
    }
  }

  // Broken wall in the sea past the head.
  for (let k = 0; k < 5; k++) {
    const rot = tip(0.9 + hash1(k * 8.1) * 0.6, hash1(k * 3.1) * 2)
    turnedBox(stage, 'concrete', [ BW.crest + hash1(k * 2.2) * 5, -0.6 + hash1(k * 9.4), BW.south - 1 - hash1(k * 5.7) * 7 ],
              [ 1, 1.8, 1.2 + hash1(k) * 1.4 ], rot)
  }
}

/**
 * Where the swell breaks on the armour it throws spray: in every cell along
 * the toe a sheet across the run and one along it leaning downwind toward the
 * trestle. The shader raises a plume in each on its own clock.
 */
function spray (stage: Stage): void {
  const g    = stage.geometry('spray')
  const half = BW.spray / 2
  const x0   = BW.surf - 3
  const x1   = BW.surf + BW.drift * 11
  for (let z = BW.south + half; z < BW.north; z += BW.spray) {
    g.quad([ x0, -0.5, z ], [ x1, -0.5, z ], [ x1, 11, z ], [ x0, 11, z ])
    g.quad([ BW.surf, -0.5, z - half ], [ BW.surf, -0.5, z + half ],
           [ BW.surf + BW.drift * 11, 11, z + half ], [ BW.surf + BW.drift * 11, 11, z - half ])
  }
}

export function buildBreakwater (stage: Stage): void {
  const { span } = stage
  mound(stage)
  armour(stage)
  crownWall(stage)
  spray(stage)

  // Out at sea, past resolving: a split fork, a ring on legs, a stepped blade.
  span('concrete', [ 290, -20, -1540 ], [ 450, 110, -1430 ])
  span('concrete', [ 300, 110, -1520 ], [ 350, 380, -1450 ])
  span('concrete', [ 395, 110, -1520 ], [ 440, 350, -1450 ])

  const ring: number[][] = []
  for (let i = 0; i <= 48; i++) {
    const a = i / 48 * Math.PI * 2
    ring.push([ -520 + Math.sin(a) * 170, 300 + Math.cos(a) * 170, -2260, 0, 0, 1 ])
  }
  stage.geometry('concrete').tube(ring, 22, 10)
  for (const x of [ -650, -390 ])
    span('concrete', [ x - 25, -20, -2290 ], [ x + 25, 190, -2230 ])
  for (const [ w, h, y ] of [[ 320, 150, -20 ], [ 230, 140, 130 ], [ 150, 130, 270 ], [ 70, 110, 400 ]])
    span('concrete', [ 820 - w / 2, y, -3060 ], [ 820 + w / 2, y + h, -2940 ])
}
