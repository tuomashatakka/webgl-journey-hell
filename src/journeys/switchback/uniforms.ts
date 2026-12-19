import { uniformBlock, vec4 } from '𐕣/glsl/uniforms'


/**
 * What the simulation emits and the shader declares, in the shader's order.
 *
 *   uSecA[i] (z0, z1, type, bore)        uSecB[i] (ceilH, floorD, lamp, grime)
 *   uSecC[i] (sky, id, lit, lampY)       uBend    the lateral fit of the track
 *   uCart    (phase, speed, lapF, eye)   uRide    (yaw, pitch, roll, chain)
 *   uAtm     (lightFail, decay, grade, bank)
 *   uSun     the sun in the cart's frame  uUp      world up, and the sky
 *   uFall    (how far into the shaft, speed past the ride's own, corkscrew, fissures)
 */
export const SWITCHBACK_UNIFORMS = uniformBlock({
  uSecA: vec4(3),
  uSecB: vec4(3),
  uSecC: vec4(3),
  uBend: vec4(),
  uCart: vec4(),
  uRide: vec4(),
  uAtm:  vec4(),
  uSun:  vec4(),
  uUp:   vec4(),
  uFall: vec4(),
})
