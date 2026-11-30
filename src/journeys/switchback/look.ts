// The switchback's finishing, as the shared film takes it (docs/pipeline.md):
// what its shader used to do in the last forty lines.

import { clamp } from '𑁦/math/scalar'
import { vector } from '𑁦/gl/uniforms'
import type { FrameUniforms } from '𑁦/gl/uniforms'
import type { EffectSpec } from '𑁦/journey/render'
import { LOOK_REINHARD_WHITE } from '𑁦/glsl/post'
import { chunk } from '𑁦/glsl/chunk'
import { program } from '𑁦/glsl/program'


/**
 * atzedent's lift, kept on a short leash and on a very long falloff: the middle
 * of the frame rooted and multiplied back up, which over the void would be a
 * grey card but over a lit lattice is glorious. The falloff reaches past the
 * corners: anything that saturates inside the frame draws its own boundary.
 * Journey-specific, so it is an effect on the film's result.
 */
export const switchbackLift: EffectSpec = {
  name:     'switchback lift',
  stage:    'display',
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('switchback/switchback lift', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform vec2 iResolution;
out vec4 fragColor;
void main () {
  vec2 uv  = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
  vec3 col = texture(uScene, vUv).rgb;
  col = mix(col, sqrt(col) * 0.90, 0.15 * (1.0 - smoothstep(0.0, 1.6, dot(uv, uv))));
  fragColor = vec4(col, 1.0);
}
`),
    ],
  }),
}

/**
 * Reinhard with a white point, the vignette tightened by speed (the tunnel
 * closing in is the sensation, and the fall closes it further), a bloom chain
 * for the cheap one the shader had, and the gamma and grain it ended on.
 */
export function switchbackLook (frame: FrameUniforms) {
  const rush = clamp(vector(frame.custom, 'uCart', [ 0, 0, 0, 0 ])[1] / 20, 0, 1)
  const fall = vector(frame.custom, 'uFall', [ 0, 0, 0, 0 ])[1]
  return {
    tone:     'reinhard' as const,
    white:    LOOK_REINHARD_WHITE,
    vignette: 0.4 + rush * 0.24 + fall * 0.26,
    bloom:    { threshold: 0.9, strength: 0.2, radius: 1 },
    gamma:    [ 1 / 0.94, 1 / 0.94, 1 / 0.94 ] as const,
    grain:    0.026,
  }
}
