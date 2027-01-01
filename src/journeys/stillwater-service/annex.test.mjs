import { describe, expect, test } from 'bun:test'
import { buildAnnex, clusterSpots } from './annex'
import { CARPET, FLOOD } from './office'
import { ANNEX, RIGS } from './rigs'
import { getRoute } from './route'
import { createStage } from './stage'


const { min, max } = RIGS[ANNEX]

/** The flume's line wherever it is in the room or at its wall, every 10 cm. */
function ride () {
  const route = getRoute()
  const all   = []
  for (let s = 0; s < route.length; s += 0.1) {
    const { x, y, z } = route.curve.pointAtDistance(s)
    if (x > min[0] - 0.5 && x < max[0] + 0.5 && z > min[2] && z < max[2] && y > min[1] - 0.5 && y < max[1])
      all.push([ x, y, z ])
  }
  return all
}

describe('the annex', () => {
  const line  = ride()
  const stage = createStage()
  buildAnnex(stage)

  // The furniture is clutter: batched apart, under the room's own middle.
  const built     = mat => stage.geometry(mat)
  const furniture = mat => {
    let mesh
    stage.clutter({ x: (min[0] + max[0]) / 2, z: (min[2] + max[2]) / 2, range: 50 }, () => {
      mesh = stage.geometry(mat)
    })
    return mesh
  }

  test('leaves the rider room: nothing built comes into the trough or stands in the way out', () => {
    expect(line.length).toBeGreaterThan(300)

    const parts = [[ 'galvanised', built ], [ 'gypsum', built ], [ 'spandrel', built ],
      ...[ 'putty', 'stainless', 'partition', 'laminate', 'upholstery', 'rubber' ].map(mat => [ mat, furniture ]) ]
    for (const [ mat, mesh ] of parts) {
      const v = mesh(mat).vertices()
      expect(v.length).toBeGreaterThan(0)
      for (let i = 0; i < v.length; i += 12)
        for (const [ x, y, z ] of line)
          if (Math.hypot(v[i] - x, v[i + 2] - z) < 0.68 && v[i + 1] > y && v[i + 1] < y + 1.4)
            throw new Error(`${mat} at ${v[i]}, ${v[i + 1]}, ${v[i + 2]} is in the flume`)
    }
  })

  test('keeps its desks inside the walls and its lap 2 water under the trough', () => {
    const spots = clusterSpots()
    expect(spots.length).toBeGreaterThan(20)
    for (const { x, z } of spots) {
      expect(x).toBeGreaterThan(min[0])
      expect(x + 3).toBeLessThan(max[0])
      expect(z).toBeGreaterThan(min[2])
      expect(z + 2.8).toBeLessThan(max[2])
    }
    expect(CARPET + FLOOD[1]).toBeLessThan(Math.min(...line.map(p => p[1])) - 0.01)
  })
})
