// The finishing touches, written once (docs/refactor-plan.md, section 4,
// S4/S5): Rec. 709 luma, the vignette, the Reinhard with a white point, the
// grain, and the one encode/decode pair for an 8-bit scene. The film pass
// (𑁦/gl/filmPass) is the one place that applies them to a journey; a
// journey's shader reaches for `postLuma` and `postEncode` only, and the
// landing-page previews, which have no film, for the vignette and the grain.
// What stays each journey's own is how much, and that is its look
// (𑁦/gl/look).
//
// POST_GRAIN needs `hash21` (𑁦/glsl/hash) before it when interpolated rather
// than assembled by program(). Valid GLSL ES 1.00 and 3.00.

import { chunk } from './chunk'
import { HASH21 } from './hash'


/** Where a highlight stops being a surface and becomes a lamp. */
const WHITE = 2.7

/** The same white point, for the film's Reinhard. */
export const LOOK_REINHARD_WHITE = WHITE

/** Relative luminance, Rec. 709: the weights of linear light. */
export const POST_LUMA = chunk('post/luma', /* glsl */`
float postLuma (vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`)

/**
 * The picture darkening toward its corners: clear inside 'inner', full
 * 'strength' past 'outer'. The strength is the journey's, the shape the
 * film's (`look.vignetteInner`, `vignetteOuter`).
 */
export const POST_VIGNETTE = chunk('post/vignette', /* glsl */`
float postVignette (vec2 uv, float inner, float outer, float strength) {
  return 1.0 - smoothstep(inner, outer, length(uv)) * strength;
}
`)

/**
 * Reinhard with a white point rather than a clamp: a clamp turns a lit tile
 * wall into featureless paper, this compresses, so a highlight keeps its grout
 * and its cracks; past the white point it is a lamp, and lamps may be white.
 */
export const POST_REINHARD = chunk('post/reinhard', /* glsl */`
vec3 postReinhard (vec3 col, float white) {
  col = max(col, 0.0);
  return col * (1.0 + col / (white * white)) / (1.0 + col);
}
`)

/** Film grain, a fresh pattern every frame; the amplitude is the journey's. */
export const POST_GRAIN = chunk('post/grain', /* glsl */`
float postGrain (vec2 frag, float time, float amount) {
  return (hash21(frag + fract(time) * 71.3) - 0.5) * amount;
}
`, [ HASH21 ])

/**
 * A scene stored Reinhard-encoded in 8 bits, where half-float targets are not to
 * be had (`SceneTarget.encoded`): the shader encodes its last colour, the film
 * decodes the first thing it reads. One pair. Valid GLSL ES 1.00 and 3.00.
 */
export const POST_ENCODE = chunk('post/encode', /* glsl */`
vec3 postEncode (vec3 col) { return col / (1.0 + max(col, 0.0)); }
vec3 postDecode (vec3 col) { return col / max(1.0 - col, 1e-3); }
`)
