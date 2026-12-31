import { describe, expect, test } from 'bun:test'
import { dressBay } from './dressing'
import { ANNEX } from './geometry/profiles'
import { UNITS, buildUnit } from './geometry/units'
import { REJOIN_BAY, getCircuits } from './stations'


const circuits = getCircuits()
const span     = circuits.mainBays[REJOIN_BAY]
const dressing = dressBay(circuits, span, false, 1)

/** Half the car's width and its height over the rail, with a hand's room. */
const CAR = { half: 1.6, height: 3.6 }

/** The world corners of everything that stands in the annex but the track itself. */
function* corners () {
  for (const [ name, data ] of dressing.instances) {
    if ((/^(rail|conductor|sleeper)/).test(name))
      continue

    const v = buildUnit(UNITS[name], 1).vertices()
    for (let i = 0; i < data.length; i += 16) {
      const [ x, y, z, sx, fx, fy, fz, sy, ux, uy, uz, sz, s ] = data.slice(i, i + 13)
      const [ lx, ly, lz ]                                     = [ uy * fz - uz * fy, uz * fx - ux * fz, ux * fy - uy * fx ]
      for (let k = 0; k < v.length; k += 12) {
        const [ a, b, c ] = [ v[k] * sx, v[k + 1] * sy, v[k + 2] * sz ]
        yield { name, s, x: x + lx * a + ux * b + fx * c, y: y + ly * a + uy * b + fy * c, z: z + lz * a + uz * b + fz * c }
      }
    }
  }
}

describe('the annex', () => {
  test('nothing stands in either train\'s way', () => {
    const hits   = new Set()
    const offset = circuits.rejoinAltS - circuits.rejoinMainS
    const tracks = [[ circuits.main, 0 ], [ circuits.alt, offset ]].map(([ curve, ds ]) => {
      const frames = []
      for (let s = span.s0 - 20; s < span.s1 + 10; s += 1) {
        const f = curve.frameAtDistance(s + ds)
        frames.push({ pos: { ...f.pos }, right: { ...f.right }, forward: { ...f.forward }, up: { ...f.up }})
      }
      return frames
    })
    for (const p of corners())
      for (const frames of tracks) {
        const mid = Math.round(p.s - span.s0 + 20)
        for (const f of frames.slice(Math.max(0, mid - 16), mid + 17)) {
          const [ dx, dy, dz ] = [ p.x - f.pos.x, p.y - f.pos.y, p.z - f.pos.z ]
          if (Math.abs(dx * f.forward.x + dy * f.forward.y + dz * f.forward.z) > 0.6)
            continue

          const r = Math.abs(dx * f.right.x + dy * f.right.y + dz * f.right.z)
          const u = dx * f.up.x + dy * f.up.y + dz * f.up.z
          if (r < CAR.half && u > 0.2 && u < CAR.height)
            hits.add(p.name)
        }
      }
    expect([ ...hits ]).toEqual([])
  })

  test('the platform\'s edge clears the car, and its columns the edge', () => {
    expect(-ANNEX.edge).toBeGreaterThan(CAR.half)
    expect(ANNEX.rows[0] + 0.36).toBeLessThan(ANNEX.edge - 0.6)
  })
})
