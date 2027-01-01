// The enclosed rooms' light rigs: each one's bounds, how open it is to the sky,
// and its grid of lamps. The shader lights from the same table the fittings are
// placed from, so a lamp that fails is dark in both.

export const SEABED = -8.4

export const RIGS: Rig[] = [
  { min: [ -15.2, 13.6, -4.2 ], max: [ 3.2, 21.2, 42 ], open: 0.55, lampY: 20, grid: [ -15, -4, 6, 6.5 ], color: [ 0.86, 0.96, 0.8 ], power: 28 },
  { min: [ 20, 10.6, 32 ], max: [ 56, 13.75, 60 ], open: 0.2, lampY: 13.62, grid: [ 20, 32, 3, 3.6 ], color: [ 0.8, 0.97, 0.84 ], power: 3.2 },
  { min: [ 14, SEABED, -66 ], max: [ 46, -1.2, -49 ], open: 0.75, lampY: -1.8, grid: [ 14, -66, 8, 8.5 ], color: [ 0.35, 0.9, 0.85 ], power: 6 },
  { min: [ -18, 0.4, -64 ], max: [ 8, 7.2, -34 ], open: 0.32, lampY: 6.6, grid: [ -18, -64, 5.2, 6 ], color: [ 0.82, 0.96, 0.86 ], power: 15, dry: 0 },
]

/** The annex's place in the table. */
export const ANNEX = 1

export const ROOM_COUNT = RIGS.length

type V3 = [number, number, number]

export interface Rig {
  min:   V3;
  max:   V3;
  open:  number;
  lampY: number;
  grid:  [number, number, number, number];
  color: V3;
  power: number;

  /** A room at sea level: the height over which no swell comes into it. */
  dry?: number;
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
