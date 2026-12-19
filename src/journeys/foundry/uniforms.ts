import { uniformBlock, vec4 } from '𐕣/glsl/uniforms'


/**
 * What the simulation emits and the shader declares.
 *
 *   uWalk    cyclicZ, smoothLoop, decay, headRoll
 *   uGait    eyeY, swayX, headYaw, headPitch
 *   uRide    riding, shutterClosed, gateOpen, phaseSeconds
 *   uCage    floorY, velocity, acceleration, mode
 *   uSim     shakeX, shakeY, brakeSpark, cableIntact
 *   uMech    crank, pistonExtension, hookAngle, chainAngle
 *   uFall    metresFallen, oblivionSeconds, shaftHead, inOblivion
 *   uFold0..3  fold coordinate of the span tiles, four to a vector
 *   uDebris[6]   xz = cage-frame position, y = world height, w = scale
 *   uDebrisQ[6]  orientation quaternion
 */
export const FOUNDRY_UNIFORMS = uniformBlock({
  uWalk:    vec4(),
  uGait:    vec4(),
  uRide:    vec4(),
  uCage:    vec4(),
  uSim:     vec4(),
  uMech:    vec4(),
  uFall:    vec4(),
  uFold0:   vec4(),
  uFold1:   vec4(),
  uFold2:   vec4(),
  uFold3:   vec4(),
  uDebris:  vec4(6),
  uDebrisQ: vec4(6),
})
