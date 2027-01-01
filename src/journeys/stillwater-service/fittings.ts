// What more than one room is fitted out with: lamps on a rig's grid, piles
// under a slab, benches; and how near the flume a thing may stand.

import type { Rig } from './rigs'
import { SEABED } from './rigs'
import { getRoute } from './route'
import type { Stage, Style } from './stage'


type V3 = [number, number, number]

/** A point offset in a thing's own frame, turned by its yaw. */
export function placed (o: V3, yaw: number, x: number, y: number, z: number): V3 {
  return [ o[0] + x * Math.cos(yaw) + z * Math.sin(yaw), o[1] + y, o[2] + z * Math.cos(yaw) - x * Math.sin(yaw) ]
}

/** One fitting of `size` at every lamp of a rig, `rise` over the lamp's own height. */
export function lamps (stage: Stage, rig: Rig, size: V3, mat: Style['mat'] = 'lamp', rise = 0): void {
  const [ x0, z0, dx, dz ] = rig.grid
  const nx                 = Math.floor((rig.max[0] - x0) / dx)
  const nz                 = Math.floor((rig.max[2] - z0) / dz)
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++)
      stage.box(mat, [ x0 + (i + 0.5) * dx, rig.lampY + rise, z0 + (j + 0.5) * dz ], size)
}

/** Concrete piles from the sea bed up to a slab. */
export function piles (stage: Stage, x0: number, x1: number, z0: number, z1: number, top: number, pitch: number): void {
  for (let x = x0; x <= x1 + 0.01; x += pitch)
    for (let z = z0; z <= z1 + 0.01; z += pitch) {
      if (flumeDistance(x, z) < 1.6)
        continue
      stage.span('concrete', [ x - 0.35, SEABED, z - 0.35 ], [ x + 0.35, top, z + 0.35 ])
      stage.span('concrete', [ x - 0.6, -0.6, z - 0.6 ], [ x + 0.6, 0.4, z + 0.6 ])
    }
}

/** Nearest distance in plan from (x, z) to the flume, sampled. */
export function flumeDistance (x: number, z: number): number {
  const route = getRoute()
  const q     = { x: 0, y: 0, z: 0 }
  let best    = Infinity
  for (let s = 0; s < route.length; s += 1) {
    route.curve.pointAtDistance(s, q)
    best = Math.min(best, Math.hypot(q.x - x, q.z - z))
  }
  return best
}

/** A slatted bench on two steel frames. */
export function bench (stage: Stage, x: number, y: number, z: number, along: 'x' | 'z', length: number): void {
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
