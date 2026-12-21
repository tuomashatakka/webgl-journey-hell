// What grows by the road: the unit trees, built once, a metre to the metre.
//
// A crown is a handful of lobes. Its wood is grown toward points strewn in them
// (𐕣/geometry/branching) and its leaves are sprays (leafAtlas.ts) hung on them,
// so limbs lead to leaves and there is sky between the boughs.
//
// Both meshes are in order of importance, limbs thickest first and sprays
// shuffled lobe by lobe, and every vertex carries the point it shrinks to and
// its rank in that order (0 first, 1 last). The vertex shader draws a share of
// them by distance (`treeShare`), so a tree has one mesh and no level that pops.

import { VERTEX_FLOATS } from '𐕣/geometry/meshBuilder'
import { branchLimbs, growBranches } from '𐕣/geometry/branching'
import { mulberry32 } from '𐕣/math/rng'
import { mix } from '𐕣/math/scalar'
import { cross3, norm3 } from '𐕣/math/vec3'
import type { V3 } from '𐕣/math/vec3'


/** The kinds, and the order `buildSpecies` returns them in. */
export const KIND = { OAK: 0, ASH: 1, THORN: 2, HEDGE: 3 } as const

export type TreeKind = typeof KIND[keyof typeof KIND]

export interface TreeMesh {
  vertices: Float32Array;
  indices:  Uint32Array;
}

export interface Species {

  /** Middle of the crown above the ground, its radius across and its half height. */
  crown: V3;
  wood:  TreeMesh | null;
  leaf:  TreeMesh;

  /** Metres past which nothing of it is drawn (a hedge's leaves lie on a solid bank). */
  reach: number;

  /** Leaf tones, shade side and sun side, linear. */
  dark: V3;
  lit:  V3;
}

interface Form {
  seed:   number;
  trunk:  number;
  foot:   number;
  crown:  V3;
  lobes:  number;
  sprays: number;

  /** Edge of a spray, metres. */
  spray: number;
  reach: number;
  dark:  V3;
  lit:   V3;
}

interface Lobe {
  at: V3;
  r:  number;
}

/** Beyond any tree that can be seen. */
const FAR = 1e4

const FORMS: Record<TreeKind, Form> = {
  [KIND.OAK]: {
    seed:   11,
    trunk:  2.4,
    foot:   0.36,
    crown:  [ 6.3, 3.7, 3.1 ],
    lobes:  13,
    sprays: 940,
    spray:  1.15,
    reach:  FAR,
    dark:   [ 0.026, 0.05, 0.012 ],
    lit:    [ 0.075, 0.115, 0.024 ],
  },
  [KIND.ASH]: {
    seed:   23,
    trunk:  3,
    foot:   0.25,
    crown:  [ 7.3, 2.6, 4.1 ],
    lobes:  12,
    sprays: 740,
    spray:  1.05,
    reach:  FAR,
    dark:   [ 0.036, 0.062, 0.018 ],
    lit:    [ 0.105, 0.145, 0.034 ],
  },
  [KIND.THORN]: {
    seed:   37,
    trunk:  1.1,
    foot:   0.2,
    crown:  [ 3.5, 2.6, 1.8 ],
    lobes:  8,
    sprays: 420,
    spray:  0.95,
    reach:  FAR,
    dark:   [ 0.03, 0.05, 0.016 ],
    lit:    [ 0.085, 0.11, 0.032 ],
  },
  [KIND.HEDGE]: {
    seed:   53,
    trunk:  0,
    foot:   0,
    crown:  [ 1, 1.35, 1.15 ],
    lobes:  8,
    sprays: 190,
    spray:  0.62,
    reach:  150,
    dark:   [ 0.028, 0.05, 0.016 ],
    lit:    [ 0.08, 0.115, 0.03 ],
  },
}

const add = (a: V3, b: V3, k: number): V3 => [ a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k ]

/** An even direction from two numbers in [0, 1). */
function direction (a: number, b: number): V3 {
  const y = 2 * a - 1
  const r = Math.sqrt(1 - y * y)
  return [ r * Math.cos(b * Math.PI * 2), y, r * Math.sin(b * Math.PI * 2) ]
}

/** The crown's lobes: spread round it by the golden angle, filling its outer half, a big one in the middle. */
function lobesOf (f: Form, rng: () => number): Lobe[] {
  const [ y, across, up ] = f.crown
  const mean              = Math.cbrt(across * across * up)
  const lobes: Lobe[]     = [{ at: [ 0, y, 0 ], r: mean * 0.55 }]
  for (let i = 1; i < f.lobes; i++) {
    const h    = 1 - 2 * (i - 0.5) / (f.lobes - 1)
    const a    = i * 2.39996 + rng() * 0.7
    const ring = Math.sqrt(1 - h * h)
    const out  = 0.6 + 0.12 * rng()
    const r    = mean * (0.36 + 0.1 * rng())
    lobes.push({ at: [ Math.cos(a) * ring * across * out, y + h * up * out, Math.sin(a) * ring * across * out ], r })
  }
  return lobes
}

/** One vertex of the standard layout, the shard slot holding (what it shrinks to, rank). */
function put (into: number[], p: V3, n: V3, u: number, v: number, to: V3, rank: number): void {
  into.push(...p, ...n, u, v, ...to, rank)
}

/**
 * The sprays: quads facing mostly out of the crown and somewhat any way, in the
 * outer part of their lobe. The rank is their order, and the lobes take turns,
 * so any first share of them covers the whole crown.
 */
function leafMesh (f: Form, lobes: Lobe[], rng: () => number): TreeMesh {
  const vertices: number[] = []
  const indices: number[]  = []
  for (let i = 0; i < f.sprays; i++) {
    const lobe = lobes[i % lobes.length]
    const out  = direction(rng(), rng())
    const at   = add(lobe.at, out, lobe.r * mix(0.62, 1.02, Math.sqrt(rng())))
    at[1]      = Math.max(at[1], f.spray * 0.3)

    const n    = norm3(add(add(out, direction(rng(), rng()), 0.75), [ 0, 1, 0 ], 0.25))
    const side = norm3(cross3(Math.abs(n[1]) > 0.9 ? [ 1, 0, 0 ] : [ 0, 1, 0 ], n))
    const spin = rng() * Math.PI * 2
    const T    = add([ side[0] * Math.cos(spin), side[1] * Math.cos(spin), side[2] * Math.cos(spin) ], cross3(n, side), Math.sin(spin))
    const B    = cross3(n, T)
    const half = f.spray * (0.42 + 0.2 * rng())
    const base = i * 4
    for (const [ u, v ] of [[ 0, 0 ], [ 1, 0 ], [ 1, 1 ], [ 0, 1 ]])
      put(vertices, add(add(at, T, (u * 2 - 1) * half), B, (v * 2 - 1) * half), n, u, v, at, i / f.sprays)
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) }
}

/** The wood: a tapered tube for each limb, thickest first, uv (once round, metres along). */
function woodMesh (f: Form, lobes: Lobe[], rng: () => number): TreeMesh {
  const attractors = Array.from({ length: 170 }, (_, i): V3 => {
    const lobe = lobes[i % lobes.length]
    return add(lobe.at, direction(rng(), rng()), lobe.r * Math.cbrt(rng()) * 0.9)
  })
  const nodes = growBranches({
    attractors, trunk: f.trunk, step: 0.42, kill: 0.55, lift: 0.12, foot: f.foot, tip: 0.017, maxNodes: 1200,
  })
  const limbs              = branchLimbs(nodes).sort((a, b) => nodes[b[1]].radius - nodes[a[1]].radius)
  const vertices: number[] = []
  const indices: number[]  = []
  const ends: number[]     = []
  limbs.forEach((run, li) => {
    const thick = nodes[run[1]].radius
    const sides = thick > 0.12 ? 9 : thick > 0.045 ? 5 : 3
    let along    = 0
    let side: V3 = [ 1, 0, 0 ]
    run.forEach((id, k) => {
      const p    = nodes[id].pos
      const prev = nodes[run[Math.max(0, k - 1)]].pos
      const next = nodes[run[Math.min(run.length - 1, k + 1)]].pos
      const dir  = norm3(add(next, prev, -1))
      side = norm3(add(side, dir, -(side[0] * dir[0] + side[1] * dir[1] + side[2] * dir[2])))

      const across = cross3(dir, side)
      // A limb leaves its fork at its own thickness, and the trunk flares into the ground.
      const r      = k === 0 && li > 0 ? thick : nodes[id].radius * (id === 0 ? 1.45 : 1)
      along += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2])

      const base = vertices.length / VERTEX_FLOATS
      for (let i = 0; i <= sides; i++) {
        const a = i / sides * Math.PI * 2
        const n = norm3(add([ side[0] * Math.cos(a), side[1] * Math.cos(a), side[2] * Math.cos(a) ], across, Math.sin(a)))
        put(vertices, add(p, n, r), n, i / sides, along, p, li)
        if (k > 0 && i < sides) {
          const below = base - sides - 1
          indices.push(below + i, below + i + 1, base + i + 1, below + i, base + i + 1, base + i)
        }
      }
    })
    ends.push(indices.length)
  })
  // A limb's rank is where its indices end, so the share of the indices drawn
  // is the share of the ranks: a thick limb is more triangles than a twig.
  for (let o = VERTEX_FLOATS - 1; o < vertices.length; o += VERTEX_FLOATS)
    vertices[o] = ends[vertices[o]] / indices.length
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) }
}

/** Every kind, by `KIND`. */
export function buildSpecies (): Species[] {
  return Object.values(FORMS).map(f => {
    const rng   = mulberry32(f.seed)
    const lobes = lobesOf(f, rng)
    return {
      crown: f.crown,
      wood:  f.foot > 0 ? woodMesh(f, lobes, rng) : null,
      leaf:  leafMesh(f, lobes, rng),
      reach: f.reach,
      dark:  f.dark,
      lit:   f.lit,
    }
  })
}
