// A camera's matrices, aimed in one place: perspective, then the look-at view,
// their product and its inverse. Every journey that renders from a pose builds
// the same four matrices from the same calls, and the order matters: the
// inverse is of the product, so it is taken after it.

import { invert, lookAt, multiply, perspective } from '𐕣/math/mat4'
import type { Mat4, Vec3 } from '𐕣/math/mat4'

// The reflected eye, target and up: scratch, so a frame allocates nothing.
const mirrored: [ Vec3, Vec3, Vec3 ] = [[ 0, 0, 0 ], [ 0, 0, 0 ], [ 0, 0, 0 ]]

/** The matrices a render pass reads from a camera, each a Float32Array(16) it owns. */
export interface Camera {
  proj:        Mat4;
  view:        Mat4;
  viewProj:    Mat4;
  invViewProj: Mat4;
}

/** A camera with its matrices allocated, not yet aimed. */
export function createCamera (): Camera {
  return {
    proj:        new Float32Array(16),
    view:        new Float32Array(16),
    viewProj:    new Float32Array(16),
    invViewProj: new Float32Array(16),
  }
}

/**
 * Aims `camera` at `target` from `eye`: `fovY` in radians, the given clip planes
 * (`far` may be Infinity). The inverse is taken even where a caller needs only
 * the product; when the product is singular it is left as it was.
 */
export function aimCamera<C extends Camera> (
  camera: C,
  eye:    Vec3,
  target: Vec3,
  up:     Vec3,
  fovY:   number,
  aspect: number,
  near:   number,
  far:    number,
): C {
  perspective(camera.proj, fovY, aspect, near, far)
  lookAt(camera.view, eye, target, up)
  multiply(camera.viewProj, camera.proj, camera.view)
  invert(camera.invViewProj, camera.viewProj)
  return camera
}

/**
 * The camera that sees what a level mirror at height `planeY` shows `eye`: the
 * eye, its target and its up reflected through the plane, aimed as `aimCamera`
 * aims, with the near plane made the mirror itself (Lengyel's oblique clip) so
 * nothing below the water is drawn into the reflection. A point on the mirror
 * lands where the real camera sees it, flipped left for right: look the
 * reflection up by projecting the mirror's own fragment with `viewProj`.
 */
export function aimMirrorCamera<C extends Camera> (
  camera: C,
  eye:    Vec3,
  target: Vec3,
  up:     Vec3,
  planeY: number,
  fovY:   number,
  aspect: number,
  near:   number,
  far:    number,
): C {
  const [ e, t, u ] = mirrored
  e[0]              = eye[0]
  e[1]              = 2 * planeY - eye[1]
  e[2]              = eye[2]
  t[0]              = target[0]
  t[1]              = 2 * planeY - target[1]
  t[2]              = target[2]
  u[0]              = up[0]
  u[1]              = -up[1]
  u[2]              = up[2]
  perspective(camera.proj, fovY, aspect, near, far)
  lookAt(camera.view, e, t, u)

  // The plane y = planeY in view space, kept side up: its normal is the view's
  // second column, its offset from a point on it.
  const v  = camera.view
  const cx = v[4],
    cy     = v[5],
    cz     = v[6]
  const cw = -(cx * (v[4] * planeY + v[12]) + cy * (v[5] * planeY + v[13]) + cz * (v[6] * planeY + v[14]))

  // The corner of the frustum opposite the plane, and the third row of the
  // projection replaced by the plane scaled through it.
  const p  = camera.proj
  const qx = (Math.sign(cx) + p[8]) / p[0]
  const qy = (Math.sign(cy) + p[9]) / p[5]
  const qw = (1 + p[10]) / p[14]
  const k  = 2 / (cx * qx + cy * qy - cz + cw * qw)
  p[2]     = cx * k
  p[6]     = cy * k
  p[10]    = cz * k + 1
  p[14]    = cw * k

  multiply(camera.viewProj, camera.proj, camera.view)
  invert(camera.invViewProj, camera.viewProj)
  return camera
}
