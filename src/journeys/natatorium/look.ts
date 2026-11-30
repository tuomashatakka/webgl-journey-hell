// The natatorium's finishing, as the shared film takes it (docs/pipeline.md):
// what its shader used to do in the last forty lines.

import { vector } from '𑁦/gl/uniforms'
import type { FrameUniforms } from '𑁦/gl/uniforms'
import type { EffectSpec } from '𑁦/journey/render'
import { LOOK_REINHARD_WHITE } from '𑁦/glsl/post'
import { chunk } from '𑁦/glsl/chunk'
import { program } from '𑁦/glsl/program'


/**
 * The shadows lean teal the way every fluorescent-lit pool hall photographs.
 * The film's lift and gain do not know the luminance they land on, so the lean
 * is a display effect on the film's finished picture.
 */
export const natatoriumTeal: EffectSpec = {
  name:     'natatorium teal',
  stage:    'display',
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('natatorium/natatorium teal', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
out vec4 fragColor;
void main () {
  vec3  col = texture(uScene, vUv).rgb;
  float gl  = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(vec3(0.90, 1.02, 1.05), vec3(1.0), smoothstep(0.0, 0.55, gl));
  fragColor = vec4(col, 1.0);
}
`),
    ],
  }),
}

/**
 * Reinhard with a shoulder rather than a clamp, a soft S for the mid-tones, a
 * little saturation for the mosaic and the water, and the gamma and grain it
 * ended on. The vignette tightens as the head goes under (above is 0).
 */
export function natatoriumLook (frame: FrameUniforms) {
  const above = vector(frame.custom, 'uLook', [ 0, 0, 1, 0 ])[2]
  return {
    exposure:   1.14,
    tone:       'reinhard' as const,
    white:      LOOK_REINHARD_WHITE,
    contrast:   0.38,
    saturation: 1.18,
    vignette:   0.45 + 0.2 * (1 - above),
    bloom:      { threshold: 0.9, strength: 0.25, radius: 1 },
    gamma:      [ 1 / 0.92, 1 / 0.92, 1 / 0.92 ] as const,
    grain:      0.028,
  }
}
