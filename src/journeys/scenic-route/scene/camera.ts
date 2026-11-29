import { vector } from '𑁦/gl/uniforms'
import type { CustomUniforms } from '𑁦/gl/uniforms'
import { invert, lookAt, multiply, perspective } from '𑁦/math/mat4'
import type { Mat4 } from '𑁦/math/mat4'


const FOV_BASE = 62 * Math.PI / 180

/** The rider's view of one frame: where the eye is, which way it looks, the matrices that follow. */
export interface View {
  eye:    [number, number, number];
  target: [number, number, number];
  up:     [number, number, number];

  /** The unit direction the eye looks along, with the pointer's turn in it. */
  forward:     [number, number, number];
  proj:        Mat4;
  view:        Mat4;
  viewProj:    Mat4;
  invViewProj: Mat4;
}

export function createView (): View {
  return {
    eye:         [ 0, 0, 0 ],
    target:      [ 0, 0, 1 ],
    up:          [ 0, 1, 0 ],
    forward:     [ 0, 0, 1 ],
    proj:        new Float32Array(16),
    view:        new Float32Array(16),
    viewProj:    new Float32Array(16),
    invViewProj: new Float32Array(16),
  }
}

/**
 * The simulation hands over a pose (position, forward, up), never a matrix; the
 * projection is the renderer's, because only it knows the aspect ratio, and the
 * pointer look is applied here because where the rider looks must not change
 * where the car is. The renderer and the lens (look.ts, which needs where the
 * sun is on screen) both aim the same view.
 */
export function aimView (v: View, custom: CustomUniforms | undefined, pointer: { x: number; y: number } | undefined, aspect: number): View {
  const camPos = vector(custom, 'uCamPos', [ 0, 0, 0 ])
  const camFwd = vector(custom, 'uCamFwd', [ 0, 0, 1 ])
  const camUp  = vector(custom, 'uCamUp', [ 0, 1, 0 ])
  const ride   = vector(custom, 'uRide', [ 0, 0, 0, 0 ])
  const fall   = vector(custom, 'uFall', [ 0, 1, 1, 0 ])

  // Pointer look: yaw about the camera's up, pitch toward it.
  const px  = pointer?.x ?? 0
  const py  = pointer?.y ?? 0
  const yaw = px * 0.6
  const rx  = camFwd[1] * camUp[2] - camFwd[2] * camUp[1]
  const ry  = camFwd[2] * camUp[0] - camFwd[0] * camUp[2]
  const rz  = camFwd[0] * camUp[1] - camFwd[1] * camUp[0]
  const cy  = Math.cos(yaw)
  const sy  = Math.sin(yaw)
  let fx = camFwd[0] * cy + rx * sy + camUp[0] * py * 0.45
  let fy = camFwd[1] * cy + ry * sy + camUp[1] * py * 0.45
  let fz = camFwd[2] * cy + rz * sy + camUp[2] * py * 0.45
  const fl = Math.hypot(fx, fy, fz) || 1
  fx /= fl
  fy /= fl
  fz /= fl

  v.eye[0]     = camPos[0]
  v.eye[1]     = camPos[1]
  v.eye[2]     = camPos[2]
  v.target[0]  = camPos[0] + fx
  v.target[1]  = camPos[1] + fy
  v.target[2]  = camPos[2] + fz
  v.up[0]      = camUp[0]
  v.up[1]      = camUp[1]
  v.up[2]      = camUp[2]
  v.forward[0] = fx
  v.forward[1] = fy
  v.forward[2] = fz

  // The lens widens with speed — a little, the way a rider's attention does.
  const fov = FOV_BASE * (1 + Math.min(ride[0], 60) / 60 * 0.14 + fall[0] * 0.2)
  perspective(v.proj, fov, aspect, 0.1, 4000)
  lookAt(v.view, v.eye, v.target, v.up)
  multiply(v.viewProj, v.proj, v.view)
  invert(v.invViewProj, v.viewProj)
  return v
}
