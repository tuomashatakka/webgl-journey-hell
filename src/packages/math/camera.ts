// A camera's matrices, aimed in one place: perspective, then the look-at view,
// their product and its inverse. Every journey that renders from a pose builds
// the same four matrices from the same calls, and the order matters: the
// inverse is of the product, so it is taken after it.

import { invert, lookAt, multiply, perspective } from '𐕣/math/mat4'
import type { Mat4, Vec3 } from '𐕣/math/mat4'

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
