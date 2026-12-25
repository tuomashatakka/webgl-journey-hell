// Loose parts in the sweep's layout: posts, brackets, anything that stands on a
// swept surface and has to roll with it, but is not itself a sweep.
//
// A vertex is an offset in the curve's level frame at `s` (geometry/sweep), so
// the vertex shader that banks the road banks these too. Their normal cannot be
// written (a sweep's normal has no component along the curve), so what draws
// them shades them from their own facets.

import { SWEEP_FLOATS, finishSweep, levelFrame } from './sweep'
import type { SweepArrays } from './sweep'
import { newFrame } from './curve'
import type { ClosedCurve, Frame } from './curve'


/** The six faces of a box whose corner i has bit 0 along, bit 1 out, bit 2 up. Drawn two-sided. */
const BOX_FACES = [
  [ 0, 1, 3, 2 ], [ 4, 6, 7, 5 ], [ 0, 4, 5, 1 ], [ 2, 3, 7, 6 ], [ 0, 2, 6, 4 ], [ 1, 5, 7, 3 ],
]

/** A point in the level frame: metres ahead along the curve, right, up. */
export type FramePoint = [ number, number, number ]

export class SweepWriter {
  private readonly f: Frame = newFrame()

  readonly verts: number[] = []
  readonly idx:   number[] = []

  /** `section` goes into the layout's last slot, for the fragment shader. */
  constructor (private readonly curve: ClosedCurve, public section = 0) {}

  /** Everything written next is offset from the level frame at `s`. */
  at (s: number): this {
    levelFrame(this.curve, s, this.f)
    return this
  }

  get count (): number {
    return this.verts.length / SWEEP_FLOATS
  }

  /** One vertex; `s` is the arc length it is banked by, `edge` the layout's edge parameter. */
  vertex (s: number, [ a, r, u ]: FramePoint, edge: number): void {
    const f = this.f
    this.verts.push(
      f.pos.x + f.forward.x * a, f.pos.y + f.forward.y * a, f.pos.z + f.forward.z * a, s,
      f.right.x, f.right.y, f.right.z, r,
      f.up.x, f.up.y, f.up.z, u,
      0, 1, edge, this.section,
    )
  }

  /** A box from its corners: corner(along, out, up), each 0 or 1. */
  box (s: number, edge: number, corner: (along: number, out: number, up: number) => FramePoint): void {
    const base = this.count
    for (let i = 0; i < 8; i++)
      this.vertex(s, corner(i & 1, i >> 1 & 1, i >> 2 & 1), edge)
    for (const [ q0, q1, q2, q3 ] of BOX_FACES)
      this.idx.push(base + q0, base + q1, base + q2, base + q0, base + q2, base + q3)
  }

  /** The sweep with everything written here after it, trimmed for upload. */
  onto (sweep: SweepArrays): SweepArrays {
    const floats   = sweep.vertexCount * SWEEP_FLOATS
    const vertices = new Float32Array(floats + this.verts.length)
    vertices.set(sweep.vertices.subarray(0, floats))
    vertices.set(this.verts, floats)

    const indices = new Uint32Array(sweep.indexCount + this.idx.length)
    indices.set(sweep.indices.subarray(0, sweep.indexCount))
    for (let i = 0; i < this.idx.length; i++)
      indices[sweep.indexCount + i] = this.idx[i] + sweep.vertexCount

    return finishSweep({ vertices, indices, vertexCount: sweep.vertexCount + this.count, indexCount: indices.length })
  }
}
