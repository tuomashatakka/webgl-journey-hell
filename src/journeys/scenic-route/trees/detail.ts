// How much of a tree is drawn, by how far off it is: the one rule, on the CPU
// (which trees, how many indices) and in the vertex shader (which sprays, how
// large), from the same constants.

import { clamp } from '𐕣/math/scalar'
import { chunk } from '𐕣/glsl/chunk'
import { SHADOW_HALF } from '../scene/shared'
import type { Species } from './species'


/** Floats per tree: (x, y, z, yaw), (scale, seed, lean, kind). */
export const TREE_FLOATS = 8

/** A tree is whole to this many metres; past it the share falls as the inverse of the distance. */
const WHOLE = 48

/**
 * The share up close: over 1, because a part is on its way out over the last
 * fifth under the share, and up close none of them is.
 */
const MOST = 1.25

/** The least share a tree is drawn with, however far off. */
const LEAST = 0.09

/** Past this the fog has closed over a tree. */
const TREE_REACH = 1500

/** Cosine of the widest half angle a view has (the mirror's, corner to corner). */
const VIEW_CONE = 0.3

/** Where the levels part, metres: a level draws the indices its nearest tree could need. */
const LEVELS = [ 0, 60, 110, 200, 400 ]

/** The share of a tree drawn at `dist` metres, `detail` 0..1 of it at most (and a little over). */
export function treeShare (dist: number, detail: number): number {
  return detail * clamp(WHOLE / Math.max(dist, 1), LEAST, MOST)
}

/** The same in GLSL, and the scale of one part of rank `rank` under it: whole, then shrinking away as the share comes down to it. */
export const treeShareChunk = chunk('scenic/treeShare', /* glsl */`
float treeShare (float dist, float detail) {
  return detail * clamp(${WHOLE.toFixed(1)} / max(dist, 1.0), ${LEAST}, ${MOST});
}
float partScale (float rank, float share) {
  return 1.0 - smoothstep(share * 0.8, share, rank);
}
`)

/** A run of the instance buffer drawn with one share of the mesh. */
export interface TreeRange {
  first: number;
  count: number;
  share: number;
}

/** Whom a pass draws for: the eye the detail is measured from, and what it can see. */
export interface TreeView {
  eye:    ArrayLike<number>;
  detail: number;

  /** The view's axis, for a camera: a tree wholly outside `VIEW_CONE` of it is dropped. */
  fwd: ArrayLike<number> | null;

  /** The middle of the sun's box, for the shadow pass: a tree outside it is dropped. */
  box: ArrayLike<number> | null;
}

/**
 * The trees a view wants, nearest level first, appended to `out` from instance
 * `first`: the ranges to draw them by. A tree is judged as the sphere round it.
 */
export function pickTrees (
  trees: Float32Array, species: Species, view: TreeView, out: Float32Array, first: number,
): TreeRange[] {
  const { eye, fwd, box }   = view
  const [ mid, across, up ] = species.crown
  const reach               = Math.min(species.reach, TREE_REACH)
  const ranges              = LEVELS.map(near => ({ first: 0, count: 0, share: treeShare(near, view.detail) }))
  let n                     = first
  LEVELS.forEach((near, level) => {
    const far           = LEVELS[level + 1] ?? Infinity
    ranges[level].first = n
    for (let o = 0; o < trees.length; o += TREE_FLOATS) {
      const dx   = trees[o] - eye[0]
      const dy   = trees[o + 1] - eye[1]
      const dz   = trees[o + 2] - eye[2]
      const dist = Math.hypot(dx, dy, dz)
      if (dist < near || dist >= far || dist > reach)
        continue

      const size = trees[o + 4] * (Math.max(across, up) + mid)
      if (fwd && dx * fwd[0] + dy * fwd[1] + dz * fwd[2] < VIEW_CONE * dist - size)
        continue
      if (box && Math.hypot(trees[o] - box[0], trees[o + 1] - box[1], trees[o + 2] - box[2]) > SHADOW_HALF * Math.SQRT2 + size)
        continue
      out.set(trees.subarray(o, o + TREE_FLOATS), n * TREE_FLOATS)
      n++
    }
    ranges[level].count = n - ranges[level].first
  })
  return ranges.filter(r => r.count > 0)
}
