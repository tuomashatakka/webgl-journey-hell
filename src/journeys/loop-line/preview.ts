// The index's channel for this journey: GLSL ES 1.00, self-driving from iTime
// alone (the index attaches no simulation). Kept apart from the journey's own
// shader so the index never has to load that.

import { HASH21 } from '𐕣/glsl/hash'
import { LOOK_REINHARD_WHITE, POST_GRAIN, POST_REINHARD, POST_VIGNETTE } from '𐕣/glsl/post'

// GLSL ES 1.00, one pass, self-driving from iTime. A tiled platform rushing
// past a train window — tiles on the far wall, lamps overhead, the next
// tunnel mouth glowing at the end — by nearest-plane intersection, so the
// perspective is exact and every band lands crisply on its depth.
export const loopLinePreviewFrag = `
  precision highp float;
  uniform vec2 iResolution;
  uniform float iTime;
  uniform vec2 uPointer;

  ${HASH21}
  ${POST_GRAIN}
  ${POST_VIGNETTE}
  ${POST_REINHARD}

  float hash (vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  void main () {
    vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
    uv += uPointer * 0.05;
    float run = iTime * 6.5;

    const float HW = 0.46;
    const float HH = 0.28;
    float tF = uv.y < -0.0015 ? HH / -uv.y : 1e9;
    float tC = uv.y >  0.0015 ? HH /  uv.y : 1e9;
    float tW = abs(uv.x) > 0.0015 ? HW / abs(uv.x) : 1e9;
    float z = min(min(tF, tC), tW);
    float depth = z + run;
    float lat = uv.x * z / HW;
    float vert = uv.y * z / HH;
    bool onFloor = tF <= tC && tF <= tW;
    bool onCeil = tC < tF && tC <= tW;
    float shade = clamp(1.9 / z, 0.04, 1.0);

    vec3 col;
    if (onCeil) {
      col = vec3(0.10, 0.10, 0.11);
      float tube = smoothstep(0.08, 0.0, abs(abs(lat) - 0.45)) * step(0.4, fract(depth * 0.32));
      col += vec3(1.2, 1.1, 0.9) * tube;
    } else if (onFloor) {
      col = vec3(0.12, 0.11, 0.10);
      float tie = step(fract(depth * 1.34), 0.38);
      col += vec3(0.07, 0.06, 0.05) * tie;
      float rail = smoothstep(0.05, 0.0, abs(abs(lat) - 0.32));
      col = mix(col, vec3(0.75, 0.76, 0.8), rail * 0.8);
    } else {
      // Subway tile in running bond, cream glaze with a gloss line.
      vec2 t = vec2(depth * 6.0, vert * 9.0);
      t.x += step(1.0, mod(floor(t.y), 2.0)) * 0.5;
      vec2 q = fract(t);
      float grout = step(0.06, q.x) * step(0.08, q.y);
      col = mix(vec3(0.25, 0.23, 0.2), vec3(0.86, 0.80, 0.66), grout);
      col *= 0.85 + hash(floor(t)) * 0.15;
      col *= vert < -0.35 ? 0.6 : 1.0;
      float poster = step(abs(fract(depth * 0.18) - 0.5), 0.12) * step(abs(vert + 0.05), 0.28);
      col = mix(col, vec3(0.7, 0.12, 0.08) * (0.6 + 0.4 * step(0.0, vert)), poster * 0.85);
    }
    col *= shade;
    float pool = pow(0.5 + 0.5 * cos(fract(depth * 0.32) * 6.2831), 3.0) * shade;
    col += vec3(1.0, 0.85, 0.6) * pool * 0.22;

    float r = max(abs(uv.x) / HW, abs(uv.y) / HH);
    col = mix(col, vec3(0.9, 0.8, 0.6), smoothstep(0.12, 0.03, r) * 0.7);

    col = postReinhard(col, ${LOOK_REINHARD_WHITE.toFixed(1)});
    col *= postVignette(uv, 0.42, 1.12, 0.6);
    col = pow(col, vec3(0.85));
    col += postGrain(gl_FragCoord.xy, iTime, 0.03);
    gl_FragColor = vec4(col, 1.0);
  }
`
