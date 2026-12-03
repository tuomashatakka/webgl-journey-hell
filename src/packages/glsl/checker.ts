// Checkerboard rendering, in a shader (𑁦/gl/checkerboard, docs/pipeline.md).
//
// A raymarch that opts in (`raymarch(..., { checkerboard: true })`) lists this
// chunk and makes three small edits to its main(), and nothing else:
//
//   vec2 uv = (WJH_FRAGCOORD - 0.5 * iResolution.xy) / iResolution.y;   // not gl_FragCoord.xy
//   ...                                                                 // where the eye is placed:
//   WJH_CAMERA(ro, right, up, forward, focal);                          // the pinhole the ray is cast from
//   ...
//   gl_FragColor = vec4(col, WJH_ALPHA(t, 1.0));                        // the hit distance, where it is not already written
//
// The camera is a pinhole, `rd = normalize(uv.x * right + uv.y * up + focal * forward)`
// with `uv` in focal units of the frame's height, exactly what the pipeline
// rebuilds the ray from. Without WJH_CHECKER, which only the pipeline defines
// (a build for a live frame under the governor's checkerboard rung), the three
// are the lines they replaced: the picture is byte for byte what it was.
//
// With it, one program draws in three modes (`uCheckerMode`):
//   0  the whole frame, with the distance in alpha: the frame the history starts from
//   1  half the pixels, in a target half as wide: texel i of row y is pixel
//      x = 2 i + ((y + parity) mod 2), so the marched pixels are one colour of
//      a checkerboard, and `iResolution` still says the full size
//   2  four texels, not a picture: the camera, which the compose pass needs
//      for this frame and (kept from the last) for the previous one

import { chunk } from './chunk'


export const CHECKER = chunk('checker/checker', `
#ifdef WJH_CHECKER
uniform highp float uCheckerMode;
uniform highp float uCheckerParity;
highp vec2 wjhFragCoord () {
  if (uCheckerMode > 0.5 && uCheckerMode < 1.5)
    return vec2(floor(gl_FragCoord.x) * 2.0 + mod(floor(gl_FragCoord.y) + uCheckerParity, 2.0) + 0.5, gl_FragCoord.y);
  return gl_FragCoord.xy;
}
#define WJH_FRAGCOORD wjhFragCoord()
#define WJH_ALPHA(t, a) (t)
#define WJH_CAMERA(ro, right, up, forward, focal) \\
  if (uCheckerMode > 1.5) { \\
    int k = int(gl_FragCoord.x); \\
    gl_FragColor = k == 0 ? vec4(ro, focal) : k == 1 ? vec4(right, 0.0) : k == 2 ? vec4(up, 0.0) : vec4(forward, 0.0); \\
    return; \\
  }
#else
#define WJH_FRAGCOORD gl_FragCoord.xy
#define WJH_ALPHA(t, a) (a)
#define WJH_CAMERA(ro, right, up, forward, focal)
#endif
`)
