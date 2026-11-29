// The skybridges' finishing, as the shared film takes it (docs/pipeline.md):
// what its shader used to do at the end of main(). Every build hands the film
// linear light (the exposure and the ending are the shader's, before the tone
// curve); the film does the tone curve and the gamma. The run's own falloff,
// a quadratic that darkens the whole frame, is not the film's smoothstep, so it
// is a display effect on the finished picture.

import type { Look } from '𑁦/gl/look'
import type { EffectSpec } from '𑁦/journey/render'


/** The corners darkened on the encoded picture: 1 - a quarter of the squared radius. */
export const skybridgesFalloff: EffectSpec = {
  name:     'skybridges falloff',
  stage:    'display',
  fragment: `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform vec2 iResolution;
out vec4 fragColor;
void main () {
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
  fragColor = vec4(texture(uScene, vUv).rgb * (1.0 - 0.25 * dot(uv, uv)), 1.0);
}
`,
}

/** ACES and the display's 2.2 encode. */
export const skybridgesLook: Partial<Look> = {
  tone:  'aces',
  gamma: [ 2.2, 2.2, 2.2 ] as const,
}
