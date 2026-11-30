import { uniformBlock, vec4 } from '𑁦/glsl/uniforms'


/**
 * What the simulation emits and the shader declares, three resident slots each
 * (route.ts' sections, the previous, the current and the next):
 *
 *   uSecA[i] (cos, sin, tx, tz)          inverse xz transform into slot i
 *   uSecB[i] (ty, halfW, ceilH, len)
 *   uSecC[i] (slope, type, grime, lampPitch)
 *   uSecD[i] (deploy 0..1 of this section's entry, aisleY, sectionId, -)
 *   uCam     (camX, camY, camZ, yaw)     camera in the CURRENT section's frame
 *   uLook    (pitch, roll, above, depth)
 *   uWave    (waterY-local, lap, dist, curType)
 */
export const NATATORIUM_UNIFORMS = uniformBlock({
  uSecA: vec4(3),
  uSecB: vec4(3),
  uSecC: vec4(3),
  uSecD: vec4(3),
  uCam:  vec4(),
  uLook: vec4(),
  uWave: vec4(),
})
