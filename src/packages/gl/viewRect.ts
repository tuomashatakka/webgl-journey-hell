// A picture that fills only the corner of its texture.
//
// The pipeline allocates its targets once, at the largest size the display can
// ask for, and draws each frame into the rectangle (0, 0, w, h) of them (the
// governor moves w and h as often as it likes and nothing is reallocated). A
// pass that samples such a picture must know the rectangle: its uv runs 0..1
// over the picture, the texture's runs 0..1 over the allocation, and a bilinear
// tap at the picture's edge must not read the stale texels beyond it. `uView`
// carries both, and `viewUv` is the one place that turns one into the other.
//
// A picture that fills its texture (the whole target, which is what a pinned
// frame is) has the scale exactly 1 and the limits a half texel in: the lookup
// is then bit for bit what CLAMP_TO_EDGE made of it.

/**
 * GLSL: the texture uv of picture uv `uv` under `r` (a `uView`), held to the
 * centres of the picture's own edge texels, where a clamped sampler would
 * have held it. Add `uniform vec4 uView;` and sample `texture(s, viewUv(uv, uView))`.
 */
export const VIEW_UV = /* glsl */`
vec2 viewUv (vec2 uv, vec4 r) {
  return clamp(uv * r.xy, r.zw, r.xy - r.zw);
}
`

/** `uView`: the scale of the picture's uv into the texture's (xy) and half a texel in the texture's uv (zw). */
export type ViewRect = [number, number, number, number]

/** The `uView` of a `w` × `h` picture in the corner of an `aw` × `ah` texture. */
export function viewRect (w: number, h: number, aw: number, ah: number): ViewRect {
  const hx = 0.5 / aw
  const hy = 0.5 / ah
  return [ w / aw, h / ah, hx, hy ]
}
