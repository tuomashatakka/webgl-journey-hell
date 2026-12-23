import { describe, expect, test } from 'bun:test'
import { buildCliff, cliffPoints } from './geometry/cliff'
import { portalFor } from './geometry/profiles'
import { sightLines } from './scene/visible'
import { BAYS, Theme, getCircuits } from './stations'


const { main } = getCircuits()
const end      = main.frameAtDistance(main.length)
const frame    = { ...end, pos: { ...end.pos }, right: { ...end.right }, up: { ...end.up }, forward: { ...end.forward }}
const world    = ([ x, y, z ]) => [ 'x', 'y', 'z' ].map(a =>
  frame.pos[a] - frame.right[a] * x + frame.up[a] * y + frame.forward[a] * z)

describe('the turnback\'s cliff', () => {
  test('no rock stands in the train\'s way', () => {
    const points = cliffPoints().map(world)
    for (let d = 0.5; d < 90; d += 1) {
      const f = main.frameAtDistance(main.length - d)
      for (const [ x, y, z ] of points) {
        const dx = x - f.pos.x
        const dy = y - f.pos.y
        const dz = z - f.pos.z
        if (Math.abs(dx * f.forward.x + dy * f.forward.y + dz * f.forward.z) > 1)
          continue

        const r = Math.abs(dx * f.right.x + dy * f.right.y + dz * f.right.z)
        const u = dx * f.up.x + dy * f.up.y + dz * f.up.z
        expect(r < 3 && u > -0.5 && u < 5.5).toBe(false)
      }
    }
  })

  test('the mouth is the station\'s own outline, corner for corner, and flat', () => {
    const points = cliffPoints()
    for (const [ x, y ] of portalFor(Theme.STATION)) {
      const near = Math.min(...points.map(p => Math.hypot(p[0] - x, p[1] - y, p[2])))
      expect(near).toBeLessThan(0.01)
    }
  })

  test('every vertex is finite, with a normal toward the train and an openness in its length', () => {
    const v = buildCliff(main.length).vertices()
    for (let i = 0; i < v.length; i += 12) {
      const open = Math.hypot(v[i + 3], v[i + 4], v[i + 5])
      expect(open).toBeGreaterThan(0.2)
      expect(open).toBeLessThan(1.001)
      expect(v[i + 5]).toBeLessThanOrEqual(0)
    }
  })
})

describe('sight lines', () => {
  const sight = sightLines(BAYS)

  test('a bay sees itself and both its neighbours, and sight goes both ways', () => {
    BAYS.forEach(({ id }) => {
      for (const k of [ 0, 1, BAYS.length - 1 ])
        expect(sight[id].has((id + k) % BAYS.length)).toBe(true)
      for (const other of sight[id])
        expect(sight[other].has(id)).toBe(true)
    })
  })

  test('the turnback does not see the concourse and the cut behind its cliff', () => {
    expect(sight[8].has(2)).toBe(false)
    expect(sight[8].has(3)).toBe(false)
  })
})
