// THE ANNEX: an open-plan office over the sea, the flume laid across its
// carpet. Its surfaces are office.ts, its furniture workstation.ts.

import { flumeDistance, lamps, piles } from './fittings'
import { CARPET, FLOOD, TROFFER } from './office'
import { ANNEX, RIGS } from './rigs'
import type { Stage } from './stage'
import { byColumn, CLUSTER, cluster, desktop } from './workstation'


const RIG               = RIGS[ANNEX]

const [ X0, FLOOR, Z0 ] = RIG.min
const [ X1, , Z1 ]      = RIG.max

/** The ceiling's face. */
const CEILING = 13.65

/** The curtain wall's transom, over a seated rider's head. */
const TRANSOM = CARPET + 2.02

/** Columns in plan, and the room each is left by the desks. */
const COLUMNS = { x: [ 26, 38, 50 ], z: [ 36.5, 47, 57 ], half: 0.35, clear: 1.5 } as const

/** What is small is drawn by the block, `size` square, from within `range` of its middle. */
const BLOCK = { size: 9, range: 15 } as const

interface Spot {
  x: number;
  z: number;
}

/** Every column that does not stand in the flume's way. */
function columnSpots (): Spot[] {
  return COLUMNS.x.flatMap(x => COLUMNS.z.map(z => ({ x, z }))).filter(c => flumeDistance(c.x, c.z) > 1.6)
}

/** The corner of every cluster of desks: on a grid, wherever neither the flume nor a column is. */
export function clusterSpots (): Spot[] {
  const spots: Spot[] = []
  const columns       = columnSpots()
  const near          = (c: Spot, x: number, z: number) =>
    Math.abs(c.x - x - CLUSTER.x / 2) < CLUSTER.x / 2 + COLUMNS.clear - 0.5 && Math.abs(c.z - z - CLUSTER.z / 2) < CLUSTER.z / 2 + COLUMNS.clear - 0.5
  for (let x = X0 + 1.5; x < X1 - CLUSTER.x; x += 3.9)
    for (let z = Z0 + 1.2; z < Z1 - CLUSTER.z; z += 3.9)
      if (flumeDistance(x + CLUSTER.x / 2, z + CLUSTER.z / 2) >= 3 && !columns.some(c => near(c, x, z)))
        spots.push({ x, z })
  return spots
}

export function buildAnnex (stage: Stage): void {
  shell(stage)
  curtainWall(stage)
  for (const { x, z } of columnSpots())
    stage.span('gypsum', [ x - COLUMNS.half, CARPET, z - COLUMNS.half ], [ x + COLUMNS.half, CEILING, z + COLUMNS.half ])
  lamps(stage, RIG, [ TROFFER.x, 0.05, TROFFER.z ], 'troffer', 0.02)
  furniture(stage)
  piles(stage, X0 + 2, X1 - 2, Z0 + 2, Z1 - 2, FLOOR - 0.3, 8)
}

/** Slab, carpet, ceiling, and the water on each lap. */
function shell ({ span, box }: Stage): void {
  span('carpet', [ X0, FLOOR, Z0 ], [ X1, CARPET, Z1 ])
  span('ceiling', [ X0, CEILING, Z0 ], [ X1, CEILING + 0.13, Z1 ])
  span('concrete', [ X0 - 0.3, CEILING + 0.13, Z0 - 0.3 ], [ X1 + 0.3, 14.3, Z1 + 0.3 ])
  span('concrete', [ X0 - 0.3, FLOOR - 0.3, Z0 - 0.3 ], [ X1 + 0.3, FLOOR, Z1 + 0.3 ])
  for (const lap of [ 1, 2 ] as const)
    span({ mat: 'floodWater', firstLap: lap, lastLap: lap }, [ X0, CARPET + FLOOD[lap] - 0.01, Z0 ], [ X1, CARPET + FLOOD[lap], Z1 ])
  box('lamp', [ X0 + 0.4, 13.2, 40 ], [ 0.05, 0.18, 0.4 ])
}

/** Fogged glass all round: mullions every 1.5 m, a sill and a transom, a spandrel below. Where the flume runs, only what is over the transom. */
function curtainWall (stage: Stage): void {
  const side = (ax: number, az: number, bx: number, bz: number) => {
    const count = Math.round(Math.hypot(bx - ax, bz - az) / 1.5)
    const at    = (i: number): Spot => ({ x: ax + (bx - ax) * i / count, z: az + (bz - az) * i / count })
    for (let i = 0; i <= count; i++) {
      const { x, z } = at(i)
      const foot     = flumeDistance(x, z) < 1 ? TRANSOM : CARPET
      stage.span('galvanised', [ x - 0.05, foot, z - 0.05 ], [ x + 0.05, CEILING, z + 0.05 ])
      if (i < count)
        panel(stage, at(i + 0.5), az === bz)
    }
  }
  side(X0, Z0, X1, Z0)
  side(X0, Z1, X1, Z1)
  side(X0, Z0, X0, Z1)
  side(X1, Z0, X1, Z1)
}

/** One bay of the curtain wall about its middle. */
function panel ({ span }: Stage, { x, z }: Spot, alongX: boolean): void {
  const pane = (mat: 'spandrel' | 'glass' | 'galvanised', thick: number, y0: number, y1: number) => {
    const hx = alongX ? 0.75 : thick
    const hz = alongX ? thick : 0.75
    span(mat, [ x - hx, y0, z - hz ], [ x + hx, y1, z + hz ])
  }
  const sill = CARPET + 0.7
  pane('galvanised', 0.045, TRANSOM, TRANSOM + 0.06)
  pane('glass', 0.03, TRANSOM + 0.06, CEILING)
  if (flumeDistance(x, z) < 1.4)
    return
  pane('spandrel', 0.03, CARPET, sill)
  pane('galvanised', 0.09, sill, sill + 0.05)
  pane('glass', 0.03, sill + 0.05, TRANSOM)
}

/** The large pieces for the whole room; what is on the desks by the block. */
function furniture (stage: Stage): void {
  const spots = clusterSpots()
  stage.clutter({ x: (X0 + X1) / 2, z: (Z0 + Z1) / 2, range: 50 }, () => {
    for (const { x, z } of spots)
      cluster(stage, x, CARPET, z)
    for (const [ i, { x, z }] of columnSpots().entries())
      byColumn(stage, x, CARPET, z, i)
  })
  for (const [ key, block ] of Map.groupBy(spots, s => [ s.x - X0, s.z - Z0 ].map(v => Math.floor(v / BLOCK.size)).join())) {
    const [ i, j ] = key.split(',').map(Number)
    stage.clutter({ x: X0 + (i + 0.5) * BLOCK.size, z: Z0 + (j + 0.5) * BLOCK.size, range: BLOCK.range }, () => {
      for (const { x, z } of block)
        desktop(stage, x, CARPET, z)
    })
  }
}
