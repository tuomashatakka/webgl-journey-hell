// The index's channel for this journey: a small self-driving picture of the run,
// GLSL ES 1.00, reading only iTime, iResolution and uPointer (the index attaches
// no simulation, and tools/glsl-lint.ts holds previews to those). It is not the
// journey's shader on a smaller budget: the deck is projected analytically, the
// rails and posts are lines in screen space, and the city is a row of hashed
// silhouettes, so the whole thing is a few kilobytes.
//
// What it shows: a glass deck, its steel rails and posts, the panes running past
// under the feet (with a pane cracking now and then), a cloud sea far below and
// the city in haze on the horizon, under a dawn sky with the sun low.

import { POST_VIGNETTE } from '𑁦/glsl/post'


export const skybridgesPreviewFrag = `
  precision highp float;
  uniform vec2 iResolution;
  uniform float iTime;
  uniform vec2 uPointer;

  ${POST_VIGNETTE}

  const float EYE    = 1.6;    // the eye, m over the deck
  const float FOCAL  = 1.4;    // screen units at one metre
  const float HALF   = 0.9;    // half the deck's width, m
  const float RAIL   = 1.05;   // the handrail's height, m
  const float PANE   = 1.5;    // a pane's length along the deck, m
  const float POST   = 4.5;    // the posts' spacing, m
  const float SEA    = -40.0;  // the cloud sea, m (the deck is at 0)
  const float SPEED  = 14.0;   // the run, m/s

  float hash (float n) { return fract(sin(n * 127.1) * 43758.5453); }

  float hash2 (vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  float noise (vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  // Steel at the seams and the rails, drawn over whatever is behind them.
  const vec3 steel   = vec3(0.22, 0.26, 0.32);
  const vec3 horizon = vec3(0.86, 0.60, 0.46);

  void main () {
    vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
    // Screen space: the horizon at s.y = 0, the vanishing point at the origin.
    vec2 s = vec2(uv.x * 2.0 + uPointer.x * 0.05, uv.y * 2.0 + 0.25 + uPointer.y * 0.03);

    // Dawn: violet overhead, warm at the horizon, the sun low to the left.
    vec3 col = mix(horizon, vec3(0.26, 0.30, 0.46), smoothstep(0.0, 0.7, s.y));
    vec2 sd  = s - vec2(-0.5, 0.2);
    col += vec3(1.0, 0.92, 0.76) * (smoothstep(0.06, 0.045, length(sd)) + 0.25 * exp(-dot(sd, sd) * 12.0));

    // The city in haze: a row of towers on the horizon, their heights hashed by column.
    float tower = hash(floor((s.x + 2.0) * 12.0) * 1.7 + 3.0) * hash(floor((s.x + 2.0) * 12.0) * 0.3 + 1.0);
    float h     = 0.02 + 0.13 * tower;
    if (s.y > 0.0 && s.y < h)
      col = mix(col, vec3(0.46, 0.42, 0.52), 0.9);

    if (s.y < 0.0) {
      float sy = min(s.y, -0.02);

      // The cloud sea, drifting past below, fading into the haze with distance.
      float zs  = -(EYE - SEA) * FOCAL / sy;
      float cl  = noise(vec2(s.x * zs * 0.08 / FOCAL, (zs + iTime * SPEED) * 0.03));
      vec3 sea  = mix(vec3(0.44, 0.42, 0.48), vec3(0.22, 0.28, 0.38), cl);
      col       = mix(sea, horizon * 0.95, 1.0 - exp(-zs * 0.008));

      // The deck: the glass between the rails, where its lateral position is inside the walkway.
      float zd = -EYE * FOCAL / sy;
      float xd = s.x * zd / FOCAL;
      if (abs(xd) < HALF) {
        float zt   = zd + iTime * SPEED;
        float q    = fract(zt / PANE);
        float seam = min(q, 1.0 - q) * PANE;
        // The seams close up with distance: past about 14 m they are finer than the
        // picture's texels, and the room samples it unmipped, so they would moire.
        float near  = smoothstep(14.0, 6.0, zd);
        float grid  = (1.0 - smoothstep(0.0, 0.02 + zd * 0.01, seam)) * near;
        float bar   = (1.0 - smoothstep(0.0, 0.01 + zd * 0.004, abs(abs(xd) - 0.3))) * near;

        // A pane that has cracked: a dark diagonal across it.
        float crack = step(0.8, hash(floor(zt / PANE))) * near * (1.0 - smoothstep(0.0, 0.03, abs(xd / HALF - (q - 0.5) * 1.2)));

        vec3 glass = mix(col, vec3(0.78, 0.86, 0.92), 0.7);
        glass      = mix(glass, steel, max(grid, bar) * 0.85);
        glass      = mix(glass, vec3(0.16, 0.20, 0.26), crack * 0.8);
        col        = mix(glass, horizon, 1.0 - exp(-zd * 0.01));
      }

      // A post at the deck's edge: the one nearest the depth of this column, if this pixel is on it.
      float zPix = HALF * FOCAL / abs(s.x);
      float zoff = mod(iTime * SPEED, POST);
      float k    = floor((zPix + zoff) / POST + 0.5);
      float zw   = k * POST - zoff;
      if (zw > 1.0) {
        float cx = HALF * FOCAL / zw;
        float top = -(EYE - RAIL) * FOCAL / zw;
        float bot = -EYE * FOCAL / zw;
        float post = step(abs(abs(s.x) - cx), 0.006) * step(bot, s.y) * step(s.y, top);
        col = mix(col, steel, post);
      }
    }

    // The handrail: a line through the vanishing point, the rail's height over the edge.
    float railY = -(EYE - RAIL) * abs(s.x) / HALF;
    col = mix(col, steel, 1.0 - smoothstep(0.006, 0.012, abs(s.y - railY)));

    // Lens: a little vignette, then exposure and a gamma that is close enough for a picture this size.
    // The room adds gain and scanlines on top, and a pale picture blows out under them.
    col *= postVignette(uv, 0.42, 1.12, 0.25);
    gl_FragColor = vec4(sqrt(col * 0.36), 1.0);
  }
`
