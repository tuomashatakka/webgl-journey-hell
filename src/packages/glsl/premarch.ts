// The pre-march: a coarse march whose distances seed the full-resolution one
// (𑁦/gl/premarch, docs/pipeline.md).
//
// A raymarcher that opts in (`raymarch(..., { premarch: true })`) lists this
// chunk, makes one edit to its main() and passes `seed` to its primary march:
//
//   vec2 uv = (WJH_PRE_FRAGCOORD(gl_FragCoord.xy) - 0.5 * iResolution.xy) / iResolution.y;
//
// The pipeline builds the shader twice more, each under a define (the plain
// build, with neither, is byte for byte the shader it was):
//
//   WJH_PREMARCH  the coarse pass. A texel of a target `cell` times smaller on
//                 each axis marches the ray through the centre of its cell of
//                 pixels, with the march kit's seed block (𑁦/glsl/march) in
//                 place of the loop, and writes where that ray is proven safe
//                 (R: `t`; G: the scene evaluations it took, under WJH_EVALS).
//   WJH_SEED      the full pass. The primary march starts at the smallest seed
//                 of the four coarse texels around the pixel, instead of at its
//                 own start. Nothing else about the pass changes.
//
// Why a seed is safe is in the kit (`march`'s `seed`) and docs/pipeline.md.

import { chunk } from './chunk'


export const PREMARCH = chunk('premarch/premarch', `
#if defined(WJH_PREMARCH) || defined(WJH_SEED)
uniform highp vec4 uSeedCell;
#endif
#ifdef WJH_PREMARCH
#define WJH_PRE_FRAGCOORD(fc) ((floor(gl_FragCoord.xy) + 0.5) * uSeedCell.x)
#define WJH_T0(t0) (t0)
#elif defined(WJH_SEED)
uniform highp sampler2D uSeed;
uniform highp vec2 uSeedGrid;
highp vec2 gWjhFc;
highp vec2 wjhPixel (highp vec2 fc) {
  gWjhFc = fc;
  return fc;
}
highp float wjhSeed (highp float t0) {
  highp vec2 c = gWjhFc / uSeedCell.x - 0.5;
  ivec2 i = ivec2(floor(c));
  ivec2 hi = ivec2(uSeedGrid) - 1;
  highp float s = texelFetch(uSeed, clamp(i, ivec2(0), hi), 0).r;
  s = min(s, texelFetch(uSeed, clamp(i + ivec2(1, 0), ivec2(0), hi), 0).r);
  s = min(s, texelFetch(uSeed, clamp(i + ivec2(0, 1), ivec2(0), hi), 0).r);
  s = min(s, texelFetch(uSeed, clamp(i + ivec2(1, 1), ivec2(0), hi), 0).r);
  return max(t0, s);
}
#define WJH_PRE_FRAGCOORD(fc) wjhPixel(fc)
#define WJH_T0(t0) wjhSeed(t0)
#else
#define WJH_PRE_FRAGCOORD(fc) (fc)
#define WJH_T0(t0) (t0)
#endif
`, [], '300')
