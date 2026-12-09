// What the simulation emits and the shader declares, in the shader's order.

import { float, uniformBlock } from '𑁦/glsl/uniforms'


export const VEILBREAK_UNIFORMS = uniformBlock({
  uPosition: float(),
  uProgress: float(),
  uSection:  float(),
})
