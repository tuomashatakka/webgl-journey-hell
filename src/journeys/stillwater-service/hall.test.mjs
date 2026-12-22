import { describe, expect, test } from 'bun:test'
import { getRoute } from './route'
import { buildClearance } from './flume'
import { RIGS } from './rigs'
import { createStage } from './stage'


/** Every position a stage's group holds, by three floats of its twelve. */
function points (mesh) {
  const v   = mesh.vertices()
  const all = []
  for (let i = 0; i < v.length; i += 12)
    all.push([ v[i], v[i + 1], v[i + 2] ])
  return all
}

describe('the sea keeps out', () => {
  const map = buildClearance()
  const at  = (x, z) => {
    const i = (Math.floor((z - map.z0) / map.cell) * map.width + Math.floor((x - map.x0) / map.cell)) * 2
    return [ map.data[i], map.data[i + 1] ]
  }

  test('of every dry room, wall to wall, over any swell', () => {
    for (const { min, max, dry } of RIGS.filter(rig => rig.dry !== undefined))
      for (let x = min[0] + 0.3; x < max[0]; x += 0.7)
        for (let z = min[2] + 0.3; z < max[2]; z += 0.7) {
          const [ lo, hi ] = at(x, z)
          expect(lo).toBeLessThanOrEqual(dry)
          expect(hi).toBeGreaterThan(5)
        }
  })

  test('of the flume, wherever it runs', () => {
    const route = getRoute()
    for (let s = 0; s < route.length; s += 2) {
      const p          = route.curve.pointAtDistance(s)
      const [ lo, hi ] = at(p.x, p.z)
      expect(lo).toBeLessThanOrEqual(p.y)
      expect(hi).toBeGreaterThan(p.y + 1.5)
    }
  })
})

describe('what is built bends with the flume', () => {
  test('a long box is cut on every face alike, and stays the box it was', () => {
    const stage = createStage()
    stage.span('deck', [ 0, 0, 0 ], [ 9, 0.2, 5 ])

    const all = points(stage.geometry('deck'))
    const xs  = [ ...new Set(all.map(p => p[0].toFixed(3))) ].map(Number).sort((a, b) => a - b)
    expect(Math.max(...xs.slice(1).map((x, i) => x - xs[i]))).toBeLessThan(2)
    for (const k of [ 0, 1, 2 ]) {
      expect(Math.min(...all.map(p => p[k]))).toBeCloseTo(0, 5)
      expect(Math.max(...all.map(p => p[k]))).toBeCloseTo([ 9, 0.2, 5 ][k], 5)
    }
  })

  test('a small box is the 44 triangles it always was', () => {
    const stage = createStage()
    stage.box('deck', [ 0, 0, 0 ], [ 1, 1, 1 ], 0.4)
    expect(stage.geometry('deck').indices().length / 3).toBe(44)
    expect(stage.geometry('deck').vertexCount).toBe(24)
  })
})
