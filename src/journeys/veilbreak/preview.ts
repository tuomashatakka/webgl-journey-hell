// The index's channel for this journey: GLSL ES 1.00, self-driving from iTime
// alone (the index attaches no simulation). Kept apart from the journey's own
// shader so the index never has to load that.

import { HASH21 } from '𑁦/glsl/hash'
import { valueNoise2 } from '𑁦/glsl/noise'
import { POST_GRAIN, POST_VIGNETTE } from '𑁦/glsl/post'


// The walk, faked flat. No raymarch: every channel shares the index's one GL
// context, and this has to read as the journey on a 384 × 288 tube. In the order
// it is painted: the veil as a ceiling in perspective, the mourner at the end of
// the road, the arms over the far roofs, a wet floor with the two red strips,
// five rows of leaning towers coming on at the walk's pace, and the shafts that
// fall through the tears, each hidden by whatever stands nearer than it.
export const veilbreakPreview = /* glsl */`
  precision highp float;
  uniform vec2 iResolution;
  uniform float iTime;
  uniform vec2 uPointer;

  ${HASH21}
  ${valueNoise2('hash21')}
  ${POST_GRAIN}
  ${POST_VIGNETTE}

  const float HORIZON = -0.15;
  const float FOCAL   = 0.9;
  const float EYE     = 0.3;                         // a unit is about six metres
  const float CEIL    = 20.0;                        // the veil's underside
  const float SPEED   = 1.2;
  const float FAR     = 16.0;
  const float NEAR    = 3.0;
  const float ROWS    = 5.0;
  const float RATE    = SPEED * ROWS / (FAR - NEAR); // rows passing a second
  const float REACH   = 60.0;                        // how far ahead a tear is seen
  const vec3  TEAL    = vec3(0.14, 0.92, 0.8);
  const vec3  RED     = vec3(1.0, 0.07, 0.11);
  const vec3  VIOLET  = vec3(0.46, 0.3, 0.95);
  const vec3  PALE    = vec3(0.8, 0.86, 0.95);
  const vec3  HAZE    = vec3(0.05, 0.045, 0.078);
  const vec3  INK     = vec3(0.007, 0.007, 0.011);

  float sq (float x) { return x * x; }

  float seg (vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
  }

  // The veil: a ceiling in perspective, veined, coming on at the walk's pace.
  vec3 veil (vec2 uv, float flash, float strikeX) {
    float up   = max(uv.y - HORIZON, 0.004);
    float zc   = FOCAL * (CEIL - EYE) / up;
    vec2  c    = vec2(uv.x * zc / FOCAL, zc + iTime * SPEED);
    float far  = smoothstep(30.0, 140.0, zc);
    float n1   = mix(vnoise(c * 0.11), 0.5, far);
    float n2   = mix(vnoise(c * 0.31 + 7.0), 0.5, far);
    vec3  col  = mix(vec3(0.06, 0.05, 0.095), vec3(0.014, 0.012, 0.026), 0.6 * n1 + 0.4 * n2);
    float vein = (1.0 - smoothstep(0.0, 0.04, abs(n2 - 0.5))) * (1.0 - far);
    col += VIOLET * vein * (0.07 + 0.5 * flash);
    col += vec3(0.3, 0.25, 0.48) * flash * (0.2 + 0.8 * n1) * exp(-abs(uv.x - strikeX) * 2.2);
    return mix(col, HAZE, exp(-up * 7.0));
  }

  // One arm over the roofs: where its axis is at the fraction s of its height.
  float armAxis (float x0, float ph, float s) {
    return x0 + (0.06 * sin(s * 2.6 + iTime * 0.45 + ph) + 0.025 * sin(s * 6.5 - iTime * 0.7 + ph * 1.7)) * s;
  }

  vec3 arm (vec3 col, vec2 uv, float x0, float h, float w0, float ph, float flash) {
    float s   = (uv.y - HORIZON) / h;
    float sc  = clamp(s, 0.0, 1.0);
    float w   = w0 * (1.0 - 0.86 * sc);
    float dx  = uv.x - armAxis(x0, ph, sc);
    float d   = length(vec2(dx, max(s - 1.0, 0.0) * h));
    float rib = 0.55 + 0.45 * sin(sc * h * 260.0 - iTime * 0.6);
    float rim = smoothstep(0.3, 1.0, -dx / w);       // the side the tears light
    vec3  ink = INK + (VIOLET * (0.07 + 0.6 * flash) + PALE * 0.04) * rim * rib;
    return mix(col, ink, 1.0 - smoothstep(w - 0.003, w + 0.003, d));
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
    uv   += uPointer * 0.06;
    uv.y += 0.004 * sin(iTime * 4.2);                // the tread

    // A strike somewhere over the city, most cycles.
    float cyc    = iTime * 0.19;
    float since  = fract(cyc);
    float strike = step(0.3, hash21(vec2(floor(cyc), 3.0)));
    float flash  = strike * exp(-since * 9.0) * (0.6 + 0.4 * sin(since * 80.0));
    float boltX  = (hash21(vec2(floor(cyc), 9.0)) - 0.5) * 1.1;

    vec3 col = veil(uv, flash, boltX);
    col += vec3(0.75, 0.7, 1.0) * strike * exp(-since * 30.0)
         * exp(-abs(uv.x - boltX - 0.09 * (vnoise(vec2(uv.y * 13.0, floor(cyc) * 7.0)) - 0.5)) * 260.0);

    // What light there is, behind what stands at the end of the road.
    col += vec3(0.11, 0.105, 0.15) * exp(-length((uv - vec2(0.0, HORIZON + 0.1)) * vec2(1.6, 2.4)) * 2.6);

    // The mourner. Its legs first: two a side, a thigh up to a knee and a shin
    // down to the horizon.
    vec2  hc   = vec2(0.015 * sin(iTime * 0.21), 0.22 + 0.008 * sin(iTime * 0.33));
    vec2  q    = uv - hc;
    vec3  dim  = mix(INK, HAZE, 0.42);
    vec2  ql   = vec2(abs(q.x), q.y);
    float gait = 0.012 * sin(iTime * 0.6 + sign(q.x) * 1.4);
    float foot = HORIZON - hc.y;
    float leg  = min(
      min(seg(ql, vec2(0.15, 0.06), vec2(0.34, 0.17 + gait)), seg(ql, vec2(0.34, 0.17 + gait), vec2(0.4, foot))),
      min(seg(ql, vec2(0.17, 0.0), vec2(0.48, 0.1 - gait)), seg(ql, vec2(0.48, 0.1 - gait), vec2(0.6, foot))));
    col = mix(col, dim, 1.0 - smoothstep(0.006, 0.01, leg));

    // What hangs from it: seven cords from the underside of the arch.
    float ti   = clamp(floor(q.x / 0.05 + 0.5), -3.0, 3.0);
    float tx   = ti * 0.05;
    float ty   = -0.09 + sqrt(max(0.0361 - tx * tx, 0.0));
    float tl   = 0.2 + 0.13 * hash21(vec2(ti, 4.0));
    float hang = clamp((ty - q.y) / tl, 0.0, 1.0);
    float tdx  = q.x - tx - 0.014 * sin(q.y * 24.0 + iTime * 0.8 + ti * 2.1) * hang;
    float tw   = 0.007 * (1.0 - hang) + 0.002;
    col = mix(col, dim, (1.0 - smoothstep(tw, tw + 0.003, abs(tdx))) * step(q.y, ty + 0.01) * step(ty - tl, q.y));

    // Its head: a crescent of bone, horns down, rotten at the lip, nine eyes.
    float outer = length(q) - 0.2;
    float inner = length(q + vec2(0.0, 0.09)) - 0.19;
    float head  = (1.0 - smoothstep(-0.003, 0.003, outer)) * smoothstep(-0.003, 0.003, inner);
    float plate = abs(fract(atan(q.x, q.y + 0.09) * 2.4) - 0.5);
    vec3  bone  = (vec3(0.4, 0.43, 0.47) + vec3(0.3, 0.26, 0.5) * flash)
                * (0.3 + 0.7 * smoothstep(-0.08, 0.2, q.y))
                * (0.55 + 0.45 * smoothstep(0.0, 0.07, plate))
                * smoothstep(0.0, 0.045, inner);
    vec3  halo  = vec3(0.0);
    for (int i = 0; i < 9; i++) {
      float fi  = float(i) - 4.0;
      float a   = fi * 0.3;
      vec2  e   = q - vec2(0.195 * sin(a), -0.045 + 0.195 * cos(a));
      float r   = 0.02 - 0.0017 * abs(fi);
      float d   = length(e);
      float lid = smoothstep(0.01, 0.05, abs(fract(iTime * 0.09 + fi * 0.37) - 0.5));
      bone *= smoothstep(r * 0.9, r * 1.5, d);
      bone += TEAL * lid * (1.0 - smoothstep(r * 0.45, r * 0.85, d)) * smoothstep(0.001, 0.0035, abs(e.x));
      halo += TEAL * lid * exp(-d * d / (r * r * 5.0)) * 0.12;
    }
    col = mix(col, mix(bone, HAZE, 0.12), head) + halo * head;

    // The arms over the far roofs; the third carries an eye.
    col = arm(col, uv, -0.45, 0.52, 0.05, 0.0, flash);
    col = arm(col, uv, -0.29, 0.3, 0.03, 2.1, flash);
    col = arm(col, uv, 0.31, 0.37, 0.036, 4.0, flash);
    col = arm(col, uv, 0.48, 0.55, 0.055, 5.5, flash);

    vec2  ep = uv - vec2(armAxis(0.31, 4.0, 1.0), HORIZON + 0.37);
    float eb = length(ep);
    col  = mix(col, INK * 1.6, 1.0 - smoothstep(0.03, 0.034, eb));
    col += TEAL * (1.0 - smoothstep(0.013, 0.018, length(ep + 0.004))) * smoothstep(0.0015, 0.004, abs(ep.x + 0.004));
    col += TEAL * 0.1 * exp(-eb * eb * 500.0);

    // The far city, what is left of it.
    float fx = uv.x * 26.0;
    float fh = 0.012 + 0.09 * hash21(vec2(floor(fx), 5.0)) * hash21(vec2(floor(fx * 0.37), 8.0));
    col = mix(col, mix(INK, HAZE, 0.6), 1.0 - smoothstep(0.0, 0.004, uv.y - HORIZON - fh));

    // The floor: wet and black, it mirrors the end of the road, and the two red
    // strips run out to it.
    if (uv.y < HORIZON) {
      float fy    = HORIZON - uv.y;
      float depth = FOCAL * EYE / fy;
      float lat   = uv.x * depth / FOCAL;
      float run   = depth + iTime * SPEED;
      float px    = depth * 0.004;                   // a pixel's width out there
      float wet   = 0.55 + 0.9 * vnoise(vec2(lat * 2.6, run * 1.1));
      float goo   = 1.0 - smoothstep(0.0, 0.06, abs(vnoise(vec2(lat * 1.1, run * 0.45)) - 0.5));
      col = INK * 0.6 + HAZE * wet * (0.6 + 2.6 * exp(-abs(uv.x) * 4.0)) * exp(-fy * 4.0);
      col += PALE * 0.07 * goo * exp(-fy * 3.5);

      float edge = abs(abs(lat) - 1.2);
      float dash = mix(step(0.22, fract(run * 0.28)), 0.78, clamp(depth / 14.0, 0.0, 1.0));
      col += RED * dash * (1.0 - smoothstep(0.03 + px * 0.5, 0.05 + px * 1.5, edge)) / (1.0 + px * 6.0);
      col += RED * (0.35 + 0.65 * dash) * 0.012 / (edge * edge * 5.0 + 0.05) * wet / (1.0 + depth * 0.12);
    }

    // The towers: five rows at even spacing, painted far to near. A row keeps
    // its towers until it has walked out of the frame.
    float cover = 1e3;
    float phase = fract(iTime * RATE);
    float row   = floor(iTime * RATE);
    for (int k = 0; k < 5; k++) {
      float fk    = float(k);
      float zi    = (fk + phase) / ROWS;
      float depth = mix(FAR, NEAR, zi);
      float wx    = uv.x * depth / FOCAL;
      float wy    = EYE + (uv.y - HORIZON) * depth / FOCAL;
      float ax    = abs(wx) - 3.2;
      if (ax < 0.0 || wy < 0.0) continue;

      float cell = ax / 2.6;
      float id   = floor(cell);
      vec2  key  = vec2((id + 40.0) * sign(wx), row - fk);
      float lean = (hash21(key + 31.7) - 0.5) * 0.34;
      float lx   = (fract(cell) - 0.5) * 2.6 - lean * wy;
      float hw   = 0.75 + 0.4 * hash21(key);
      float top  = 1.2 + 2.4 * hash21(key + 17.3) + 0.6 * id;
      float soft = 0.003 * depth;
      float m    = (1.0 - smoothstep(hw - soft, hw + soft, abs(lx)))
                 * (1.0 - smoothstep(top - soft, top + soft, wy + lean * lx))
                 * smoothstep(0.0, 0.2, zi);

      float fog  = smoothstep(1.0, FAR, depth);
      vec3  wall = mix(INK, HAZE, 0.75 * fog);
      vec2  w    = vec2(lx / 0.3, wy / 0.44);
      vec2  wf   = fract(w);
      float pane = step(0.28, wf.x) * step(wf.x, 0.72) * step(0.3, wf.y) * step(wf.y, 0.74) * step(1.1, wy);
      float lit  = step(0.87, hash21(floor(w) + key * 7.0));
      float red  = step(0.97, hash21(floor(w) + key * 3.0));
      wall += mix(TEAL, RED, red) * pane * lit * (1.0 - fog) * 0.55;
      wall += RED * 0.8 * (1.0 - smoothstep(0.02, 0.045, abs(wy - 0.8))) * step(id, 0.5) * step(0.4, hash21(key + 5.1)) * (1.0 - 0.6 * fog);

      col = mix(col, wall, m);
      if (m > 0.5) cover = depth;
    }

    // The shafts: five tears in the veil, each with the light that falls through
    // it and the pool that light leaves on the floor.
    for (int i = 0; i < 5; i++) {
      float fi   = float(i);
      float lap  = (fi * 0.2 * REACH - iTime * SPEED) / REACH;
      float z    = 2.0 + fract(lap) * REACH;
      float rn   = hash21(vec2(fi, floor(lap)));
      float x    = (3.0 + 8.0 * rn) * (mod(fi, 2.0) * 2.0 - 1.0);
      vec2  a    = vec2(FOCAL * x / z, HORIZON + FOCAL * (CEIL - EYE) / z);
      vec2  b    = vec2(FOCAL * (x + 0.3 * CEIL) / z, HORIZON - FOCAL * EYE / z);
      float w    = FOCAL * 1.1 / z;
      float seen = (1.0 - smoothstep(0.75 * REACH, REACH, z)) * smoothstep(2.0, 5.0, z) * step(z, cover);
      float near = 1.0 - smoothstep(10.0, 50.0, z);
      float d    = seg(uv, a, b);
      float fibre = 0.55 + 0.9 * vnoise(vec2((uv.x - a.x) / w * 2.4 + fi * 13.0, iTime * 0.25));

      col += PALE * 0.22 * seen * (0.35 + 0.65 * near) * fibre * exp(-d * d / (w * w)) * smoothstep(b.y - 0.004, b.y + 0.012, uv.y);
      col += PALE * 1.1 * seen * (1.0 - smoothstep(30.0, 45.0, z))
           * exp(-sq((uv.x - a.x) / (3.0 * w)) - sq((uv.y - a.y) / max(0.6 * w * (CEIL - EYE) / z, 0.003)));
      col += PALE * 0.3 * seen * step(uv.y, HORIZON)
           * exp(-sq((uv.x - b.x) / (1.5 * w)) - sq((uv.y - b.y) / max(1.3 * w * EYE / z, 0.003)));
    }

    // Ash, coming down.
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      vec2  g  = uv * (4.0 + fi * 2.2) + vec2(iTime * (0.05 + 0.02 * fi) + fi * 3.1, iTime * (0.11 + 0.03 * fi));
      float rn = hash21(floor(g) + fi * 13.0);
      if (rn < 0.72) continue;
      col += PALE * 0.09 * (1.0 - smoothstep(0.0, 0.1, length(fract(g) - 0.5 + (rn - 0.86) * 1.5))) / (1.0 + fi * 0.4);
    }

    // A shoulder: the dark lifted to where a tube can show it, the lamps held.
    col  = 1.0 - exp(-col * 1.7);
    col *= postVignette(uv, 0.42, 1.12, 0.6);
    col += postGrain(gl_FragCoord.xy, iTime, 0.03);
    gl_FragColor = vec4(col, 1.0);
  }
`

// perf: one full-screen draw in the index's shared context; no march and no
// texture, a few dozen arithmetic taps a pixel (5 tower rows, 5 shafts, 9 eyes,
// 5 ash layers, about 20 hashes); no memory beyond the program.
