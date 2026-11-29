// The tiled sea: white mosaic standing in open water, the look the whole
// ride is set in. The pool hall's podium, a pier between pillar rows, two
// open rooms, and the slot of pillars the flume drops through to the annex.

import { hash1 } from '@wjh/math/scalar'
import { tip, turnedBox } from './breakwater'
import { SEABED } from './rooms'
import type { Stage } from './stage'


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

/** The tiled blocks, laid out once: the podium, the pier, its pillars and the two rooms. */
function tiledSea (): [V3, V3][] {
  const out: [V3, V3][]          = []
  const block                    = (min: V3, max: V3) => out.push([ min, max ])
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
      const broken = k === 1 && side < 0 || k === 3 && side > 0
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
    const t                       = 0.4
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
      const along    = side[0] === 'x' ? 2 : 0
      const mid      = (min[along] + max[along]) / 2
      const left     = [ ...max ] as V3
      const right    = [ ...min ] as V3
      const head     = [ ...min ] as V3
      const headMax  = [ ...max ] as V3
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
