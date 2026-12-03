// The index's channel for this journey: GLSL ES 1.00, self-driving from iTime
// alone (the index attaches no simulation). Kept apart from the journey's own
// shader so the index never has to load that.

import { HASH21 } from '𑁦/glsl/hash'
import { LOOK_REINHARD_WHITE, POST_GRAIN, POST_REINHARD, POST_VIGNETTE } from '𑁦/glsl/post'


// Hover preview. Self-driving from iTime alone: the index's CRT attaches no
// simulation, so uBend/uCart/uSec would all read zero and the real shader would
// render one flat frame forever. No raymarch either — every card in the grid
// shares a single GL context. The job is to read as "you are in a mine cart" at
// 300px, which is what two rails converging into a headlamp pool, sleepers
// whipping under the nose, and the nose itself do, in that order.
export const switchbackPreviewFrag = `
  precision highp float;
  uniform vec2 iResolution;
  uniform float iTime;
  uniform vec2 uPointer;

  ${HASH21}
  ${POST_GRAIN}
  ${POST_VIGNETTE}
  ${POST_REINHARD}

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
    uv += uPointer * 0.07;

    // The track sweeps as it would under a bend and dives as it would on a drop.
    float sweep = sin(iTime * 0.42) * 0.30;
    float horizon = 0.16 + cos(iTime * 0.31) * 0.10 - 0.02;

    float fy = max(horizon - uv.y, 1e-3);

    // Perspective floor out of one divide: depth runs to infinity at the horizon,
    // exactly as the real thing does.
    float depth = 0.55 / fy;
    float run = depth + iTime * 5.2;
    float lateral = (uv.x + sweep * depth * 0.10) * depth;

    vec3 col;

    if (uv.y > horizon) {
      float arch = length(vec2(uv.x * 1.25, (uv.y - horizon) * 0.9));
      col = mix(vec3(0.10, 0.09, 0.085), vec3(0.020, 0.018, 0.026), smoothstep(0.12, 0.62, arch));
      col += vec3(1.00, 0.72, 0.40) * smoothstep(0.55, 0.30, arch) * 0.10;
    }
    else {
      float grit = hash21(floor(vec2(lateral * 3.0, run * 3.0)));
      col = mix(vec3(0.20, 0.18, 0.16), vec3(0.10, 0.09, 0.08), grit);

      float tie = smoothstep(0.30, 0.16, abs(fract(run * 0.42) - 0.5) * 2.0 - 0.42);
      tie *= smoothstep(2.6, 2.2, abs(lateral));
      col = mix(col, vec3(0.26, 0.19, 0.12), tie);

      float rail = smoothstep(0.14, 0.03, abs(abs(lateral) - 1.05));
      col = mix(col, vec3(0.62, 0.63, 0.66), rail * 0.9);
      col += vec3(1.0, 0.86, 0.62) * rail * smoothstep(6.0, 1.2, depth) * 0.55;

      col *= smoothstep(15.0, 1.0, depth) * 1.5 + 0.06;
    }

    // The nose of the cart, always in frame.
    float edge = -0.30 - abs(uv.x) * 0.045;
    col = mix(col, vec3(0.15, 0.19, 0.17), smoothstep(0.0, 0.02, edge - uv.y));
    col = mix(col, vec3(0.34, 0.38, 0.35), smoothstep(0.02, 0.0, abs(uv.y - edge) - 0.012));

    // Dust in the beam.
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 m = uv * (2.4 + fi) + vec2(sin(iTime * 0.3 + fi) * 0.4, -iTime * (0.15 + fi * 0.08));
      vec2 id = floor(m);
      float h = hash21(id + fi * 17.0);
      if (h > 0.28) continue;
      float r = length(fract(m) - 0.5 - (vec2(hash21(id + 3.0), hash21(id + 7.0)) - 0.5) * 0.6);
      col += vec3(0.9, 0.82, 0.7) * smoothstep(0.14, 0.03, r) * 0.16;
    }

    col *= postVignette(uv, 0.42, 1.12, 0.55);
    col = postReinhard(col, ${LOOK_REINHARD_WHITE.toFixed(1)});
    col += postGrain(gl_FragCoord.xy, iTime, 0.03);
    gl_FragColor = vec4(col, 1.0);
  }
`
