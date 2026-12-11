// What the simulation emits and the shader declares, in the shader's order.
//
//   uTrack  (metres into the lap, chapter 0..5, progress through the chapter, laps walked 0..3)
//   uEye    (x, eye height), metres
//   uLook   (yaw, pitch, roll), radians: yaw 0 looks down the route, positive to the right
//   uRot    (rot 0..1, tide height in metres, seepage 0..1, collapse 0..1)
//   uAir    (the air's colour, linear; its density per metre)
//   uSun    the colour of the light through the tears, linear, with its strength
//   uPulse  (footfall 0..1, lightning 0..1, heartbeat 0..1, how many strikes there have been: where the last one fell)
//   uEnd    (how far the ending has unravelled 0..1, every eye open 0..1): zero until the walk stops
//   uGlitch (which slip 0..5, on 0..1, its own number, seconds since it began): zero between the slips
//   uSpot   (x, y, metres past the first gate, size): where the slip is, in the lap's own frame
//   uCrawl  how far round the coil has screwed, radians: it does not move until it wakes
//   uLost   how far the picture has lost its way, 0..1
//   uFall   seconds since the cliff's shelf let go: zero until it does, and it stops counting at 120
//   uBreak  (x, metres past the first gate, seconds since, its own number): the piece of floor the last bolt broke; w is 0 for none
//   uJolt   what is left of the last jolt, 0..1: a slip, a break, the shelf landing; it decays in a third of a second
//   uPlunge seconds since the crust over the chute gave under the walk (chute.ts): zero while it holds, and again once the walk is well into the hall
//   uFinale (the static's front 0..1, the white 0..1, seconds since the walk stopped, the mosh 0..1): the finale (finale.ts), zero until the walk stops
//   uBug    (x, y, heading, strides walked): what is on the glass, in heights of the picture from its middle (insects.ts)
//   uBugPose (kind: 0 none, 1 a fly, 2 a roach; 1 darting, a half turning, 0 still; cleaning 0..1; up off the glass 0..1)

import { float, uniformBlock, vec2, vec3, vec4 } from '𐕣/glsl/uniforms'


export const VEILBREAK_UNIFORMS = uniformBlock({
  uTrack:   vec4(),
  uEye:     vec2(),
  uLook:    vec3(),
  uRot:     vec4(),
  uAir:     vec4(),
  uSun:     vec3(),
  uPulse:   vec4(),
  uEnd:     vec2(),
  uGlitch:  vec4(),
  uSpot:    vec4(),
  uCrawl:   float(),
  uLost:    float(),
  uFall:    float(),
  uBreak:   vec4(),
  uJolt:    float(),
  uPlunge:  float(),
  uFinale:  vec4(),
  uBug:     vec4(),
  uBugPose: vec4(),
})

// perf: one block of nineteen uniforms (55 floats), allocated once by the
// simulation (`VEILBREAK_UNIFORMS.create()`) and filled in place every frame.
