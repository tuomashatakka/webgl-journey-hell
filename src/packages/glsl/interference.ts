// The signal going: the stairwell's interference (it began as a copy of the
// liminal's, which has since gone to the shared pipeline). Three pieces for an effect
// that samples the scene itself: a band-gated sideways tear, an injected red
// flash, and the jolt of the last fall. How much is the journey's: `strength`
// is 0 to 1, and a journey owns what drives it.
//
// Needs `hash12` (𐕣/glsl/hash) before it. `t` is wrapped seconds, as
// `mod(iTime, 3600.0)`: sin() of an hour's ticks stops varying. Valid GLSL ES
// 1.00 and 3.00.

import { chunk } from './chunk'
import { HASH12 } from './hash'


export const INTERFERENCE = chunk('interference/interference', /* glsl */`
// Horizontal bands (28 to the frame, crawling at 35 a second) a hash picks out
// and shoves sideways; the offset to add to uv.x at height y.
float interferenceTear (float y, float t, float strength) {
  float band = floor(y * 28.0 + mod(t * 35.0, 1009.0));
  return hash12(vec2(band, 91.0)) < strength * 0.25 ? (hash12(vec2(band, 15.0)) - 0.5) * strength * 0.07 : 0.0;
}

// A dark red flash on an 18 Hz clock, banded by height; added to the colour.
vec3 interferenceFlash (float y, float t, float strength) {
  return hash12(vec2(mod(floor(t * 18.0), 1009.0), 3.0)) < strength * 0.18
    ? vec3(0.18, 0.01, 0.02) * strength * sin(y * 30.0) : vec3(0.0);
}

// The jolt of the endless fall: the picture kicked off its axis in bursts.
vec2 interferenceJolt (float t) {
  float g = t * 65.0;
  return vec2(sin(g * 1.5) * 0.012 * step(0.72, sin(g)), cos(g * 0.9) * 0.008 * step(0.82, cos(g * 1.1)));
}
`, [ HASH12 ])
