// Window frost: ice ferns growing out of a cold edge. Water vapour freezing on
// glass branches at sixty degrees (ice is a hexagonal crystal), so a fern is a
// stem with barbs at sixty degrees to it and smaller barbs on those. Drawn from
// the pattern itself, not from noise: stretched noise reads as torn paper.

import { chunk } from './chunk'
import { HASH21 } from './hash'


/**
 * `fernRow(q, cell, seed, px)`: a row of ferns rooted along `q.y = 0` and
 * growing towards +y, one to every `cell` of `q.x`, each its own length (0.8 to
 * 3.4 cells), breadth, lean and curl, close enough to grow over one another.
 * `px` is a pixel's footprint in the units of `q`: barbs finer than it go to
 * their mean. Returns how much ice there is (0 to 1) and, in `yz`, the slope of
 * its relief along `q`.
 *
 * Keep `q.x` small (a pane's own frame, the pane in `seed`): the hash runs out
 * of mantissa a few thousand cells from the origin. Bend `q` with a slow noise
 * before the call: no two stems on a window are straight, or parallel.
 */
export const FERN_ROW = chunk('fern/row', /* glsl */`
vec3 fernRow (vec2 q, float cell, float seed, float px) {
  vec3 ice = vec3(0.0);
  float id = floor(q.x / cell);
  for (int i = -1; i <= 1; i++) {
    float k = id + float(i);
    float h1 = hash21(vec2(k + 0.5, seed));
    float h2 = hash21(vec2(seed + 3.7, k * 1.31));
    float h3 = fract(h1 * 7.3 + h2);
    float len = cell * mix(0.8, 3.4, h1 * h2 + 0.3 * h3 * h3);
    float u = q.y / len;
    if (u > 1.0) continue;
    // the stem: rooted off its cell's middle, leaning, curling over at the tip
    float x = q.x - (k + 0.5 + (h2 - 0.5) * 0.7 + (h3 - 0.5) * (0.5 * u + 0.9 * u * u)) * cell;
    float side = x < 0.0 ? -1.0 : 1.0;
    float a = abs(x);
    // the barb through this point leaves the stem at s0, sixty degrees forward and sweeping up
    float s0 = q.y - a * (0.5 + 0.35 * a / cell);
    float v = s0 / len;
    if (v < 0.0) continue;
    float period = cell * 0.095;
    float b = s0 / period + side * 0.25;
    float f = fract(b) - 0.5;
    float own = hash21(vec2(floor(b), k * 2.3 + side + seed));
    float reach = cell * mix(0.5, 0.95, h3) * sqrt(1.0 - v) * (0.3 + 0.7 * smoothstep(0.0, 0.3, v)) * (0.45 + 0.55 * own);
    float out1 = a / (reach + 1e-4);
    float on = 1.0 - smoothstep(0.5, 1.0, out1);
    float barb = 1.0 - smoothstep(0.08, 0.40, abs(f) * (1.0 + 0.8 * out1));
    // the barbs on the barb, alongside the stem, filling the gap to the next
    float l = (a * 1.155 - abs(f) * period * 0.5) / (period * 0.6) + own;
    float down = (1.0 - smoothstep(0.05, 0.45, abs(fract(l) - 0.5))) * 0.55;
    float stem = 1.0 - smoothstep(0.012, 0.045, a / (cell * (1.1 - u)));
    float fine = 1.0 - smoothstep(0.2, 0.6, px / period);
    float h = max(mix(0.55, max(barb, down), fine) * on * (0.65 + 0.35 * own), stem * (0.3 + 0.7 * fine));
    h *= 1.0 - 0.45 * v * v;
    if (h > ice.x) ice = vec3(h, vec2(-side * 0.5, 0.866) * (-2.0 * f) * on * fine);
  }
  return ice;
}
`, [ HASH21 ])
