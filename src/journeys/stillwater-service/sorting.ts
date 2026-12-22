// LOST PROPERTY: a white sorting hall at sea level, a steel shed on portal
// frames with the flume run round its baggage carousel. The surfaces that
// repeat (the sheeting, the plates, the mesh) are hall.ts; what was left in it
// is luggage.ts.

import { hash1 } from '𐕣/math/scalar'
import { bench, lamps, piles } from './fittings'
import { CAROUSEL } from './hall'
import { leftThings, numeral, umbrella } from './luggage'
import { RIGS } from './rigs'
import type { Stage } from './stage'


const RIG               = RIGS[3]

const [ X0, FLOOR, Z0 ] = RIG.min
const [ X1, ROOF, Z1 ]  = RIG.max
const TOP               = FLOOR + 0.15

/** The sump the tube surfaces through, in the floor's south-east. */
const SUMP = { x: -8, z0: -59.5, z1: -55.5 } as const

/** The east roller door and the flume's way out to the lift. */
const DOOR = { z0: -50, z1: -42, top: 5.2 } as const
const EXIT = { half: 1.2, top: 3.4 } as const

/** Portal frames, set so that none stands in the door or over the sump. */
const FRAMES = [ -63.7, -60, -55, -50.4, -41.6, -38, -34.3 ]

const GIRTS = [ 1.9, 3.7, 5.5 ]

const CAGE = { depth: 1.7, bay: 2.2, height: 2.4 } as const

type V3 = [number, number, number]

export function buildSorting (stage: Stage): void {
  floorAndSump(stage)
  shell(stage)
  frames(stage)
  lighting(stage)
  carousel(stage)
  stage.clutter({ x: (X0 + X1) / 2, z: (Z0 + Z1) / 2, range: 60 }, () => {
    cages(stage)
    shelving(stage)
    for (let i = 0; i < 4; i++)
      trolley(stage, 6.4, -40.6 + i * 0.42)
  })
  bench(stage, X0 + 6, TOP, Z1 - 1.5, 'x', 3)
  bench(stage, X1 - 0.8, TOP, -52.6, 'z', 2.8)
  bench(stage, 4.4, TOP, Z1 - 0.8, 'x', 2.6)
  piles(stage, X0 + 1, X1 - 1, Z0 + 1, Z1 - 1, FLOOR - 0.4, 6.5)
}

function floorAndSump ({ span, turned }: Stage): void {
  span('deck', [ X0, FLOOR - 0.4, Z0 ], [ X1, TOP, SUMP.z0 ])
  span('deck', [ X0, FLOOR - 0.4, SUMP.z1 ], [ X1, TOP, Z1 ])
  span('deck', [ X0, FLOOR - 0.4, SUMP.z0 ], [ SUMP.x, TOP, SUMP.z1 ])
  // Tiled on three sides, the tile a centimetre proud of the slab it lines.
  span('poolTile', [ SUMP.x, -3, SUMP.z0 - 0.1 ], [ X1, TOP + 0.004, SUMP.z0 + 0.01 ])
  span('poolTile', [ SUMP.x, -3, SUMP.z1 - 0.01 ], [ X1, TOP + 0.004, SUMP.z1 + 0.1 ])
  span('poolTile', [ SUMP.x - 0.1, -3, SUMP.z0 ], [ SUMP.x + 0.01, TOP - 0.004, SUMP.z1 ])
  span({ mat: 'poolWater' }, [ SUMP.x, -0.02, SUMP.z0 ], [ X1, 0, SUMP.z1 ])
  for (const z of [ SUMP.z0, SUMP.z1 ])
    span('hazard', [ SUMP.x, TOP, z - 0.12 ], [ X1, TOP + 0.01, z + 0.12 ])
  // The line nobody waiting should cross.
  turned('yellow', CAROUSEL.x, CAROUSEL.z, [[ 4.5, TOP + 0.004 ], [ 4.4, TOP + 0.004 ]], 64)
}

/** White profiled sheeting on girts, the roller door half up in its guides, the way out framed. */
function shell ({ span }: Stage): void {
  const skin = 0.2
  span('cladding', [ X0 - skin, TOP, Z0 ], [ X0, ROOF, Z1 ])
  span('cladding', [ X0, TOP, Z0 - skin ], [ X1, ROOF, Z0 ])
  span('cladding', [ X0, TOP, Z1 ], [ -EXIT.half, ROOF, Z1 + skin ])
  span('cladding', [ EXIT.half, TOP, Z1 ], [ X1, ROOF, Z1 + skin ])
  span('cladding', [ -EXIT.half, EXIT.top, Z1 ], [ EXIT.half, ROOF, Z1 + skin ])
  span('cladding', [ X1, TOP, Z0 ], [ X1 + skin, ROOF, DOOR.z0 ])
  span('cladding', [ X1, TOP, DOOR.z1 ], [ X1 + skin, ROOF, Z1 ])
  span('cladding', [ X1, DOOR.top, DOOR.z0 ], [ X1 + skin, ROOF, DOOR.z1 ])
  span('cladding', [ X0, ROOF, Z0 ], [ X1, ROOF + skin, Z1 ])

  for (const y of GIRTS) {
    const g = 0.07
    span('frame', [ X0, y - g, Z0 ], [ X0 + g, y, Z1 ])
    span('frame', [ X0, y - g, Z0 ], [ X1, y, Z0 + g ])
    for (const [ a, b ] of y < EXIT.top ? [[ X0, -EXIT.half ], [ EXIT.half, X1 ]] : [[ X0, X1 ]])
      span('frame', [ a, y - g, Z1 - g ], [ b, y, Z1 ])
    for (const [ a, b ] of y < DOOR.top ? [[ Z0, DOOR.z0 ], [ DOOR.z1, Z1 ]] : [[ Z0, Z1 ]])
      span('frame', [ X1 - g, y - g, a ], [ X1, y, b ])
  }
  for (let x = X0 + 1.6; x < X1; x += 2.6)
    span('frame', [ x, ROOF - 0.14, Z0 ], [ x + 0.06, ROOF, Z1 ])

  // The door: hazard-striped guides, the box its curtain rolls into, and the
  // curtain's last slats hanging under it.
  span('hazard', [ X1 - 0.05, TOP, DOOR.z0 - 0.3 ], [ X1 + 0.25, DOOR.top, DOOR.z0 ])
  span('hazard', [ X1 - 0.05, TOP, DOOR.z1 ], [ X1 + 0.25, DOOR.top, DOOR.z1 + 0.3 ])
  span('galvanised', [ X1 - 0.45, DOOR.top, DOOR.z0 - 0.3 ], [ X1 + 0.3, DOOR.top + 0.6, DOOR.z1 + 0.3 ])
  for (let i = 0; i < 4; i++)
    span('stainless', [ X1 + 0.06, DOOR.top - 0.17 * (i + 1) + 0.012, DOOR.z0 ], [ X1 + 0.1, DOOR.top - 0.17 * i, DOOR.z1 ])
  span('rubber', [ X1 + 0.05, DOOR.top - 0.76, DOOR.z0 ], [ X1 + 0.11, DOOR.top - 0.69, DOOR.z1 ])

  for (const side of [ -1, 1 ]) {
    const x = side * EXIT.half
    span('frame', [ x - 0.07, TOP, Z1 - 0.1 ], [ x + 0.07, EXIT.top, Z1 + 0.26 ])
  }
  span('frame', [ -EXIT.half - 0.07, EXIT.top - 0.07, Z1 - 0.1 ], [ EXIT.half + 0.07, EXIT.top + 0.07, Z1 + 0.26 ])
}

/** An I-section between two corners: `web` runs along z, the flanges face along x or y. */
function portal ({ span }: Stage, min: V3, max: V3, stands: boolean): void {
  const flange = 0.018
  const web    = (min[2] + max[2]) / 2
  const k      = stands ? 0 : 1
  const near   = [ ...max ] as V3
  const far    = [ ...min ] as V3
  near[k]      = min[k] + flange
  far[k]       = max[k] - flange
  span('frame', min, near)
  span('frame', far, max)
  span('frame', [ min[0], min[1], web - 0.008 ], [ max[0], max[1], web + 0.008 ])
}

/** Seven portal frames: a stanchion each side on its base plate, the rafter, haunched where they meet. */
function frames (stage: Stage): void {
  const depth = 0.32
  const half  = 0.09
  for (const z of FRAMES) {
    for (const [ a, b ] of [[ X0 + 0.07, X0 + 0.07 + depth ], [ X1 - 0.07 - depth, X1 - 0.07 ]]) {
      portal(stage, [ a, TOP, z - half ], [ b, ROOF - 0.14, z + half ], true)
      stage.span('galvanised', [ a - 0.05, TOP, z - half - 0.06 ], [ b + 0.05, TOP + 0.025, z + half + 0.06 ])
    }
    portal(stage, [ X0, ROOF - 0.14 - depth, z - half ], [ X1, ROOF - 0.14, z + half ], false)
    for (const [ x, side ] of [[ X0 + 0.07 + depth, 1 ], [ X1 - 0.07 - depth, -1 ]])
      for (let i = 0; i < 4; i++) {
        const a = x + side * i * 0.2
        const y = ROOF - 0.14 - depth
        stage.span('frame', [ Math.min(a, a + side * 0.2), y - 0.42 * (1 - i / 4), z - 0.05 ], [ Math.max(a, a + side * 0.2), y, z + 0.05 ])
      }
  }
}

/** A twin batten under a white reflector at each lamp of the rig, hung on two rods. */
function lighting (stage: Stage): void {
  const { box, bar }       = stage
  const [ x0, z0, dx, dz ] = RIG.grid
  lamps(stage, RIG, [ 0.34, 0.05, 1.5 ], 'coldLamp')
  lamps(stage, RIG, [ 0.5, 0.05, 1.62 ], 'white', 0.06)
  for (let i = 0; i < Math.floor((X1 - x0) / dx); i++)
    for (let j = 0; j < Math.floor((Z1 - z0) / dz); j++) {
      const x = x0 + (i + 0.5) * dx
      const z = z0 + (j + 0.5) * dz
      box('white', [ x, RIG.lampY + 0.12, z ], [ 0.1, 0.09, 1.2 ])
      for (const side of [ -0.5, 0.5 ])
        bar('stainless', [ x, RIG.lampY + 0.15, z + side ], [ x, ROOF, z + side ], 0.006, 4)
    }
}

/** The carousel: plates over a stainless skirt with a rubber bumper, the island they turn round, its number over it. */
function carousel (stage: Stage): void {
  const { x, z, outer, inner } = CAROUSEL
  const { turned, span, bar }  = stage
  const rim                    = TOP + 0.62
  const crown                  = TOP + 0.95
  turned('rubber', x, z, [[ 3.48, TOP ], [ 3.48, TOP + 0.12 ]], 64)
  turned('stainless', x, z, [[ 3.62, TOP + 0.1 ], [ 3.62, rim - 0.02 ], [ 3.6, rim + 0.01 ], [ outer, rim + 0.01 ], [ outer, rim ]], 64)
  turned('rubber', x, z, [[ 3.62, TOP + 0.36 ], [ 3.67, TOP + 0.38 ], [ 3.67, TOP + 0.46 ], [ 3.62, TOP + 0.48 ]], 64)
  turned('plates', x, z, [[ outer, rim ], [ inner, crown ]], 64)
  turned('stainless', x, z, [[ inner, crown - 0.02 ], [ inner, crown + 0.12 ], [ inner - 0.03, crown + 0.15 ], [ inner - 0.18, crown + 0.15 ]], 64)
  turned('deck', x, z, [[ inner - 0.18, crown + 0.15 ], [ 0, crown + 0.15 ]], 48)

  // Where the bags would come up: a hooded chute behind strips of rubber.
  const y = crown + 0.15
  span('stainless', [ x - 0.8, y, z - 0.7 ], [ x - 0.72, y + 0.95, z + 0.9 ])
  span('stainless', [ x + 0.72, y, z - 0.7 ], [ x + 0.8, y + 0.95, z + 0.9 ])
  span('stainless', [ x - 0.8, y + 0.95, z - 0.7 ], [ x + 0.8, y + 1.03, z + 0.9 ])
  span('stainless', [ x - 0.8, y, z - 0.78 ], [ x + 0.8, y + 1.03, z - 0.7 ])
  for (let i = 0; i < 9; i++)
    span('rubber', [ x - 0.71 + i * 0.158, y + 0.02 + hash1(i * 2.3) * 0.05, z + 0.8 ], [ x - 0.71 + i * 0.158 + 0.15, y + 0.95, z + 0.815 ])
  span('hazard', [ x - 0.82, y + 0.95, z + 0.9 ], [ x + 0.82, y + 1.03, z + 0.92 ])

  // The board: a VI's worth of a number, black, both faces, on two rods.
  const sign = TOP + 3.5
  span('navy', [ x - 0.06, sign - 0.42, z - 0.75 ], [ x + 0.06, sign + 0.42, z + 0.75 ])
  span('frame', [ x - 0.075, sign + 0.42, z - 0.78 ], [ x + 0.075, sign + 0.47, z + 0.78 ])
  for (const side of [ -1, 1 ] as const) {
    numeral(stage, 6, [ x + side * 0.064, sign, z ], 'x', side, 0.6, 'yellow')
    bar('stainless', [ x, sign + 0.45, z + side * 0.6 ], [ x, ROOF, z + side * 0.6 ], 0.012, 5)
  }
}

/** Mesh cages down the west wall, a numbered gate to each, two shelves of what was handed in. */
function cages (stage: Stage): void {
  const { span, box } = stage
  const back          = X0 + 0.42
  const front         = back + CAGE.depth
  const count         = Math.floor((Z1 - Z0 - 1.6) / CAGE.bay)
  const start         = Z0 + 0.8
  const end           = start + count * CAGE.bay
  const height        = TOP + CAGE.height
  for (const y of [ TOP + 0.12, TOP + 1.2, height ])
    span('frame', [ front - 0.02, y - 0.02, start ], [ front + 0.02, y + 0.02, end ])
  span('mesh', [ front - 0.001, TOP + 0.12, start ], [ front + 0.001, height, end ])
  for (let i = 0; i <= count; i++) {
    const z = start + i * CAGE.bay
    span('frame', [ front - 0.025, TOP, z - 0.025 ], [ front + 0.025, height, z + 0.025 ])
    span('frame', [ back, height - 0.02, z - 0.02 ], [ front, height + 0.02, z + 0.02 ])
    span('mesh', [ back, TOP + 0.12, z - 0.001 ], [ front, height, z + 0.001 ])
    if (i === count)
      continue

    // The gate's own stile and lock, its number, and the shelves behind it.
    span('frame', [ front, TOP + 0.12, z + 0.95 ], [ front + 0.03, height, z + 0.99 ])
    box('stainless', [ front + 0.04, TOP + 1.12, z + 0.9 ], [ 0.03, 0.12, 0.08 ])
    span('yellow', [ front + 0.02, height - 0.36, z + 1.36 ], [ front + 0.03, height - 0.1, z + 1.74 ])
    numeral(stage, i + 1, [ front + 0.032, height - 0.23, z + 1.55 ], 'x', 1, 0.16, 'navy')

    const shelf = back + 0.45
    span('galvanised', [ back, TOP + 1.18, z + 0.06 ], [ back + 0.9, TOP + 1.21, z + CAGE.bay - 0.06 ])
    leftThings(stage, 'z', z + 0.1, z + CAGE.bay - 0.1, shelf + 0.1, TOP + 1.21, 0.5, 1, i * 2 + 1)
    if (hash1(i * 4.7) > 0.25)
      leftThings(stage, 'z', z + 0.1, z + CAGE.bay - 0.1, shelf + 0.45, TOP, 0.6, 1.1, i * 2 + 2)
    if (hash1(i * 9.1) > 0.5)
      umbrella(stage, [ front - 0.25, TOP, z + 0.3 ], [ front - 0.06, TOP + 0.95, z + 0.42 ])
  }
}

/** Numbered racking along the south wall, four shelves to a bay. */
function shelving (stage: Stage): void {
  const { span } = stage
  const bay      = 2.5
  const levels   = [ 0.1, 0.8, 1.5, 2.2 ]
  const z0       = Z0 + 0.42
  const z1       = z0 + 0.7
  const x0       = X0 + 3.2
  const count    = 6
  for (let i = 0; i <= count; i++)
    for (const z of [ z0, z1 ])
      span('frame', [ x0 + i * bay - 0.03, TOP, z - 0.03 ], [ x0 + i * bay + 0.03, TOP + 2.75, z + 0.03 ])
  for (let i = 0; i < count; i++) {
    const a = x0 + i * bay + 0.03
    const b = a + bay - 0.06
    for (const [ k, y ] of levels.entries()) {
      span('galvanised', [ a, TOP + y, z0 ], [ b, TOP + y + 0.02, z1 ])
      span('frame', [ a, TOP + y - 0.06, z1 - 0.01 ], [ b, TOP + y + 0.03, z1 + 0.02 ])
      if (hash1(i * 5.3 + k * 2.9) > 0.22)
        leftThings(stage, 'x', a, b, (z0 + z1) / 2 + 0.05, TOP + y + 0.02, 0.55, 0.64, 40 + i * 4 + k)
    }
    span('yellow', [ a + bay / 2 - 0.25, TOP + 2.72, z1 - 0.01 ], [ a + bay / 2 + 0.19, TOP + 3, z1 + 0.01 ])
    span('frame', [ a, TOP + 2.7, z1 - 0.03 ], [ b, TOP + 2.74, z1 + 0.03 ])
    numeral(stage, 21 + i, [ a + bay / 2 - 0.03, TOP + 2.86, z1 + 0.016 ], 'z', 1, 0.18, 'navy')
  }
}

/** A luggage trolley facing east, one of a nested row along z. */
function trolley ({ bar, span, box }: Stage, x: number, z: number): void {
  const deck = TOP + 0.2
  span('galvanised', [ x - 0.28, deck, z - 0.45 ], [ x + 0.28, deck + 0.02, z + 0.4 ])
  for (const side of [ -0.27, 0.27 ]) {
    bar('stainless', [ x + side, deck, z - 0.42 ], [ x + side, TOP + 1.02, z - 0.6 ], 0.014, 6)
    bar('stainless', [ x + side, deck, z + 0.4 ], [ x + side, deck + 0.28, z + 0.44 ], 0.012, 6)
    box('rubber', [ x + side, TOP + 0.08, z - 0.38 ], [ 0.035, 0.16, 0.16 ])
  }
  box('rubber', [ x, TOP + 0.08, z + 0.32 ], [ 0.035, 0.16, 0.16 ])
  bar('caseRed', [ x - 0.29, TOP + 1.02, z - 0.6 ], [ x + 0.29, TOP + 1.02, z - 0.6 ], 0.02, 6)
  bar('stainless', [ x - 0.27, TOP + 0.62, z - 0.51 ], [ x + 0.27, TOP + 0.62, z - 0.51 ], 0.01, 5)
}
