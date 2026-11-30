import { describe, expect, test } from 'bun:test'
import { aimCamera, createCamera } from '𑁦/math/camera'
import { invert, lookAt, multiply, perspective } from '𑁦/math/mat4'


// The four calls each journey made inline before the camera existed, in their order.
function inline (eye, target, up, fovY, aspect, near, far) {
  const proj        = new Float32Array(16)
  const view        = new Float32Array(16)
  const viewProj    = new Float32Array(16)
  const invViewProj = new Float32Array(16)
  perspective(proj, fovY, aspect, near, far)
  lookAt(view, eye, target, up)
  multiply(viewProj, proj, view)
  invert(invViewProj, viewProj)
  return { proj, view, viewProj, invViewProj }
}

// A deterministic spread of poses: eyes and targets around the origin, some fields of view and far planes.
function poses () {
  const out = []
  let seed = 7
  const r = () => {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 400; i++) {
    const eye    = [ r() * 40 - 20, r() * 10, r() * 40 - 20 ]
    const target = [ eye[0] + r() * 2 - 1, eye[1] + r() * 2 - 1, eye[2] + r() * 2 - 1 ]
    const up     = i % 5 === 0 ? [ 0, 0, 1 ] : [ 0, 1, 0 ]
    const fovY   = 0.4 + r() * 1.6
    const aspect = 0.5 + r() * 2
    const far    = i % 3 === 0 ? Infinity : 100 + r() * 4000
    out.push({ eye, target, up, fovY, aspect, near: 0.05 + r() * 0.5, far })
  }
  return out
}

describe('createCamera', () => {
  test('aimCamera writes the same bits as the inline four calls, over many poses', () => {
    for (const p of poses()) {
      const old = inline(p.eye, p.target, p.up, p.fovY, p.aspect, p.near, p.far)
      const cam = createCamera()
      aimCamera(cam, p.eye, p.target, p.up, p.fovY, p.aspect, p.near, p.far)
      for (const key of [ 'proj', 'view', 'viewProj', 'invViewProj' ])
        expect(Buffer.from(cam[key].buffer)).toEqual(Buffer.from(old[key].buffer))
    }
  })

  test('aiming twice in place leaves the last aim, with no residue of the first', () => {
    const cam = createCamera()
    aimCamera(cam, [ 0, 0, 0 ], [ 0, 0, 1 ], [ 0, 1, 0 ], 1, 1, 0.1, 100)
    aimCamera(cam, [ 5, 2, 1 ], [ 5, 2, 9 ], [ 0, 1, 0 ], 0.8, 1.5, 0.2, 500)

    const old = inline([ 5, 2, 1 ], [ 5, 2, 9 ], [ 0, 1, 0 ], 0.8, 1.5, 0.2, 500)
    expect(Buffer.from(cam.viewProj.buffer)).toEqual(Buffer.from(old.viewProj.buffer))
  })
})
