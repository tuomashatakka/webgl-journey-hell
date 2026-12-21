// Branches grown by space colonisation (Runions et al. 2007): a crown is a cloud
// of points that want a leaf, and the wood grows toward whichever of them are
// nearest, a step at a time, until each has a twig beside it. Forks, crooked
// limbs and an empty middle come out of the competition; nothing is authored.
//
// The thickness follows the pipe model: a limb's cross-section is what all the
// tips it feeds need, r = tip · tips^(1/e), with e chosen so that the foot of the
// trunk comes out as thick as it was asked for.

import { norm3 } from '𐕣/math/vec3'
import type { V3 } from '𐕣/math/vec3'


export interface BranchNode {
  pos: V3;

  /** Index of the node it grew from; -1 at the root. Always less than its own index. */
  parent: number;
  radius: number;
}

export interface GrowthOptions {

  /** What the wood grows toward: the places a leaf wants to be. */
  attractors: readonly V3[];

  /** Clear trunk: it grows this far straight up before it looks at an attractor. */
  trunk: number;

  /** Length of one segment. */
  step: number;

  /** An attractor is reached, and forgotten, once wood is this close to it. */
  kill: number;

  /** Upward pull on every segment, 0 for none. */
  lift: number;

  /** Radius at the foot of the trunk and at a tip. */
  foot: number;
  tip:  number;

  /** Hard bound on the nodes grown. */
  maxNodes: number;
}

const gap = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

const toward = (a: V3, b: V3): V3 => norm3([ b[0] - a[0], b[1] - a[1], b[2] - a[2] ])

const stepFrom = (p: V3, d: V3, step: number): V3 => [ p[0] + d[0] * step, p[1] + d[1] * step, p[2] + d[2] * step ]

/** The skeleton, root first: a node's parent always comes before it. */
export function growBranches (o: GrowthOptions): BranchNode[] {
  const nodes: BranchNode[] = [{ pos: [ 0, 0, 0 ], parent: -1, radius: 0 }]
  const rise                = Math.max(1, Math.round(o.trunk / o.step))
  for (let i = 1; i <= rise; i++)
    nodes.push({ pos: [ 0, o.trunk * i / rise, 0 ], parent: i - 1, radius: 0 })

  // Each attractor's nearest node, kept up to date with only the new nodes.
  const live  = o.attractors.map(at => ({ at, near: 0, dist: Infinity }))
  let fresh   = 0
  let waiting = live
  while (nodes.length < o.maxNodes) {
    for (const a of waiting)
      for (let i = fresh; i < nodes.length; i++) {
        const d = gap(a.at, nodes[i].pos)
        if (d < a.dist) {
          a.dist = d
          a.near = i
        }
      }
    fresh   = nodes.length
    waiting = waiting.filter(a => a.dist > o.kill)

    // What pulls on each node: the sum of the directions, and the closest one alone.
    const pull = new Map<number, { sum: V3; closest: V3; dist: number }>()
    for (const { at, near, dist } of waiting) {
      const way  = toward(nodes[near].pos, at)
      const from = pull.get(near) ?? { sum: [ 0, 0, 0 ], closest: way, dist }
      from.sum   = [ from.sum[0] + way[0], from.sum[1] + way[1], from.sum[2] + way[2] ]
      if (dist < from.dist) {
        from.closest = way
        from.dist    = dist
      }
      pull.set(near, from)
    }
    for (const [ i, { sum, closest }] of pull) {
      const [ x, y, z ] = norm3(sum)
      const full        = nodes.length >= o.maxNodes
      const free        = (p: V3) => !nodes.some(n => gap(n.pos, p) < o.step * 0.3)
      // Attractors pulling evenly either way would grow the same twig for ever:
      // where the way is taken, the node goes for its closest one alone.
      const pos = [ norm3([ x, y + o.lift, z ]), closest ].map(d => stepFrom(nodes[i].pos, d, o.step)).find(free)
      if (pos && !full)
        nodes.push({ pos, parent: i, radius: 0 })
    }
    if (nodes.length === fresh)
      break
  }

  thicken(nodes, o.foot, o.tip)
  return nodes
}

/** Radii from the tips down, by the pipe model. */
function thicken (nodes: BranchNode[], foot: number, tip: number): void {
  const tips = nodes.map(() => 0)
  for (let i = nodes.length - 1; i >= 0; i--) {
    tips[i] = Math.max(tips[i], 1)
    if (i > 0)
      tips[nodes[i].parent] += tips[i]
  }

  const power = tips[0] > 1 ? Math.log(foot / tip) / Math.log(tips[0]) : 0
  nodes.forEach((n, i) => {
    n.radius = tip * tips[i] ** power
  })
}

/** The skeleton as limbs: each a run of node indices along its thickest child, starting at the fork it leaves. */
export function branchLimbs (nodes: readonly BranchNode[]): number[][] {
  const heir = nodes.map(() => -1)
  for (let i = 1; i < nodes.length; i++) {
    const p = nodes[i].parent
    if (heir[p] < 0 || nodes[i].radius > nodes[heir[p]].radius)
      heir[p] = i
  }

  const limbs: number[][] = []
  for (let i = 0; i < nodes.length; i++) {
    const p = nodes[i].parent
    if (p >= 0 && heir[p] === i)
      continue

    const run = p >= 0 ? [ p, i ] : [ i ]
    while (heir[run[run.length - 1]] >= 0)
      run.push(heir[run[run.length - 1]])
    if (run.length > 1)
      limbs.push(run)
  }
  return limbs
}
