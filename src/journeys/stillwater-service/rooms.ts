// The places the flume runs through, the sorting hall (sorting.ts) aside.
//
// Every room is built in world metres against the route it serves; an enclosed
// one stands in its light rig's bounds (rigs.ts).

import { hash1 } from '𐕣/math/scalar'
import { bench, flumeDistance, lamps, piles } from './fittings'
import { RIGS, SEABED } from './rigs'
import { getRoute } from './route'
import type { Stage } from './stage'


type V3 = [number, number, number]

/** A float rope across the pool, alternating red and white. */
function laneRope (stage: Stage, x: number, z0: number, z1: number, y: number): void {
  for (let z = z0, i = 0; z < z1; z += 0.42, i++)
    stage.bar(i % 3 === 0 ? 'white' : 'laneRed', [ x, y, z ], [ x, y, z + 0.4 ], 0.055, 6)
}

export function buildPool (stage: Stage): void {
  const { span, box, bar } = stage
  const deck               = 13.95
  const water              = deck - 0.12
  // The deck round a 11 x 38 teaching pool; the pool's north end is open.
  span('deck', [ -15.2, deck - 0.35, -4.2 ], [ -13, deck, 40 ])
  span('deck', [ -13, deck - 0.35, -4.2 ], [ -2, deck, 2 ])
  span('deck', [ -2, deck - 0.35, -4.2 ], [ 3.2, deck, 42 ])
  span('poolFloor', [ -13, deck - 1.45, 2 ], [ -2, deck - 1.15, 40 ])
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

/** Workstations in clusters of four wherever the flume is not. */
function workstations ({ span }: Stage): void {
  const [ , floor ]  = RIGS[1].min
  const [ x1, , z1 ] = RIGS[1].max
  const top          = floor + 0.35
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

  stage.clutter({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, range: 50 }, () => workstations(stage))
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
  // As far as the murk lets anyone see it from the tube, and no further.
  span('sand', [ -130, SEABED - 0.4, -190 ], [ 190, SEABED - 0.05, 130 ])
  for (let i = 0; i < 40; i++) {
    const x = hash1(i * 3.1) * 80 - 20
    const z = -40 - hash1(i * 7.7) * 40
    if (x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1)
      continue

    const r = 0.3 + hash1(i) * 0.9
    box('rock', [ x, SEABED + r * 0.4, z ], [ r * 1.6, r, r * 1.3 ])
  }
}
