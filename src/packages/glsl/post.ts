// The finishing touches every single-pass journey folds into the end of its
// own shader, written once with one set of constants (docs/refactor-plan.md,
// section 4, S5): Rec. 709 luma, one vignette curve, one white point, one
// grain. What stays each journey's own is how much: the vignette's strength,
// the bloom's threshold and gain, the grain's amplitude, and its tone curve.
//
// Needs `hash21` (𑁦/glsl/hash) before it. Valid GLSL ES 1.00 and 3.00.

import { chunk } from './chunk'
import { HASH21 } from './hash'


/** Where a highlight stops being a surface and becomes a lamp. */
const WHITE = 2.7

/** The same white point, for the film's Reinhard. */
export const LOOK_REINHARD_WHITE = WHITE

export const POST = chunk('post/post', /* glsl */`
// Relative luminance, Rec. 709: the weights of linear light.
float postLuma (vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// The picture darkening toward its corners; the strength is the journey's.
float postVignette (vec2 uv, float strength) { return 1.0 - smoothstep(0.42, 1.12, length(uv)) * strength; }

// The bright part of the picture added back to itself.
vec3 postBloom (vec3 col, float from, float to, float gain) {
  return col + col * smoothstep(from, to, postLuma(col)) * gain;
}

// Reinhard with a white point rather than a clamp: a clamp turns a lit tile
// wall into featureless paper, this compresses, so a highlight keeps its grout
// and its cracks; past the white point it is a lamp, and lamps may be white.
vec3 postReinhard (vec3 col) {
  col = max(col, 0.0);
  return col * (1.0 + col / ${(WHITE * WHITE).toFixed(2)}) / (1.0 + col);
}

// Film grain, a fresh pattern every frame; the amplitude is the journey's.
float postGrain (vec2 frag, float time, float amount) {
  return (hash21(frag + fract(time) * 71.3) - 0.5) * amount;
}
`, [ HASH21 ])

/**
 * A scene stored Reinhard-encoded in 8 bits, where half-float targets are not to
 * be had (`SceneTarget.encoded`): the shader encodes its last colour, the film
 * decodes the first thing it reads. Valid GLSL ES 1.00 and 3.00.
 */
export const POST_ENCODE = chunk('post/encode', /* glsl */`
vec3 postEncode (vec3 col) { return col / (1.0 + max(col, 0.0)); }
`)
