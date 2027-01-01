// Lines filtered over the pixel in closed form: what a joint, a wire or a rib
// covers of it, so nothing that repeats beats against the raster.

import { chunk } from '𐕣/glsl/chunk'


export const LINES = chunk('stillwater/lines', /* glsl */`
/** How much of a pixel fw wide a line half-width half, d away, covers. */
float lineIn (float d, float halfWidth, float fw) {
  return clamp((min(d + fw * 0.5, halfWidth) - max(d - fw * 0.5, -halfWidth)) / max(fw, 1e-5), 0.0, 1.0);
}

/** Distance to the nearest multiple of period. */
float nearest (float x, float period) {
  return abs(fract(x / period + 0.5) - 0.5) * period;
}
`)
