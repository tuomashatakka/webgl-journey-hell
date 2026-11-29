// The six places the flume runs through, and the sea round them.
//
// Every room is built in world metres against the route it serves, and each
// enclosed one declares a light rig: its bounds, how open it is to the sky,
// and a grid of lamps. The shader lights from the same table the fittings are
// placed from, so a lamp that fails is dark in both.

import { hash1 } from '@wjh/math/scalar'
import { getRoute } from './route'
import type { Stage, Style } from './stage'


const SEABED = -8.4

export const RIGS: Rig[] = [
  { min: [ -15.2, 13.6, -4.2 ], max: [ 3.2, 21.2, 42 ], open: 0.55, lampY: 20, grid: [ -15, -4, 6, 6.5 ], color: [ 0.86, 0.96, 0.8 ], power: 28 },
  { min: [ 20, 10.6, 32 ], max: [ 56, 13.75, 60 ], open: 0.2, lampY: 13.62, grid: [ 20, 32, 3, 3.5 ], color: [ 0.8, 0.97, 0.84 ], power: 3.2 },
  { min: [ 14, SEABED, -66 ], max: [ 46, -1.2, -49 ], open: 0.75, lampY: -1.8, grid: [ 14, -66, 8, 8.5 ], color: [ 0.35, 0.9, 0.85 ], power: 6 },
  { min: [ -18, 0.4, -64 ], max: [ 8, 7.2, -34 ], open: 0.32, lampY: 6.6, grid: [ -18, -64, 5.2, 6 ], color: [ 0.82, 0.96, 0.86 ], power: 20 },
]

export const ROOM_COUNT = RIGS.length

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

/**
 * The tiled sea: in the open water inside the circuit, a pier of white
 * mosaic at sea level between two rows of tiled pillars, and two open tiled
 * rooms the sea washes through. It belongs to no act; it is what the pool,
 * the annex run, the lift and the breakwater look out on.
 */
const PIER = { x: 24.2, half: 1.2, top: 0.9, south: -40, north: 24, gaps: [ -8, 12 ], gap: 1.5 } as const

const PILLAR = { half: 2.2, off: 4.8, pitch: 12, first: -34, count: 5 } as const

/** The slot the flume drops through between the pool and the annex: pillar rows either side of it. */
const SLOT = { x: [ 6.8, 12.2, 17.6 ], z: 40, off: 3.4, half: 1.1 } as const

/** The pool hall's podium: tiled, from the sea bed to the deck. */
const PODIUM = { x0: -15.6, x1: 3.2, z0: -4.6, z1: 40.3, deck: 13.95 } as const

/** Every tiled block that stands in the sea, as min and max corners. */
const TILED: [V3, V3][] = tiledSea()

/**
 * Where the sea breaks against tile, as plan boxes (centre x, z, half x, z):
 * every tiled block that crosses sea level. The sea shader foams round them.
 */
export const SURF: [number, number, number, number][] = TILED
  .filter(([ min, max ]) => min[1] < 0 && max[1] > 0)
  .map(([ min, max ]) => [ (min[0] + max[0]) / 2, (min[2] + max[2]) / 2, (max[0] - min[0]) / 2, (max[2] - min[2]) / 2 ])

type V3 = [number, number, number]

type M3 = [V3, V3, V3]

interface Rig {
  min:   V3;
  max:   V3;
  open:  number;
  lampY: number;
  grid:  [number, number, number, number];
  color: V3;
  power: number;
}

/** The rigs as the four vec4 arrays the shaders take. */
export function rigUniforms () {
  const pack = (fn: (rig: Rig) => number[]) => new Float32Array(RIGS.flatMap(fn))
  return {
    min:  pack(r => [ ...r.min, r.open ]),
    max:  pack(r => [ ...r.max, r.lampY ]),
    grid: pack(r => r.grid),
    lamp: pack(r => [ ...r.color, r.power ]),
  }
}

/** How enclosed the eye is, 0 in the open to 1 deep inside a room, eased at the walls. */
export function insideness (p: V3): number {
  let best = 0
  for (const rig of RIGS) {
    let m = Infinity
    for (let k = 0; k < 3; k++)
      m = Math.min(m, p[k] - rig.min[k], rig.max[k] - p[k])
    best = Math.max(best, Math.min(1, Math.max(0, (m + 0.5) / 3)) * (1 - rig.open * 0.6))
  }
  return best
}

function lamps (stage: Stage, rig: Rig, size: V3, mat: Style['mat'] = 'lamp'): void {
  const [ x0, z0, dx, dz ] = rig.grid
  const nx                 = Math.floor((rig.max[0] - x0) / dx)
  const nz                 = Math.floor((rig.max[2] - z0) / dz)
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++)
      stage.box(mat, [ x0 + (i + 0.5) * dx, rig.lampY, z0 + (j + 0.5) * dz ], size)
}

/** Concrete piles from the sea bed up to a slab. */
function piles (stage: Stage, x0: number, x1: number, z0: number, z1: number, top: number, pitch: number): void {
  for (let x = x0; x <= x1 + 0.01; x += pitch)
    for (let z = z0; z <= z1 + 0.01; z += pitch) {
      if (flumeDistance(x, z) < 1.6)
        continue
      stage.span('concrete', [ x - 0.35, SEABED, z - 0.35 ], [ x + 0.35, top, z + 0.35 ])
      stage.span('concrete', [ x - 0.6, -0.6, z - 0.6 ], [ x + 0.6, 0.4, z + 0.6 ])
    }
}

/** Nearest distance in plan from (x, z) to the flume, sampled. */
function flumeDistance (x: number, z: number): number {
  const route = getRoute()
  const q     = { x: 0, y: 0, z: 0 }
  let best    = Infinity
  for (let s = 0; s < route.length; s += 1) {
    route.curve.pointAtDistance(s, q)
    best = Math.min(best, Math.hypot(q.x - x, q.z - z))
  }
  return best
}

/** A float rope across the pool, alternating red and white. */
function laneRope (stage: Stage, x: number, z0: number, z1: number, y: number): void {
  for (let z = z0, i = 0; z < z1; z += 0.42, i++)
    stage.bar(i % 3 === 0 ? 'white' : 'laneRed', [ x, y, z ], [ x, y, z + 0.4 ], 0.055, 6)
}

function bench (stage: Stage, x: number, y: number, z: number, along: 'x' | 'z', length: number): void {
  const half = length / 2
  for (let k = 0; k < 4; k++) {
    const off = -0.18 + k * 0.12
    if (along === 'x')
      stage.span('timber', [ x - half, y + 0.42, z + off - 0.045 ], [ x + half, y + 0.45, z + off + 0.045 ])
    else
      stage.span('timber', [ x + off - 0.045, y + 0.42, z - half ], [ x + off + 0.045, y + 0.45, z + half ])
  }
  for (const end of [ -half + 0.2, half - 0.2 ])
    if (along === 'x')
      stage.span('steel', [ x + end - 0.03, y, z - 0.22 ], [ x + end + 0.03, y + 0.42, z + 0.22 ])
    else
      stage.span('steel', [ x - 0.22, y, z + end - 0.03 ], [ x + 0.22, y + 0.42, z + end + 0.03 ])
}

export function buildPool (stage: Stage): void {
  const { span, box, bar } = stage
  const deck               = 13.95
  const water              = deck - 0.12
  // The deck round a 11 x 38 teaching pool; the pool's north end is open.
  span('deck', [ -15.2, deck - 0.35, -4.2 ], [ -13, deck, 40 ])
  span('deck', [ -13, deck - 0.35, -4.2 ], [ -2, deck, 2 ])
  span('deck', [ -2, deck - 0.35, -4.2 ], [ 3.2, deck, 42 ])
  span('poolTile', [ -13, deck - 1.45, 2 ], [ -2, deck - 1.15, 40 ])
  span('poolTile', [ -13.3, deck - 1.45, 2 ], [ -13, deck, 40.3 ])
  span('poolTile', [ -2, deck - 1.45, 2 ], [ -1.7, deck, 40.3 ])
  // The infinity edge: a weir a hand below the deck, then nothing but the sea.
  span('poolTile', [ -13.3, deck - 1.45, 40 ], [ -1.7, water - 0.02, 40.3 ])
  span('poolTile', [ -13.3, deck - 2.4, 40.3 ], [ -1.7, deck - 1.9, 41.2 ])
  span('navy', [ -13, water - 0.03, 40.02 ], [ -1.7, water - 0.01, 40.32 ])
  span({ mat: 'poolWater' }, [ -13.3, deck - 2, 40.32 ], [ -1.7, water - 0.02, 40.36 ])
  span({ mat: 'poolWater', lastLap: 0 }, [ -13, water - 0.02, 2 ], [ -2, water, 40.3 ])
  span({ mat: 'poolWater', firstLap: 1, lastLap: 1 }, [ -13, deck - 0.04, 2 ], [ -2, deck - 0.02, 40.3 ])
  span({ mat: 'poolWater', firstLap: 2 }, [ -15.2, deck + 0.08, -4.2 ], [ 3.2, deck + 0.1, 42 ])
  for (const x of [ -11.6, -8.85, -6.15, -3.4 ]) {
    span('laneLine', [ x - 0.13, deck - 1.149, 4 ], [ x + 0.13, deck - 1.14, 38 ])
    for (const z of [ 4, 38 ])
      span('laneLine', [ x - 0.5, deck - 1.149, z - 0.13 ], [ x + 0.5, deck - 1.14, z + 0.13 ])
    span('laneLine', [ x - 0.13, deck - 0.9, 2.001 ], [ x + 0.13, deck - 0.25, 2.01 ])
  }
  for (const x of [ -10.25, -7.5, -4.75 ])
    laneRope(stage, x, 2.1, 40, water + 0.02)
  span('navy', [ -13, deck - 0.01, 1.7 ], [ -2, deck + 0.002, 2 ])
  for (const z of [ 6, 22, 34 ]) {
    // Pool steps: two rails over the coping into the water.
    for (const x of [ -2.6, -3.3 ])
      bar('galvanised', [ x, deck + 0.85, z ], [ x, water - 0.9, z - 0.2 ], 0.024)
    for (const y of [ -0.3, -0.6 ])
      span('galvanised', [ -3.35, water + y, z - 0.25 ], [ -2.55, water + y + 0.03, z - 0.1 ])
  }

  // Walls: tile to the west and south, a colonnade on the east, open north.
  span('wallTile', [ -15.6, deck, -4.2 ], [ -15.2, 21.2, 42 ])
  span('glass', [ -15.25, 17, -4.2 ], [ -15.15, 20.6, 42 ])
  span('wallTile', [ -15.6, deck, -4.6 ], [ -0.9, 21.2, -4.2 ])
  span('wallTile', [ 0.9, deck, -4.6 ], [ 3.2, 21.2, -4.2 ])
  span('wallTile', [ -0.9, 15.4, -4.6 ], [ 0.9, 21.2, -4.2 ])
  for (let z = -4; z <= 42; z += 6.5) {
    span('concrete', [ 2.7, deck, z - 0.25 ], [ 3.2, 21.2, z + 0.25 ])
    span('concrete', [ -15.2, deck, z - 0.25 ], [ -14.8, 21.2, z + 0.25 ])
    // Roof truss across the hall.
    span('galvanised', [ -15.2, 20.7, z - 0.08 ], [ 3.2, 21.2, z + 0.08 ])
    span('galvanised', [ -15.2, 21.9, z - 0.06 ], [ 3.2, 22, z + 0.06 ])
    for (let x = -14; x < 3; x += 2.4)
      bar('galvanised', [ x, 21, z ], [ x + 1.2, 21.95, z ], 0.03, 6)
  }
  span('concrete', [ -15.6, 21.2, -4.6 ], [ 3.2, 21.5, -4.2 ])
  span('concrete', [ 2.7, 21.2, -4.2 ], [ 3.2, 21.6, 42 ])
  span('glass', [ -15.2, 21.96, -4.2 ], [ 3.2, 22.02, 42 ])
  for (let x = -15.2; x <= 3.2; x += 1.8)
    span('galvanised', [ x - 0.03, 21.92, -4.2 ], [ x + 0.03, 22.06, 42 ])
  lamps(stage, RIGS[0], [ 0.5, 0.18, 0.5 ])
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 7; j++)
      bar('steel', [ -12 + i * 6, 20.1, -0.75 + j * 6.5 ], [ -12 + i * 6, 20.9, -0.75 + j * 6.5 ], 0.012, 4)

  for (let z = 4; z < 38; z += 7)
    bench(stage, -14.6, deck, z, 'z', 2.8)
  // A lifeguard chair on the east deck.
  for (const [ dx, dz ] of [[ -0.35, -0.3 ], [ 0.35, -0.3 ], [ -0.35, 0.3 ], [ 0.35, 0.3 ]])
    bar('white', [ 1.6 + dx, deck, 18 + dz ], [ 1.6 + dx * 0.6, deck + 1.9, 18 + dz * 0.6 ], 0.03, 6)
  span('white', [ 1.2, deck + 1.85, 17.7 ], [ 2, deck + 1.92, 18.3 ])
  span('white', [ 1.2, deck + 1.9, 18.25 ], [ 2, deck + 2.5, 18.3 ])
  // Under the deck, the hall's tiled podium (in TILED); the gutter under the
  // weir rests on its ledge, the east deck on its shoulder.
  span('mosaic', [ -1.7, deck - 2.4, 40.3 ], [ 3.2, deck - 0.35, 42 ])
}

export function buildAnnex (stage: Stage): void {
  const { span, box }     = stage
  const [ x0, floor, z0 ] = RIGS[1].min
  const [ x1, , z1 ]      = RIGS[1].max
  const top               = floor + 0.35
  span('carpet', [ x0, floor, z0 ], [ x1, top, z1 ])
  span('ceiling', [ x0, 13.65, z0 ], [ x1, 13.78, z1 ])
  span('concrete', [ x0 - 0.3, 13.78, z0 - 0.3 ], [ x1 + 0.3, 14.3, z1 + 0.3 ])
  span('concrete', [ x0 - 0.3, floor - 0.3, z0 - 0.3 ], [ x1 + 0.3, floor, z1 + 0.3 ])
  span({ mat: 'floodWater', firstLap: 1, lastLap: 1 }, [ x0, top + 0.05, z0 ], [ x1, top + 0.06, z1 ])
  span({ mat: 'floodWater', firstLap: 2 }, [ x0, top + 0.6, z0 ], [ x1, top + 0.61, z1 ])

  // A curtain wall all round: mullions every 1.5 m, a spandrel below.
  const wall = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az)
    const n   = Math.round(len / 1.5)
    for (let i = 0; i <= n; i++) {
      const x = ax + (bx - ax) * i / n
      const z = az + (bz - az) * i / n
      span('galvanised', [ x - 0.05, top, z - 0.05 ], [ x + 0.05, 13.65, z + 0.05 ])
      if (i === n)
        continue

      const mx = ax + (bx - ax) * (i + 0.5) / n
      const mz = az + (bz - az) * (i + 0.5) / n
      const hx = ax === bx ? 0.03 : 0.75
      const hz = az === bz ? 0.03 : 0.75
      if (flumeDistance(mx, mz) < 1.4)
        continue
      span('partition', [ mx - hx, top, mz - hz ], [ mx + hx, top + 0.75, mz + hz ])
      span('glass', [ mx - hx, top + 0.75, mz - hz ], [ mx + hx, 13.65, mz + hz ])
    }
  }
  wall(x0, z0, x1, z0)
  wall(x0, z1, x1, z1)
  wall(x0, z0, x0, z1)
  wall(x1, z0, x1, z1)

  for (const x of [ 26, 38, 50 ])
    for (const z of [ 36.5, 47, 57 ])
      if (flumeDistance(x, z) > 1.6)
        span('plaster', [ x - 0.35, top, z - 0.35 ], [ x + 0.35, 13.65, z + 0.35 ])

  // Workstations in clusters of four wherever the flume is not.
  for (let x = 22.5; x < x1 - 2; x += 3.4)
    for (let z = 34; z < z1 - 2; z += 3.2) {
      if (flumeDistance(x + 1.5, z + 1.4) < 3.2)
        continue
      span('partition', [ x, top, z + 1.37 ], [ x + 3, top + 1.45, z + 1.43 ])
      span('partition', [ x + 1.47, top, z ], [ x + 1.53, top + 1.45, z + 2.8 ])
      for (const [ dx, dz ] of [[ 0, 0 ], [ 1.55, 0 ], [ 0, 1.45 ], [ 1.55, 1.45 ]]) {
        const cx = x + dx + 0.7
        const cz = z + dz + 0.6
        span('timber', [ cx - 0.65, top + 0.72, cz - 0.38 ], [ cx + 0.65, top + 0.75, cz + 0.38 ])
        span('steel', [ cx - 0.6, top, cz - 0.3 ], [ cx - 0.56, top + 0.72, cz + 0.3 ])
        span('steel', [ cx + 0.56, top, cz - 0.3 ], [ cx + 0.6, top + 0.72, cz + 0.3 ])
        if (hash1(cx * 3.1 + cz) > 0.35)
          span('navy', [ cx - 0.25, top + 0.75, cz - 0.05 ], [ cx + 0.25, top + 1.05, cz - 0.03 ])

        const chair = hash1(cx + cz * 7.3) * 0.5
        span('rubber', [ cx - 0.24 + chair * 0.3, top + 0.42, cz + 0.5 ], [ cx + 0.24 + chair * 0.3, top + 0.48, cz + 0.95 ])
        span('rubber', [ cx - 0.22 + chair * 0.3, top + 0.48, cz + 0.92 ], [ cx + 0.22 + chair * 0.3, top + 0.95, cz + 0.97 ])
        span('steel', [ cx - 0.02 + chair * 0.3, top, cz + 0.7 ], [ cx + 0.02 + chair * 0.3, top + 0.42, cz + 0.74 ])
      }
    }
  lamps(stage, RIGS[1], [ 1.18, 0.04, 0.58 ], 'coldLamp')
  box('lamp', [ x0 + 0.4, 13.2, 40 ], [ 0.05, 0.18, 0.4 ])
  piles(stage, x0 + 2, x1 - 2, z0 + 2, z1 - 2, floor - 0.3, 8)
}

export function buildSpiral (stage: Stage): void {
  const route = getRoute()
  const helix = route.legs.find(leg => leg.act === 'spiral')!
  const cx    = helix.centerX
  const cz    = helix.centerZ
  const core  = 4.1
  const sides = 28
  const mesh  = stage.geometry('shuttered')
  for (let i = 0; i < sides; i++) {
    const a      = i / sides * Math.PI * 2
    const b      = (i + 1) / sides * Math.PI * 2
    const pa: V3 = [ cx + Math.sin(a) * core, 0, cz + Math.cos(a) * core ]
    const pb: V3 = [ cx + Math.sin(b) * core, 0, cz + Math.cos(b) * core ]
    mesh.quad([ pb[0], SEABED, pb[2] ], [ pb[0], 17.5, pb[2] ], [ pa[0], 17.5, pa[2] ], [ pa[0], SEABED, pa[2] ])
    for (let level = 0; level < 5; level++) {
      const y = 1 + level * 3.4
      if ((i + level * 3) % 4 !== 0)
        continue

      const m = (a + b) / 2
      stage.box({ mat: 'lamp', lastLap: level % 2 === 0 ? 2 : 0 },
                [ cx + Math.sin(m) * (core + 0.01), y, cz + Math.cos(m) * (core + 0.01) ], [ 0.22, 1.3, 0.22 ])
    }
  }
  stage.span('concrete', [ cx - core - 0.3, 17.5, cz - core - 0.3 ], [ cx + core + 0.3, 18.1, cz + core + 0.3 ])
  stage.span('concrete', [ cx - core - 1, -1, cz - core - 1 ], [ cx + core + 1, 0.5, cz + core + 1 ])

  // Outer columns where neither the approach nor the exit runs.
  for (const deg of [ 30, 150, 210, 270 ]) {
    const a = deg * Math.PI / 180
    const x = cx + Math.sin(a) * 7.95
    const z = cz + Math.cos(a) * 7.95
    stage.bar('galvanised', [ x, SEABED, z ], [ x, 12.4, z ], 0.16, 10)
  }
}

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
function turnedBox (stage: Stage, mat: Style['mat'], c: V3, half: V3, rot: M3): void {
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
function tip (angle: number, yaw: number): M3 {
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

export function buildLounge (stage: Stage): void {
  const { span, box }     = stage
  const [ x0, floor, z0 ] = RIGS[2].min
  const [ x1, roof, z1 ]  = RIGS[2].max
  span('terrazzo', [ x0, floor - 0.3, z0 ], [ x1, floor, z1 ])
  span('concrete', [ x0 - 0.4, roof, z0 - 0.4 ], [ 27, roof + 0.5, z1 + 0.4 ])
  span('concrete', [ 33, roof, z0 - 0.4 ], [ x1 + 0.4, roof + 0.5, z1 + 0.4 ])
  span('concrete', [ 27, roof, z0 - 0.4 ], [ 33, roof + 0.5, -61 ])
  span('concrete', [ 27, roof, -54 ], [ 33, roof + 0.5, z1 + 0.4 ])
  span('wallTile', [ x0, floor, z0 - 0.4 ], [ x1, roof, z0 ])
  span('wallTile', [ x0, floor, z1 ], [ x1, roof, z1 + 0.4 ])
  for (const x of [ x0 - 0.4, x1 ]) {
    span('wallTile', [ x, floor, z0 ], [ x + 0.4, roof, -59.5 ])
    span('wallTile', [ x, floor, -55.5 ], [ x + 0.4, roof, z1 ])
    span('wallTile', [ x, -2.6, -59.5 ], [ x + 0.4, roof, -55.5 ])
  }
  for (let x = x0 + 4; x < x1; x += 6)
    for (const z of [ -62.5, -52.5 ])
      span('wallTile', [ x - 0.35, floor, z - 0.35 ], [ x + 0.35, roof, z + 0.35 ])

  // Bleachers to the south, benches facing a wall of lane targets to the north.
  for (let step = 0; step < 5; step++) {
    const y = floor + step * 0.42
    span('concrete', [ x0 + 1, floor, z0 + step * 0.75 ], [ x1 - 1, y + 0.42, z0 + step * 0.75 + 0.75 ])
    span('timber', [ x0 + 1, y + 0.42, z0 + step * 0.75 + 0.1 ], [ x1 - 1, y + 0.47, z0 + step * 0.75 + 0.42 ])
  }
  for (let x = x0 + 3; x < x1 - 2; x += 3.6)
    for (const z of [ -57.5 - 3, -57.5 + 3.2 ])
      bench(stage, x, floor, z, 'x', 2.6)
  for (let x = x0 + 3; x < x1; x += 4) {
    span('laneLine', [ x - 0.12, floor + 0.6, z1 - 0.02 ], [ x + 0.12, roof - 0.6, z1 ])
    span('laneLine', [ x - 0.6, roof - 1.2, z1 - 0.02 ], [ x + 0.6, roof - 0.96, z1 ])
  }
  lamps(stage, RIGS[2], [ 0.9, 0.08, 0.3 ], 'coldLamp')
  span('sand', [ -6000, SEABED - 0.4, -6000 ], [ 6000, SEABED - 0.05, 6000 ])
  for (let i = 0; i < 40; i++) {
    const x = hash1(i * 3.1) * 80 - 20
    const z = -40 - hash1(i * 7.7) * 40
    if (x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1)
      continue

    const r = 0.3 + hash1(i) * 0.9
    box('rock', [ x, SEABED + r * 0.4, z ], [ r * 1.6, r, r * 1.3 ])
  }
}

export function buildSorting (stage: Stage): void {
  const { span, box, bar } = stage
  const route              = getRoute()
  const loop               = route.legs.find(leg => leg.act === 'carousel')!
  const cx                 = loop.centerX
  const cz                 = loop.centerZ
  const [ x0, floor, z0 ]  = RIGS[3].min
  const [ x1, roof, z1 ]   = RIGS[3].max
  const top                = floor + 0.15
  // The floor, with the sump the tube surfaces through.
  span('deck', [ x0, floor - 0.4, z0 ], [ x1, top, -59.5 ])
  span('deck', [ x0, floor - 0.4, -55.5 ], [ x1, top, z1 ])
  span('deck', [ x0, floor - 0.4, -59.5 ], [ -8, top, -55.5 ])
  span('poolTile', [ -8, -3, -59.6 ], [ x1, top, -59.5 ])
  span('poolTile', [ -8, -3, -55.5 ], [ x1, top, -55.4 ])
  span({ mat: 'poolWater' }, [ -8, -0.02, -59.5 ], [ x1, 0, -55.5 ])
  for (const z of [ -59.5, -55.5 ])
    span('hazard', [ -8, top, z - 0.12 ], [ x1, top + 0.01, z + 0.12 ])

  // Corrugated walls on portal frames; the east roller door stands open.
  span('corrugated', [ x0 - 0.2, top, z0 ], [ x0, roof, z1 ])
  span('corrugated', [ x0, top, z0 - 0.2 ], [ x1, roof, z0 ])
  span('corrugated', [ x0, top, z1 ], [ -1.2, roof, z1 + 0.2 ])
  span('corrugated', [ 1.2, top, z1 ], [ x1, roof, z1 + 0.2 ])
  span('corrugated', [ -1.2, 3.4, z1 ], [ 1.2, roof, z1 + 0.2 ])
  span('corrugated', [ x1, top, z0 ], [ x1 + 0.2, roof, -50 ])
  span('corrugated', [ x1, top, -42 ], [ x1 + 0.2, roof, z1 ])
  span('corrugated', [ x1, 5.2, -50 ], [ x1 + 0.2, roof, -42 ])
  span('hazard', [ x1 - 0.05, top, -50.3 ], [ x1 + 0.25, 5.2, -50 ])
  span('hazard', [ x1 - 0.05, top, -42 ], [ x1 + 0.25, 5.2, -41.7 ])
  span('steel', [ x1 - 0.4, 5.2, -50.3 ], [ x1 + 0.3, 5.8, -41.7 ])
  span('corrugated', [ x0, roof, z0 ], [ x1, roof + 0.2, z1 ])
  for (let z = z0 + 0.1; z < z1; z += 6) {
    span('steel', [ x0, top, z ], [ x0 + 0.3, roof, z + 0.2 ])
    span('steel', [ x1 - 0.3, top, z ], [ x1, roof, z + 0.2 ])
    span('steel', [ x0, roof - 0.5, z ], [ x1, roof, z + 0.2 ])
  }
  lamps(stage, RIGS[3], [ 0.45, 0.2, 0.45 ], 'coldLamp')

  // The carousel: a steel plinth and sloping plates round a centre island.
  const plates = stage.geometry('rubber')
  const plinth = stage.geometry('steel')
  for (let i = 0; i < 48; i++) {
    const a  = i / 48 * Math.PI * 2
    const b  = (i + 1) / 48 * Math.PI * 2
    const at = (r: number, y: number, t: number): number[] => [ cx + Math.sin(t) * r, y, cz + Math.cos(t) * r ]
    plates.quad(at(3.6, top + 0.62, a), at(3.6, top + 0.62, b), at(2.5, top + 0.95, b), at(2.5, top + 0.95, a))
    plinth.quad(at(3.62, top, a), at(3.62, top + 0.62, a), at(3.62, top + 0.62, b), at(3.62, top, b))
    plinth.quad(at(2.48, top + 0.95, a), at(2.48, top + 1.05, a), at(1.8, top + 1.05, b), at(1.8, top + 0.95, b))
  }
  span('galvanised', [ cx - 1.8, top, cz - 1.8 ], [ cx + 1.8, top + 1.05, cz + 1.8 ])
  box({ mat: 'poolTile', carried: true }, [ 0, 0, 0 ], [ 0.3, 0.05, 0.3 ])
  box({ mat: 'poolWater', carried: true }, [ 0, -0.03, 0 ], [ 0.6, 0.01, 0.5 ])

  // Wire cages along the west wall; numbered shelving on the south.
  for (let z = z0 + 1; z < z1 - 2; z += 2.2) {
    for (let k = 0; k <= 8; k++) {
      bar('galvanised', [ x0 + 0.3, top, z + k * 0.25 ], [ x0 + 0.3, top + 2.4, z + k * 0.25 ], 0.008, 4)
      bar('galvanised', [ x0 + 1.5, top, z + k * 0.25 ], [ x0 + 1.5, top + 2.4, z + k * 0.25 ], 0.008, 4)
    }
    for (let y = 0.3; y < 2.5; y += 0.3)
      bar('galvanised', [ x0 + 1.5, top + y, z ], [ x0 + 1.5, top + y, z + 2 ], 0.008, 4)
    if (hash1(z) > 0.3)
      span('timber', [ x0 + 0.5, top + 0.02, z + 0.3 ], [ x0 + 1.3, top + 0.6, z + 1.2 ])
  }
  for (let x = x0 + 4; x < -2; x += 2.6) {
    for (const y of [ 0.1, 0.8, 1.5, 2.2 ])
      span('steel', [ x, top + y, z0 + 0.2 ], [ x + 2.4, top + y + 0.04, z0 + 0.9 ])
    for (const dx of [ 0, 2.36 ])
      span('steel', [ x + dx, top, z0 + 0.2 ], [ x + dx + 0.04, top + 2.4, z0 + 0.9 ])
    span('yellow', [ x + 0.9, top + 2.25, z0 + 0.88 ], [ x + 1.5, top + 2.42, z0 + 0.92 ])
    for (const y of [ 0.14, 0.84, 1.54 ])
      if (hash1(x * 3 + y) > 0.4)
        span('timber', [ x + 0.2 + hash1(x + y) * 0.8, top + y, z0 + 0.3 ], [ x + 1.1 + hash1(x + y) * 0.8, top + y + 0.45, z0 + 0.8 ])
  }
  bench(stage, x0 + 6, top, z1 - 1.5, 'x', 3)
  piles(stage, x0 + 1, x1 - 1, z0 + 1, z1 - 1, floor - 0.4, 6.5)
}

/** The tiled blocks, laid out once: the podium, the pier, its pillars and the two rooms. */
function tiledSea (): [V3, V3][] {
  const out: [V3, V3][] = []
  const block = (min: V3, max: V3) => out.push([ min, max ])
  const { x0, x1, z0, z1, deck } = PODIUM
  block([ x0, SEABED, z0 ], [ x1, deck - 1.46, z1 ])
  block([ x0, SEABED, z1 ], [ x1, deck - 2.4, 41.2 ])
  block([ x0, deck - 1.46, z0 ], [ -13.3, deck - 0.35, z1 ])
  block([ -13.3, deck - 1.46, z0 ], [ -1.7, deck - 0.35, 2 ])
  block([ -1.7, deck - 1.46, z0 ], [ x1, deck - 0.35, z1 ])

  // The pier, broken twice: where it has gone the slab lies under the swell.
  const px = [ PIER.x - PIER.half, PIER.x + PIER.half ]
  let from = PIER.south
  for (const g of [ ...PIER.gaps, Infinity ]) {
    const to = Math.min(g - PIER.gap, PIER.north)
    block([ px[0], SEABED, from ], [ px[1], PIER.top, to ])
    if (g < PIER.north)
      block([ px[0] + 0.2, SEABED, to ], [ px[1] - 0.3, -0.7, g + PIER.gap ])
    from = g + PIER.gap
  }

  // Pillars either side, close enough that the sea runs in a slot between.
  for (let k = 0; k < PILLAR.count; k++)
    for (const side of [ -1, 1 ]) {
      const cx     = PIER.x + side * PILLAR.off
      const cz     = PILLAR.first + k * PILLAR.pitch
      const h      = PILLAR.half
      const seed   = hash1(k * 7.1 + side * 3.3)
      const broken = (k === 1 && side < 0) || (k === 3 && side > 0)
      const top    = broken ? 6 + seed * 3 : 14 + seed * 16
      block([ cx - h, SEABED, cz - h ], [ cx + h, top, cz + h ])
      if (broken) {
        block([ cx - h, top, cz - h ], [ cx + h * 0.2, top + 1.4 + seed, cz + h * 0.6 ])
        block([ cx - h, top + 1.4 + seed, cz - h ], [ cx - h * 0.3, top + 2.3 + seed * 1.5, cz ])
      }
    }

  // Along the drop from the pool to the annex the flume runs out between two
  // rows of tiled pillars, the sea in the slot below it.
  for (const [ i, x ] of SLOT.x.entries())
    for (const side of [ -1, 1 ]) {
      const cz  = SLOT.z + side * SLOT.off
      const top = 15.2 + hash1(i * 4.7 + side) * 3.5
      block([ x - SLOT.half, SEABED, cz - SLOT.half ], [ x + SLOT.half, top, cz + SLOT.half ])
    }

  // Two rooms standing in the water: three tiled walls, a doorway in one,
  // the fourth side open to the sea.
  type Side = 'x0' | 'x1' | 'z0' | 'z1'
  const room = (ax: number, bx: number, az: number, bz: number, h: number, door: Side, open: Side) => {
    const t = 0.4
    const walls: [Side, V3, V3][] = [
      [ 'x0', [ ax, SEABED, az ], [ ax + t, h, bz ]],
      [ 'x1', [ bx - t, SEABED, az ], [ bx, h, bz ]],
      [ 'z0', [ ax, SEABED, az ], [ bx, h, az + t ]],
      [ 'z1', [ ax, SEABED, bz - t ], [ bx, h, bz ]],
    ]
    for (const [ side, min, max ] of walls) {
      if (side === open)
        continue
      if (side !== door) {
        block(min, max)
        continue
      }
      // The doorway: 2.2 wide, 3.6 above the sea bed's datum, mid-wall.
      const along = side[0] === 'x' ? 2 : 0
      const mid   = (min[along] + max[along]) / 2
      const left  = [ ...max ] as V3
      const right = [ ...min ] as V3
      const head  = [ ...min ] as V3
      const headMax = [ ...max ] as V3
      left[along]    = mid - 1.1
      right[along]   = mid + 1.1
      head[along]    = mid - 1.1
      head[1]        = 3.6
      headMax[along] = mid + 1.1
      block(min, left)
      block(right, max)
      block(head, headMax)
    }
  }
  room(34, 42, 10, 22, 7, 'x0', 'x1')
  room(8, 15.5, -28, -18, 9, 'x1', 'z1')
  return out
}

/** A pool ladder hung over a tiled edge into the sea: rails over the coping, rungs below. */
function ladder (stage: Stage, x: number, top: number, z: number, out: number): void {
  for (const dz of [ -0.3, 0.3 ]) {
    stage.bar('galvanised', [ x - out * 0.25, top, z + dz ], [ x - out * 0.25, top + 0.9, z + dz ], 0.024, 6)
    stage.bar('galvanised', [ x - out * 0.25, top + 0.9, z + dz ], [ x + out * 0.18, top + 0.9, z + dz ], 0.024, 6)
    stage.bar('galvanised', [ x + out * 0.18, top + 0.9, z + dz ], [ x + out * 0.18, -1.6, z + dz ], 0.024, 6)
  }
  for (let y = top - 0.4; y > -1.5; y -= 0.35)
    stage.span('galvanised', [ x + out * 0.18 - 0.04, y, z - 0.3 ], [ x + out * 0.18 + 0.04, y + 0.03, z + 0.3 ])
}

export function buildTiledSea (stage: Stage): void {
  for (const [ min, max ] of TILED)
    stage.span('mosaic', min, max)
  // Coping along the pier: a rounded nosing tile, a little proud of the face.
  for (const side of [ -1, 1 ]) {
    const x = PIER.x + side * PIER.half
    let from: number = PIER.south
    for (const g of [ ...PIER.gaps, Infinity ]) {
      const to = Math.min(g - PIER.gap, PIER.north)
      stage.bar('white', [ x, PIER.top, from + 0.1 ], [ x, PIER.top, to - 0.1 ], 0.06, 8)
      from = g + PIER.gap
    }
  }
  ladder(stage, PIER.x + PIER.half, PIER.top, -20, 1)
  ladder(stage, PIER.x - PIER.half, PIER.top, 4, -1)
  ladder(stage, PIER.x + PIER.half, PIER.top, 19, 1)
  ladder(stage, 34.4, 1.2, 16, 1)
  // A broken pillar's fallen block, half out of the water.
  turnedBox(stage, 'mosaic', [ PIER.x - PILLAR.off - 3.6, -0.6, PILLAR.first + PILLAR.pitch + 2 ], [ 1.6, 1.2, 1.4 ], tip(0.5, 0.4))
}
