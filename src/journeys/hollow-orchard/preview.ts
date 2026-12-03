// The index's channel for this journey: GLSL ES 1.00, self-driving from iTime
// alone (the index attaches no simulation). Kept apart from the journey's own
// shader so the index never has to load that.

import { HASH21 } from '𑁦/glsl/hash'
import { POST, POST_LUMA } from '𑁦/glsl/post'


// Hover preview. Self-driving on iTime alone: the index's CRT attaches no
// simulation, so uStage/uCam would all read zero and the real shader would
// render a black frame. No raymarch either — every card in the grid shares one
// GL context, so this has to compile fast and stay branch-light.
export const hollowOrchardPreviewFrag = `
  precision highp float;
  uniform vec2 iResolution;
  uniform float iTime;
  uniform vec2 uPointer;

  ${HASH21}
  ${POST_LUMA}
  ${POST}

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
    uv += uPointer * 0.10;

    const float HORIZON = 0.20;
    const float FOCAL   = 0.9;

    // Bruised violet above, sick amber ground below.
    vec3 col = mix(vec3(0.11, 0.055, 0.15), vec3(0.03, 0.02, 0.05),
                   smoothstep(-0.05, 0.45, uv.y));
    if (uv.y < HORIZON) {
      float gd = 1.0 / max(HORIZON - uv.y, 0.004);   // ground distance at this pixel
      col = vec3(0.17, 0.115, 0.055) * clamp(2.2 / gd, 0.06, 1.0) + vec3(0.02, 0.012, 0.02);
    }

    // Rows of saplings as discrete depth layers, painted far to near. Doing it
    // per-layer (rather than per-pixel off a y-varying depth) is what keeps the
    // trunks actually vertical — the cheap way streaks them into diagonals.
    for (int i = 0; i < 8; i++) {
      float fi    = float(i);
      float zi    = fract(iTime * 0.09 + fi / 8.0);
      // Linear in zi = constant world speed. Stops at 1.9 so the nearest row
      // never swallows the card, and fades out before it would.
      float depth = mix(9.5, 1.9, zi);
      float yG    = HORIZON - 1.15 / depth;            // where this row meets the ground
      if (uv.y < yG) continue;

      float worldX = uv.x * depth / FOCAL;
      float cellF  = worldX / 2.4;
      float rnd    = hash21(vec2(floor(cellF), floor(zi * 90.0)));
      float wdist  = abs(fract(cellF) - 0.5) * 2.4;    // world units from trunk axis
      float halfW  = 0.15 + 0.06 * rnd;
      float hgt    = (2.6 + 2.0 * rnd) / depth;
      float top    = yG + hgt;
      if (uv.y > top) continue;

      float bar   = smoothstep(halfW, halfW * 0.55, wdist);
      float shade = clamp(3.5 / depth, 0.08, 1.0);
      // Fade in at the far plane, back out before the row reaches the lens.
      float fade  = smoothstep(0.0, 0.14, zi) * smoothstep(1.0, 0.82, zi);
      col = mix(col, vec3(0.62, 0.55, 0.41) * shade, bar * fade * 0.95);

      // The cap on top of it.
      vec2  cp   = vec2(uv.x - (floor(cellF) + 0.5) * 2.4 * FOCAL / depth, uv.y - top);
      float capR = (0.55 + 0.3 * rnd) / depth;
      float cap  = smoothstep(capR, capR * 0.7, length(cp * vec2(1.0, 2.6)));
      col = mix(col, vec3(0.78, 0.52, 0.24) * shade, cap * fade * 0.92);
    }

    // One enormous cap arcing overhead, above all of it.
    float arc = smoothstep(0.07, 0.0, abs(length(uv - vec2(0.0, -0.62)) - 0.92));
    col += vec3(0.58, 0.36, 0.17) * arc * 0.6;

    // Spore motes.
    for (int i = 0; i < 10; i++) {
      float fi = float(i);
      vec2  g  = uv * (3.0 + fi * 1.4) + vec2(sin(iTime * 0.1 + fi), -iTime * 0.06);
      vec2  f  = fract(g) - 0.5;
      float rn = hash21(floor(g) + fi * 13.0);
      if (rn < 0.7) continue;
      col += vec3(0.95, 0.66, 0.30) * smoothstep(0.17, 0.0, length(f)) * 0.35 / (1.0 + fi * 0.3);
    }

    col *= 1.0 - smoothstep(0.35, 1.05, length(uv)) * 0.7;      // vignette
    col += postGrain(gl_FragCoord.xy, iTime, 0.04);
    gl_FragColor = vec4(col, 1.0);
  }
`
