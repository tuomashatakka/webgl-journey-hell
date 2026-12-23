// Where the rasterized journeys stand the attendant (docs/the-attendant.md):
// the part of each trick that is arithmetic and not a picture.

import { describe, expect, test } from 'bun:test'
import { standingAt } from './loop-line/attendant'
import { getCircuits } from './loop-line/stations'
import { standingBehind } from './scenic-route/attendant'
import { getRoute } from './scenic-route/course'
import { standingOnTheWall } from './stillwater-service/attendant'


const AIR = [ 0.05, 0.04, 0.03, 0.01 ]

describe('the attendant', () => {
  test('on platform six, only goes while a column is across him', () => {
    const { main, mainBays } = getCircuits()
    const { s0, s1 }         = mainBays[0]
    const at                 = s => standingAt(main, mainBays, s, AIR)
    let goes = 0
    for (let s = s0; s < s1; s += 0.05) {
      const was = at(s)
      const now = at(s + 0.05)
      if (!was || now && now.at[0] === was.at[0] && now.at[2] === was.at[2])
        continue
      goes++

      // The nearest column to the sight line, measured in plan: half a column is 0.45 m.
      const eye = main.pointAtDistance(s)
      const dx  = was.at[0] - eye.x
      const dz  = was.at[2] - eye.z
      const len = Math.hypot(dx, dz)
      let least = Infinity
      for (let c = s0 + 4.5; c < s1 - 3; c += 9) {
        const { pos, right } = main.frameAtDistance(c)
        const cx             = pos.x + right.x * 4.7 - eye.x
        const cz             = pos.z + right.z * 4.7 - eye.z
        const along          = (cx * dx + cz * dz) / len
        if (along > 0 && along < len)
          least = Math.min(least, Math.abs(cx * dz - cz * dx) / len)
      }
      expect(least).toBeLessThan(0.35)
    }
    expect(goes).toBe(4)
    expect(at(s1 + 1)).toBe(null)
  })

  test('in the mirror, on the boot, then nobody, then in the back seat', () => {
    const { s0, s1 } = getRoute().spans[0]
    const view       = { camPos: [ 0, 0, 0 ], carFwd: [ 0, 0, 1 ], carRight: [ 1, 0, 0 ], fogCol: AIR }
    const behind     = u => standingBehind({ ...view, s: s0 + (s1 - s0) * u })?.at[2]
    expect(behind(0.05)).toBeLessThan(-2)
    expect(behind(0.3)).toBeUndefined()
    expect(behind(0.55)).toBeGreaterThan(-1.5)
    expect(behind(0.9)).toBeUndefined()
  })

  test('on the breakwater, keeps his distance', () => {
    for (const z of [ 30, 0, -30 ])
      expect(standingOnTheWall('breakwater', 10, [ 70, 4, z ]).at[2]).toBe(z - 27)
    expect(standingOnTheWall('lounge', 10, [ 70, 4, 0 ])).toBe(null)
  })
})
