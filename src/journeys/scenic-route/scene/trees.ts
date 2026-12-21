// The trees' draws. One frame picks them once for its three passes (the sun, the
// mirror, the picture), uploads what each kind needs, a few kilobytes, and draws
// ranges of that; a tree no pass can see costs a distance.

import { createMeshFromArrays } from '𐕣/gl/mesh'
import type { Mesh } from '𐕣/gl/mesh'
import type { GlProgram } from '𐕣/gl/program'
import type { Mat4 } from '𐕣/math/mat4'
import { STANDARD_LAYOUT, VERTEX_FLOATS } from '𐕣/geometry/meshBuilder'
import { buildLeafAtlas } from '../trees/leafAtlas'
import { TREE_FLOATS, pickTrees } from '../trees/detail'
import type { TreeRange, TreeView } from '../trees/detail'
import { buildSpecies } from '../trees/species'
import type { Species, TreeMesh } from '../trees/species'


/** Texture unit of the leaf atlas: 0 to 2 are the bank, the sky and the shadow, 5 to 7 Δ's. */
const LEAF_UNIT = 3

interface Stand {
  species: Species;
  trees:   Float32Array;
  wood:    Mesh | null;
  leaf:    Mesh;

  /** What the frame's passes draw, one after another. */
  picked: Float32Array;
  passes: TreeRange[][];
}

/** One pass's camera: the matrix, and the time and lap the trees move by. */
export interface TreePass {
  viewProj: Mat4;
  time:     number;
  lapF:     number;
}

function atlasTexture (gl: WebGL2RenderingContext): WebGLTexture {
  const tex  = gl.createTexture()
  const mips = buildLeafAtlas()
  gl.activeTexture(gl.TEXTURE0 + LEAF_UNIT)
  gl.bindTexture(gl.TEXTURE_2D, tex)
  mips.forEach(({ size, data }, level) =>
    gl.texImage2D(gl.TEXTURE_2D, level, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data))
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, mips.length - 1)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return tex
}

/** `trees`: the instances of each kind, by `KIND`. */
export function createTrees (gl: WebGL2RenderingContext, trees: Float32Array[]) {
  const upload          = (m: TreeMesh) => createMeshFromArrays(gl, m.vertices, m.indices, STANDARD_LAYOUT, VERTEX_FLOATS, 2)
  const atlas           = atlasTexture(gl)
  const stands: Stand[] = buildSpecies().map((species, kind) => ({
    species,
    trees:  trees[kind],
    wood:   species.wood && upload(species.wood),
    leaf:   upload(species.leaf),
    picked: new Float32Array(0),
    passes: [],
  }))
  let views: (TreeView | null)[] = []

  const draw = (part: 'wood' | 'leaf', prog: GlProgram, pass: number, { viewProj, time, lapF }: TreePass) => {
    const view = views[pass]
    if (!view)
      return

    const { eye, detail } = view
    prog.uniformMatrix4fv('uViewProj', viewProj)
    prog.uniform1f('uTime', time)
    prog.uniform1f('uLapF', lapF)
    prog.uniform3f('uEye', eye[0], eye[1], eye[2])
    prog.uniform1f('uDetail', detail)
    prog.uniform1i('uLeaf', part === 'leaf' ? 1 : 0)
    if (part === 'leaf') {
      gl.activeTexture(gl.TEXTURE0 + LEAF_UNIT)
      gl.bindTexture(gl.TEXTURE_2D, atlas)
      prog.uniform1i('uLeaves', LEAF_UNIT)
    }
    for (const { species, passes, [part]: mesh } of stands) {
      if (!mesh || !passes[pass].length)
        continue
      prog.uniform3f('uCrown', ...species.crown)
      prog.uniform1f('uReach', species.reach)
      if (part === 'leaf') {
        prog.uniform3f('uDark', ...species.dark)
        prog.uniform3f('uLit', ...species.lit)
      }
      for (const { first, count, share } of passes[pass])
        mesh.drawInstanceRange(gl, first, count, Math.min(mesh.indexCount, Math.ceil(share * mesh.indexCount / 6) * 6))
    }
  }

  return {

    /** Choose the frame's trees for each of its passes (null: not drawn this frame), in the order `drawWood` and `drawLeaves` number them. */
    pick (wanted: (TreeView | null)[]) {
      views = wanted
      for (const s of stands) {
        const room = s.trees.length * wanted.length
        if (s.picked.length < room)
          s.picked = new Float32Array(room)

        let n    = 0
        s.passes = wanted.map(view => {
          if (!view)
            return []

          const ranges = pickTrees(s.trees, s.species, view, s.picked, n)
          n            = ranges.reduce((end, r) => Math.max(end, r.first + r.count), n)
          return ranges
        })
        if (!n)
          continue

        const data = s.picked.subarray(0, n * TREE_FLOATS)
        s.leaf.setInstances(gl, data)
        s.wood?.setInstances(gl, data)
      }
    },

    drawWood: (prog: GlProgram, pass: number, p: TreePass) => draw('wood', prog, pass, p),

    drawLeaves: (prog: GlProgram, pass: number, p: TreePass) => draw('leaf', prog, pass, p),

    dispose () {
      gl.deleteTexture(atlas)
      for (const s of stands) {
        s.wood?.dispose(gl)
        s.leaf.dispose(gl)
      }
    },
  }
}
