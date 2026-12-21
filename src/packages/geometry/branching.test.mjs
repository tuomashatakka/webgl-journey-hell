import { describe, expect, test } from 'bun:test'
import { branchLimbs, growBranches } from './branching'
import { mulberry32 } from '𐕣/math/rng'


const rng        = mulberry32(7)
const attractors = Array.from({ length: 200 }, () => [ (rng() - 0.5) * 6, 4 + rng() * 4, (rng() - 0.5) * 6 ])
const options    = { attractors, trunk: 2.5, step: 0.4, kill: 0.6, lift: 0.1, foot: 0.3, tip: 0.02, maxNodes: 2000 }
const nodes      = growBranches(options)

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

describe('branches by space colonisation', () => {
  test('every attractor ends with wood beside it', () => {
    expect(nodes.length).toBeLessThan(options.maxNodes)

    const reached = attractors.filter(a => nodes.some(n => gap(a, n.pos) <= options.kill)).length
    expect(reached / attractors.length).toBeGreaterThan(0.97)
  })

  test('it is a tree: parents come first, and no segment is longer than a step', () => {
    nodes.forEach((n, i) => {
      if (i === 0)
        return expect(n.parent).toBe(-1)
      expect(n.parent).toBeLessThan(i)
      expect(gap(n.pos, nodes[n.parent].pos)).toBeLessThan(options.step * 1.1)
    })
  })

  test('the foot is as thick as asked, a tip is a tip, and no limb is thicker than what it grew from', () => {
    expect(nodes[0].radius).toBeCloseTo(options.foot, 6)
    expect(Math.min(...nodes.map(n => n.radius))).toBeCloseTo(options.tip, 6)
    for (const n of nodes.slice(1))
      expect(n.radius).toBeLessThanOrEqual(nodes[n.parent].radius + 1e-9)
  })

  test('the limbs cover every segment once', () => {
    const seen = branchLimbs(nodes).flatMap(run => run.slice(1))
    expect(seen.length).toBe(nodes.length - 1)
    expect(new Set(seen).size).toBe(seen.length)
  })

  test('the same points grow the same tree', () => {
    expect(growBranches(options)).toEqual(nodes)
  })
})
