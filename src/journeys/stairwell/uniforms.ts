import { audio, float, uniformBlock } from '𐕣/glsl/uniforms'


/**
 * What the simulation emits and the shader declares, in the shader's order. The
 * seam depth is the soundtrack's alone: the picture reads it off the position.
 */
export const STAIRWELL_UNIFORMS = uniformBlock({
  uPlayerZ:         float(),
  uSection:         float(),
  uSectionProgress: float(),
  uSeam:            audio(float()),
  uPrevSection:     float(),
  uNextSection:     float(),
  uFarSection:      float(),
  uLoop:            float(),
  uRupture:         float(),
  uDecay:           float(),
  uPurgatory:       float(),
  uFinale:          float(),
})
