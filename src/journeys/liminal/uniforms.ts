import { float, uniformBlock } from '𐕣/glsl/uniforms'


/** What the simulation emits and the shader declares: how far along the walk, and the eased traversal counter the corridor decays by. */
export const LIMINAL_UNIFORMS = uniformBlock({
  uPlayerZ:   float(),
  uIteration: float(),
})
