// The quality ladder, in a shader (𐕣/quality/governor, FrameUniforms.lod).
//
// `uLod` is 1 for everything, and falls toward 0 when even the governor's
// lowest resolution runs over budget. `lodSteps(n)` is how many of a loop's n
// steps it may still take: all of them at 1, under half at 0. A loop breaks on
// it from inside, because GLSL ES 1.00 loop bounds must be constant:
//
//   for (int i = 0; i < 96; i++) {
//     if (float(i) >= lodSteps(96.0)) break;
//
// At 1 the test never passes (i < n), so a frame at full quality is the frame
// it always was. A march cut short reads as one that ran out of steps, which
// each journey already treats as a hit on whatever it was crawling along. A
// march that cannot spare that many (liminal's cave steps at a third of the
// distance) keeps more with `lodShare(n, least)`: `least` of them at 0.

import { chunk } from './chunk'


export const LOD = chunk('lod/lod', `
  uniform float uLod;
  float lodShare (float n, float least) { return n * mix(least, 1.0, uLod); }
  float lodSteps (float n) { return lodShare(n, 0.45); }
`)
