// What the simulation emits and the shader declares, in the shader's order.
//
//   uTrack  (metres into the lap, chapter 0..5, progress through the chapter, laps walked 0..3)
//   uEye    (x, eye height), metres
//   uLook   (yaw, pitch, roll), radians: yaw 0 looks down the route, positive to the right
//   uRot    (rot 0..1, tide height in metres, seepage 0..1, collapse 0..1)
//   uAir    (the air's colour, linear; its density per metre)
//   uSun    the colour of the light through the tears, linear, with its strength
//   uBeast  metres the mourner keeps ahead of the walk
//   uPulse  (footfall 0..1, lightning 0..1, heartbeat 0..1)
//   uEnd    (stoop 0..1, eyes open 0..1): the ending, zero until the walk stops
//   uGlitch (which slip 0..5, on 0..1, its own number, seconds since it began): zero between the slips
//   uSpot   (x, y, metres past the first gate, size): where the slip is, in the lap's own frame
//   uCrawl  how far round the coil has screwed, radians: it does not move until it wakes

import { float, uniformBlock, vec2, vec3, vec4 } from '𑁦/glsl/uniforms'


export const VEILBREAK_UNIFORMS = uniformBlock({
  uTrack:  vec4(),
  uEye:    vec2(),
  uLook:   vec3(),
  uRot:    vec4(),
  uAir:    vec4(),
  uSun:    vec3(),
  uBeast:  float(),
  uPulse:  vec3(),
  uEnd:    vec2(),
  uGlitch: vec4(),
  uSpot:   vec4(),
  uCrawl:  float(),
})

// perf: one block of twelve uniforms (35 floats), allocated once by the
// simulation (`VEILBREAK_UNIFORMS.create()`) and filled in place every frame.
