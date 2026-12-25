import { describe, expect, test } from 'bun:test'
import { newFrame } from '𐕣/geometry/curve'
import { levelFrame } from '𐕣/geometry/sweep'
import { bankAt, getRoute } from './course'
import { cutAt } from './cutting'
import { buildSpineIndex, terrainHeight } from './geometry'
import { DECK_HALF, buildViaduct, deckSpan } from './viaduct'


const route = getRoute()
const deck  = deckSpan(route)
const land  = buildSpineIndex(route, [ 0, 1, 3, 6 ], 32, undefined, deck)
land.cut    = s => cutAt(route, s)

describe('the viaduct', () => {
  test('no land stands in the road it carries', () => {
    const f   = newFrame()
    let worst = -Infinity
    // To where the ramp is within the girder's depth of the plaza.
    for (let s = deck.s0 + 4; s < deck.s1 - 150; s += 1) {
      const roll = bankAt(route, s, 0)
      levelFrame(route.curve, s, f)
      for (const r of [ -DECK_HALF, -2, 0, 2, DECK_HALF ]) {
        const c = Math.cos(roll) * r
        const u = -Math.sin(roll) * r
        const x = f.pos.x + f.right.x * c + f.up.x * u
        const y = f.pos.y + f.right.y * c + f.up.y * u
        const z = f.pos.z + f.right.z * c + f.up.z * u
        worst = Math.max(worst, terrainHeight(land, x, z) - y)
      }
    }
    expect(worst).toBeLessThan(-0.1)
  })

  test('its mesh is finite, and its indices are in it', () => {
    const mesh = buildViaduct(route, () => DECK_HALF)
    expect(mesh.vertices.every(Number.isFinite)).toBe(true)
    expect(mesh.indices.reduce((a, b) => Math.max(a, b), 0)).toBe(mesh.vertexCount - 1)
  })
})
