// What an office is left with: desks in clusters of four round a cross of
// fabric screens, a terminal and a chair to each, and what stands by the
// columns. The large pieces are for the whole room; what is small is apart, so
// that it is drawn only from near by.

import { hash1 } from '𐕣/math/scalar'
import { placed } from './fittings'
import type { Stage } from './stage'


/** A cluster of four desks in plan: a cross of screens `height` tall, metres. */
export const CLUSTER = { x: 3, z: 2.8, height: 1.4 } as const

const DESK = { width: 1.32, depth: 0.7, height: 0.73 } as const

type V3 = [number, number, number]

/** The four desks of a cluster whose corner is (x, z): where each stands and the way its back is turned. */
function desksOf (x: number, y: number, z: number): { at: V3; yaw: number; seed: number }[] {
  return [ 0, 1, 2, 3 ].map(i => {
    const side = i < 2 ? -1 : 1
    const at   = [ x + CLUSTER.x * (i % 2 ? 0.75 : 0.25), y, z + CLUSTER.z / 2 + side * (DESK.depth / 2 + 0.04) ] as V3
    return { at, yaw: side < 0 ? 0 : Math.PI, seed: at[0] * 3.1 + at[2] * 7.3 }
  })
}

/** A fabric screen between two points in plan: cloth, an aluminium cap and a post at each end. */
function screen ({ span }: Stage, a: [number, number], b: [number, number], y: number): void {
  const t = 0.028
  const c = 0.033
  span('partition', [ a[0] - t, y + 0.06, a[1] - t ], [ b[0] + t, y + CLUSTER.height, b[1] + t ])
  span('stainless', [ a[0] - c, y + CLUSTER.height, a[1] - c ], [ b[0] + c, y + CLUSTER.height + 0.03, b[1] + c ])
  for (const [ px, pz ] of [ a, b ])
    span('stainless', [ px - c, y, pz - c ], [ px + c, y + CLUSTER.height, pz + c ])
}

/** A chair pushed back from a desk: seat, back, column, and the star it stands on. */
function chair (stage: Stage, at: V3, yaw: number): void {
  const part = (mat: 'upholstery' | 'rubber' | 'stainless', x: number, y: number, z: number, size: V3, turn = 0) =>
    stage.box(mat, placed(at, yaw, x, y, z), size, yaw + turn)
  part('upholstery', 0, 0.46, 0, [ 0.48, 0.08, 0.46 ])
  part('upholstery', 0, 0.78, -0.23, [ 0.44, 0.42, 0.06 ])
  part('rubber', 0, 0.55, -0.25, [ 0.07, 0.3, 0.03 ])
  stage.bar('stainless', placed(at, yaw, 0, 0.08, 0), placed(at, yaw, 0, 0.43, 0), 0.025, 6)
  for (let i = 0; i < 3; i++)
    part('rubber', 0, 0.06, 0, [ 0.56, 0.03, 0.045 ], i * Math.PI / 3)
}

/** The desks, screens, terminals and chairs of a cluster. */
export function cluster (stage: Stage, x: number, y: number, z: number): void {
  const mx = x + CLUSTER.x / 2
  const mz = z + CLUSTER.z / 2
  screen(stage, [ x, mz ], [ x + CLUSTER.x, mz ], y)
  screen(stage, [ mx, z + 0.25 ], [ mx, z + CLUSTER.z - 0.25 ], y)
  for (const { at, yaw, seed } of desksOf(x, y, z)) {
    const box = (mat: Parameters<Stage['box']>[0], u: number, v: number, w: number, size: V3, turn = 0) =>
      stage.box(mat, placed(at, yaw, u, v, w), size, yaw + turn)
    const { width, depth, height } = DESK
    box('laminate', 0, height, 0, [ width, 0.03, depth ])
    box('putty', width / 2 - 0.22, 0.35, 0.02, [ 0.4, 0.68, depth - 0.1 ])
    box('putty', -width / 2 + 0.03, 0.36, 0, [ 0.03, 0.7, depth - 0.08 ])

    const h1 = hash1(seed)
    const h2 = hash1(seed * 1.7 + 3)
    if (h1 > 0.16)
      terminal(stage, placed(at, yaw, -0.12 + h2 * 0.2, height + 0.015, 0.08), yaw + (h1 - 0.5) * 0.7, h2)
    if (h2 > 0.1)
      chair(stage, placed(at, yaw, -0.2 + h1 * 0.3, 0, -0.62 - h2 * 0.3), yaw + (h1 - 0.5) * 3)
  }
}

/** A cathode-ray terminal on its foot, its face toward local -z; one in six was never switched off. */
function terminal (stage: Stage, at: V3, yaw: number, luck: number): void {
  const part = (mat: Parameters<Stage['box']>[0], y: number, z: number, size: V3) =>
    stage.box(mat, placed(at, yaw, 0, y, z), size, yaw)
  part('putty', 0.02, 0, [ 0.26, 0.04, 0.26 ])
  part('putty', 0.235, -0.06, [ 0.4, 0.36, 0.1 ])
  part('putty', 0.235, 0.05, [ 0.34, 0.31, 0.14 ])
  part('putty', 0.225, 0.17, [ 0.24, 0.22, 0.12 ])
  part('darkGlass', 0.25, -0.111, [ 0.31, 0.24, 0.006 ])
  if (luck > 0.82)
    part({ mat: 'screen', lastLap: luck > 0.92 ? 1 : 0 }, 0.25, -0.116, [ 0.28, 0.21, 0.004 ])
}

/** What is on, under and over a cluster's desks: keyboards, telephones, paper, trays, drawer pulls, bins. */
export function desktop (stage: Stage, x: number, y: number, z: number): void {
  for (const { at, yaw, seed } of desksOf(x, y, z)) {
    const top = DESK.height + 0.015
    const h   = (k: number) => hash1(seed * 2.3 + k * 5.7)
    const box = (mat: Parameters<Stage['box']>[0], u: number, v: number, w: number, size: V3, turn = 0) =>
      stage.box(mat, placed(at, yaw, u, v, w), size, yaw + turn)
    box('putty', -0.1 + h(1) * 0.1, top + 0.012, -0.2, [ 0.44, 0.024, 0.15 ], (h(2) - 0.5) * 0.3)
    for (const v of [ 0.2, 0.42, 0.62 ])
      box('stainless', DESK.width / 2 - 0.22, v, -DESK.depth / 2 + 0.064, [ 0.12, 0.012, 0.014 ])
    if (h(3) > 0.35) {
      box('navy', 0.45, top + 0.025, -0.02, [ 0.17, 0.05, 0.2 ], 0.3)
      box('navy', 0.4, top + 0.066, -0.02, [ 0.045, 0.03, 0.2 ], 0.3)
    }
    for (let i = 0; i < 3; i++)
      if (h(10 + i) > 0.4)
        box('white', -0.45 + h(20 + i) * 0.2, top + 0.002 + i * 0.003, -0.15 + h(30 + i) * 0.2, [ 0.21, 0.003, 0.297 ], h(40 + i) * 2)
    if (h(4) > 0.5)
      for (let i = 0; i < 2; i++)
        box('darkGlass', -0.48, top + 0.03 + i * 0.07, 0.18, [ 0.26, 0.008, 0.3 ])
    // Notes and a calendar pinned to the screen behind.
    for (let i = 0; i < 3; i++)
      if (h(50 + i) > 0.45)
        box(i === 1 ? 'yellow' : 'white', -0.5 + i * 0.42 + h(60 + i) * 0.15, 1.02 + h(70 + i) * 0.2, DESK.depth / 2 + 0.008, i === 1 ? [ 0.08, 0.08, 0.002 ] : [ 0.21, 0.297, 0.002 ])
    if (h(5) > 0.4)
      stage.turned('darkGlass', ...binAt(at, yaw), 10)
  }
}

/** A waste bin under a desk, as `turned` takes it. */
function binAt (at: V3, yaw: number): [number, number, [number, number][]] {
  const [ x, y, z ] = placed(at, yaw, -0.35, 0, 0.1)
  return [ x, z, [[ 0.11, y ], [ 0.14, y + 0.3 ], [ 0.13, y + 0.3 ], [ 0.1, y + 0.02 ], [ 0, y + 0.02 ]]]
}

/** Four-drawer filing cabinets in a row along z, their fronts toward `side` x. */
function cabinets ({ span }: Stage, x: number, y: number, z: number, count: number, side: 1 | -1): void {
  for (let i = 0; i < count; i++) {
    const a = z + i * 0.47
    span('putty', [ x - 0.31, y, a ], [ x + 0.31, y + 1.32, a + 0.46 ])
    for (let k = 0; k < 4; k++) {
      const v    = y + 0.06 + k * 0.315
      const out  = hash1(a * 3.7 + k * 9.1) > 0.86 ? 0.28 : 0.012
      const face = x + side * (0.31 + out)
      span('putty', [ Math.min(face, x + side * 0.3), v, a + 0.015 ], [ Math.max(face, x + side * 0.3), v + 0.3, a + 0.445 ])
      span('stainless', [ face - 0.012, v + 0.2, a + 0.17 ], [ face + 0.012, v + 0.215, a + 0.29 ])
    }
  }
}

/** A water cooler: a cabinet, its tap recess, the bottle upside down on it. */
function cooler ({ span, turned }: Stage, x: number, y: number, z: number): void {
  span('white', [ x - 0.16, y, z - 0.16 ], [ x + 0.16, y + 0.95, z + 0.16 ])
  span('darkGlass', [ x - 0.165, y + 0.62, z - 0.11 ], [ x - 0.155, y + 0.84, z + 0.11 ])
  turned('laneBlue', x, z, [[ 0.05, y + 0.95 ], [ 0.135, y + 1.03 ], [ 0.135, y + 1.32 ], [ 0.11, y + 1.35 ], [ 0, y + 1.35 ]], 14)
}

/** A photocopier: paper drawers, the glass under its lid, a tray of what nobody collected. */
function copier ({ span }: Stage, x: number, y: number, z: number): void {
  span('putty', [ x - 0.34, y + 0.05, z - 0.5 ], [ x + 0.34, y + 0.86, z + 0.5 ])
  for (const v of [ 0.12, 0.34 ])
    span('caseGrey', [ x - 0.35, y + v, z - 0.45 ], [ x - 0.335, y + v + 0.19, z + 0.45 ])
  span('caseGrey', [ x - 0.3, y + 0.86, z - 0.48 ], [ x + 0.34, y + 0.89, z + 0.48 ])
  span('putty', [ x - 0.28, y + 0.89, z - 0.46 ], [ x + 0.34, y + 0.98, z + 0.4 ])
  span('putty', [ x - 0.25, y + 0.6, z + 0.5 ], [ x + 0.25, y + 0.62, z + 0.82 ])
  span('white', [ x - 0.15, y + 0.62, z + 0.52 ], [ x + 0.15, y + 0.645, z + 0.73 ])
}

/** What stands against a column: cabinets on one side, and on the other a cooler or the copier. */
export function byColumn (stage: Stage, x: number, y: number, z: number, which: number): void {
  const side = which % 2 ? 1 : -1
  cabinets(stage, x - side * 0.7, y, z - 0.94, 4, side === 1 ? -1 : 1)
  if (side === 1)
    copier(stage, x + 0.75, y, z)
  else
    cooler(stage, x - 0.55, y, z)
}
