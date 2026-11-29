// The rider's camera, for the renderer and for the film that finishes its
// picture (look.ts): both need the same pose, the same view and the one just
// before it, so it is aimed once per frame, here.

import type { FrameUniforms } from '𑁦/gl/uniforms'
import { lookAt, multiply, perspective } from '𑁦/math/mat4'
import { mix, smoothstep } from '𑁦/math/scalar'
import { CLIP } from './depthShaders'
import { insideness } from './rooms'
import { createPose, getRoute, SECTION, setPose } from './route'
import type { Pose } from './route'
import { momentAt } from './timeline'


const FOV = 1.12

/** The camera's shutter: open half of a 60 fps frame. */
export const SHUTTER = 1 / 120

/** The rider now, and as the shutter opened. */
export const cameras = { now: createCamera(), before: createCamera() }

/** Where the tube runs (built with the route, on first need), so the exposure opens up gently on the way down. */
let tubeSpan: readonly [number, number] | null = null

let aimed: { time: number; x: number; y: number; aspect: number } | null = null
let cue                                                                  = momentAt(0)

interface Pointer {
  x: number;
  y: number;
}

interface Size {
  width:  number;
  height: number;
}

export interface Camera {
  pose: Pose;
  proj: Float32Array;
  view: Float32Array;
  vp:   Float32Array;
}

/** A camera: the rider's pose and the projection and view it gives. */
function createCamera (): Camera {
  return { pose: createPose(), proj: new Float32Array(16), view: new Float32Array(16), vp: new Float32Array(16) }
}

/** The camera at journey time `at`, where the rider is and how the lens is set then. */
function aim (camera: Camera, at: number, aspect: number, pointer?: Pointer): void {
  const moment                   = momentAt(Math.max(0, at))
  const time                     = Math.max(0, at) - moment.signalAge
  const { pose, proj, view, vp } = camera
  setPose(pose, moment.within, moment.lap, time, moment.warp, pointer?.x ?? 0, pointer?.y ?? 0)

  const look: [number, number, number] = [ pose.eye[0] + pose.forward[0], pose.eye[1] + pose.forward[1], pose.eye[2] + pose.forward[2] ]
  perspective(proj, FOV * (1 - moment.warp * 0.16 * Math.sin(time * 0.19)), aspect, CLIP.near, CLIP.far)
  lookAt(view, pose.eye, look, pose.up)
  multiply(vp, proj, view)
}

/**
 * Both cameras aimed for this frame (once, however many ask), the moment it
 * falls in, and the clock its image effects keep: the journey's own time, which
 * stops when the signal goes.
 */
export function rideAt (frame: FrameUniforms, size?: Size) {
  const { time, pointer } = frame
  const aspect            = size ? size.width / Math.max(1, size.height) : aimed?.aspect ?? 1
  if (!aimed || aimed.time !== time || aimed.x !== pointer.x || aimed.y !== pointer.y || aimed.aspect !== aspect) {
    aim(cameras.now, time, aspect, pointer)
    aim(cameras.before, time - SHUTTER, aspect, pointer)
    cue   = momentAt(time)
    aimed = { time, x: pointer.x, y: pointer.y, aspect }
  }
  return { ...cameras, cue, clock: time - cue.signalAge }
}

/** How far the exposure is open: more indoors, more again in the acrylic tube. */
export function exposureAt (pose: Pose): number {
  if (!tubeSpan) {
    const legs = getRoute().legs.filter(leg => leg.section === SECTION.acrylic)
    tubeSpan   = [ legs[0].s0, legs[legs.length - 1].s1 ]
  }

  const tube = smoothstep(tubeSpan[0] - 10, tubeSpan[0], pose.s) * (1 - smoothstep(tubeSpan[1], tubeSpan[1] + 10, pose.s))
  return 0.85 * mix(1, 1.45, insideness(pose.eye)) * mix(1, 1.7, tube)
}
