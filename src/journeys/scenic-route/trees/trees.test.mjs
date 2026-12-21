import { describe, expect, test } from 'bun:test'
import { TREE_FLOATS, pickTrees, treeShare } from './detail'
import { LEAF_CUT, buildLeafAtlas } from './leafAtlas'
import { KIND, buildSpecies } from './species'


const species = buildSpecies()
const oak     = species[KIND.OAK]

/** One tree every ten metres down +z, from 5 m to 595 m, and one behind. */
const row  = Array.from({ length: 60 }, (_, i) => [ 0, 0, 5 + i * 10, 0, 1, 0.5, 0, 0 ])
const rows = new Float32Array([ ...row, [ 0, 0, -60, 0, 1, 0.5, 0, 0 ]].flat())
const view = { eye: [ 0, 1, 0 ], detail: 1, fwd: [ 0, 0, 1 ], box: null }

describe('the trees', () => {
  test('a view draws every tree before it once and none behind it', () => {
    const out    = new Float32Array(rows.length)
    const ranges = pickTrees(rows, oak, view, out, 0)
    const drawn  = ranges.flatMap(r => Array.from({ length: r.count }, (_, i) => out[(r.first + i) * TREE_FLOATS + 2]))
    expect(drawn.toSorted((a, b) => a - b)).toEqual(row.map(t => t[2]))
  })

  test('a range draws at least the share its nearest tree asks for in the shader', () => {
    const out = new Float32Array(rows.length)
    for (const { first, count, share } of pickTrees(rows, oak, view, out, 0))
      for (let i = first; i < first + count; i++) {
        const [ x, y, z ] = out.subarray(i * TREE_FLOATS)
        expect(share).toBeGreaterThanOrEqual(treeShare(Math.hypot(x, y - 1, z), 1))
      }
  })

  test('the first share of a mesh is the parts of that rank and under', () => {
    for (const { wood, leaf } of species)
      for (const mesh of [ wood, leaf ].filter(Boolean)) {
        const rank = i => mesh.vertices[mesh.indices[i] * 12 + 11]
        for (const share of [ 0.09, 0.3, 0.7 ])
          for (let i = Math.ceil(share * mesh.indices.length / 6) * 6; i < mesh.indices.length; i += 3)
            expect(rank(i)).toBeGreaterThanOrEqual(share - 1e-3)
      }
  })

  test('a spray covers as much of its tile in every mip', () => {
    const cover = ({ data }) => data.filter((a, i) => i % 4 === 3 && a >= LEAF_CUT * 255).length / (data.length / 4)
    const mips  = buildLeafAtlas()
    const top   = cover(mips[0])
    expect(top).toBeGreaterThan(0.2)
    for (const mip of mips.slice(0, 5))
      expect(Math.abs(cover(mip) - top)).toBeLessThan(0.05)
  })
})
