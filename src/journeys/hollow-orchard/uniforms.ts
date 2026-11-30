import { uniformBlock, vec3, vec4 } from '𑁦/glsl/uniforms'


/**
 * What the simulation emits and the shader declares.
 *
 *   uStage   stageA, stageB, blend, localZ
 *   uWalk    loopZ, loop, descent, rot
 *   uCam     camX, eyeY, fall, stageLen
 *   uLook    yaw, pitch, roll, bob
 *   uPulse   breath, spore, wet, glow
 *   uPath    A1, k1, A2, k2: the route's two harmonics
 *   uAisle   swayAmp, radius, centreY, halfHeight
 *   uRift    breach, warp amplitude, shaft strength, heartbeat
 *   uBg, uKey, uTint   the palette, CPU-lerped
 *   uLantern           the lanterns' colour and brightness, CPU-lerped
 */
export const HOLLOW_ORCHARD_UNIFORMS = uniformBlock({
  uStage:   vec4(),
  uWalk:    vec4(),
  uCam:     vec4(),
  uLook:    vec4(),
  uPulse:   vec4(),
  uPath:    vec4(),
  uAisle:   vec4(),
  uRift:    vec4(),
  uBg:      vec3(),
  uKey:     vec3(),
  uTint:    vec3(),
  uLantern: vec3(),
})
