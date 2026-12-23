// Value noise on the CPU, for geometry that is grown once at build time: a
// height field, a rock face. Built on hash2, so a field is the same on every
// machine. The shaders' own noise is 𐕣/glsl/noise and is not this one.

import { hash2 } from './rng'


export interface Cell {

  /** The nearest cell's own number, 0..1. */
  id: number;

  /** Second-nearest distance less the nearest: 0 on the joint between two cells. */
  edge: number;
}

/** Smooth value noise, 0..1. */
function vnoise2 (x: number, z: number): number {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  let fx = x - ix
  let fz = z - iz
  fx = fx * fx * (3 - 2 * fx)
  fz = fz * fz * (3 - 2 * fz)

  const a = hash2(ix, iz)
  const b = hash2(ix + 1, iz)
  const c = hash2(ix, iz + 1)
  const d = hash2(ix + 1, iz + 1)
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz
}

/** Five octaves, 0..1. */
export function fbm2 (x: number, z: number): number {
  let amp = 0.5
  let sum = 0
  let px  = x
  let pz  = z
  for (let i = 0; i < 5; i++) {
    sum += amp * vnoise2(px, pz)
    px   = px * 2.03 + 17.1
    pz   = pz * 2.03 + 9.7
    amp *= 0.5
  }
  return sum
}

/** Ridged noise, 0..1, sharp crests. */
export function ridged2 (x: number, z: number): number {
  const r = 1 - Math.abs(fbm2(x, z) * 2 - 1)
  return r * r
}

/** Cellular noise over a jittered unit grid: which block a point is in, and how far from its joint. */
export function cells2 (x: number, z: number): Cell {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  let near = Infinity
  let next = Infinity
  let id   = 0
  for (let i = ix - 1; i <= ix + 1; i++)
    for (let k = iz - 1; k <= iz + 1; k++) {
      const d = Math.hypot(i + hash2(i, k) - x, k + hash2(i + 57, k - 113) - z)
      if (d < near) {
        next = near
        near = d
        id   = hash2(i - 31, k + 211)
      }
      else
        next = Math.min(next, d)
    }
  return { id, edge: next - near }
}
