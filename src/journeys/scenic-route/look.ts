// The scenic route's finishing, as the shared film takes it (docs/pipeline.md).
//
// What its own composite pass used to do is split. The film does the generic
// part: bloom, the exposure the sky asks for, ACES, the grade (teal in the
// shadows, warmth in the highlights, a gentle S, a touch more colour), the
// vignette and the grain. The scene stays 8-bit, as this road was always graded
// (an HDR scene would burn every sun, sky and lamp far past what was tuned).
// What is this road's stays here, one scene effect on the picture, before
// exposure: the drops on the windscreen (rain from the
// second lap, the waterfall's spray), the speed blur of the fall (with the
// little chromatic fringe it replaces), shafts of sun dragged out of the bright
// parts of the picture toward the sun's place on screen with a string of flare
// ghosts and a halo, the red shafts the road's cracks leak, the rain streaks in
// the air, and the storm's grey and its lightning.
//
// The cockpit is drawn into the scene after the world over a fresh depth buffer,
// so wherever the scene's depth is short of the far plane there is dashboard:
// the effect leaves those pixels alone, as the old order did by drawing the
// cockpit after the composite. The dashboard was never gamma encoded either
// (it came out of ACES straight into the 8-bit buffer, which is why it is as
// dark as it is), so a last display effect takes the encode back off it.

import { clamp } from '𐕣/math/scalar'
import type { FrameUniforms } from '𐕣/gl/uniforms'
import type { EffectSpec } from '𐕣/journey/render'
import { getRoute } from './course'
import type { ScenicView } from './kinematics'
import { buildFalls } from './maw'
import { aimView, createView } from './scene/camera'
import { chunk } from '𐕣/glsl/chunk'
import { POST_LUMA } from '𐕣/glsl/post'
import { program } from '𐕣/glsl/program'


/** Linear exposure at 0 EV. */
const EXPOSURE_BASE = 0.9

/**
 * How far past the picture's edge the sun still streams in, as a fraction of the
 * frame: the lens fades its shafts, flare and halo out over this margin (the
 * `onScreen` term of the shader, which is exactly zero beyond it).
 */
const SUN_FADE = 0.35

const view = createView()

/** Where the waterfall's curtain is, once: the spray soaks the glass near it. */
let fallsCentre: { x: number; y: number; z: number } | null = null

/** The dashboard as it has always been shown: tone mapped, not gamma encoded. */
export const scenicDashboard: EffectSpec = {
  name:     'scenic dashboard',
  stage:    'display',
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('scenic-route/scenic dashboard', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uSceneDepth;
out vec4 fragColor;
void main () {
  vec3 col = texture(uScene, vUv).rgb;
  if (texture(uSceneDepth, vUv).r < 0.9999)
    col = pow(max(col, 0.0), vec3(2.2));
  fragColor = vec4(col, 1.0);
}
`),
    ],
  }),
}

/** Drops, speed blur, sun shafts and flare, red shafts, rain and storm, on the HDR scene. */
export const scenicLens: EffectSpec<ScenicView> = {
  name:     'scenic lens',
  stage:    'scene',
  uniforms: lensUniforms,
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('scenic-route/scenic lens', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uSceneDepth;
uniform vec2  iResolution;
uniform float iTime;
uniform float uSpeedBlur;  // 0..1
uniform float uRedRays;    // 0 until the second lap, then more every lap
uniform vec3  uSun;        // the sun on screen: uv, visibility
uniform float uRain;       // 0..1 rain outdoors (from the second lap)
uniform float uStorm;      // 0..1 the third lap's storm, outdoors
uniform float uSplash;     // 0..1 the waterfall's spray on the glass
out vec4 fragColor;

float grainHash (vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}

// What the old bloom held: the brightest of the picture, softened. Four taps,
// each a bilinear box, make a soft square of it.
vec3 glow (vec2 uv) {
  vec2 o = 3.0 / iResolution;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 d = vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0);
    vec3 c = texture(uScene, uv + d * o).rgb;
    float l = postLuma(c);
    sum += c * max(l - 0.82, 0.0) / max(l, 1e-4);
  }
  return sum * 0.25;
}

// Drops on the windscreen: two layers of cells, some holding a drop, each
// drop sliding down at its own pace and bending what is behind it.
vec2 dropOffset (vec2 uv, float wet, float t) {
  float aspect = iResolution.x / iResolution.y;
  vec2 off = vec2(0.0);
  for (int l = 0; l < 2; l++) {
    float fl = float(l);
    float size = fl == 0.0 ? 0.05 : 0.028;
    vec2 g = uv * vec2(aspect, 1.0) / size + vec2(fl * 17.0, 0.0);
    vec2 id = floor(g);
    float h = grainHash(id + fl * 31.0);
    if (h > wet * 0.75) continue;
    float slide = fract(t * (0.05 + 0.25 * h) + h * 7.0);
    vec2 centre = vec2(0.3 + 0.4 * grainHash(id + 3.0), 0.85 - slide * 0.7);
    vec2 d = (fract(g) - centre) * vec2(1.0, 0.8);
    float r = 0.18 + 0.12 * h;
    float m = smoothstep(r, r * 0.6, length(d));
    off += d * m * size * 1.4;
  }
  return off;
}

void main () {
  // The dashboard is not behind the glass.
  if (texture(uSceneDepth, vUv).r < 0.9999) {
    fragColor = vec4(texture(uScene, vUv).rgb, 1.0);
    return;
  }

  float aspect = iResolution.x / iResolution.y;
  vec2 uv = vUv;
  float wet = max(uRain, uSplash);
  if (wet > 0.001)
    uv += dropOffset(vUv, wet, iTime);
  vec2 c = uv - 0.5;
  vec3 col;
  if (uSpeedBlur > 0.001) {
    // Radial blur toward the centre: eight taps along the ray, weighted in.
    col = vec3(0.0);
    float total = 0.0;
    for (int i = 0; i < 8; i++) {
      float t = float(i) / 7.0;
      float wgt = 1.0 - t * 0.6;
      col += texture(uScene, uv - c * t * uSpeedBlur * 0.35).rgb * wgt;
      total += wgt;
    }
    col /= total;
  }
  else {
    // A little chromatic fringe, growing toward the corners.
    vec2 ca = c * dot(c, c) * 0.012;
    col = vec3(texture(uScene, uv + ca).r, texture(uScene, uv).g, texture(uScene, uv - ca).b);
  }

  if (uSun.z > 0.001) {
    // How much sun gets through: the glow at the sun's own place on screen,
    // so a tower, a crown or the A-pillar in front of it shuts it all off.
    vec2 su = clamp(uSun.xy, 0.0, 1.0);
    float open = dot(glow(su), vec3(0.3333));
    float onScreen = 1.0 - smoothstep(0.0, ${SUN_FADE}, max(max(-uSun.x, uSun.x - 1.0), max(-uSun.y, uSun.y - 1.0)));
    float sunAmt = uSun.z * onScreen;

    // Shafts: the glow dragged toward the sun, so only what is bright and
    // unblocked streams; everything in front of the sky cuts a shadow in it.
    vec2 d = uv - uSun.xy;
    vec3 shafts = vec3(0.0);
    float jit = grainHash(uv * 731.0 + iTime) * 0.04;
    for (int i = 0; i < 24; i++) {
      float t = (float(i) + jit * 24.0) / 24.0;
      shafts += glow(uv - d * t * 0.85) * (1.0 - t);
    }
    shafts /= 24.0;
    float near = exp(-length(d * vec2(aspect, 1.0)) * 1.6);
    col += shafts * vec3(1.0, 0.82, 0.58) * 1.6 * sunAmt * near;

    // Ghosts: discs strung from the sun through the centre, each its own tint.
    float flare = clamp(open * 1.5, 0.0, 1.0) * sunAmt;
    if (flare > 0.002) {
      vec2 axis = vec2(0.5) - uSun.xy;
      for (int k = 0; k < 5; k++) {
        float fk = float(k);
        float at = fk == 0.0 ? 0.55 : fk == 1.0 ? 0.9 : fk == 2.0 ? 1.25 : fk == 3.0 ? 1.6 : 2.1;
        float rad = fk == 0.0 ? 0.03 : fk == 1.0 ? 0.07 : fk == 2.0 ? 0.045 : fk == 3.0 ? 0.11 : 0.06;
        vec3 tint = fk == 0.0 ? vec3(1.0, 0.6, 0.3) : fk == 1.0 ? vec3(0.3, 0.8, 0.6) : fk == 2.0 ? vec3(0.8, 0.4, 0.9) : fk == 3.0 ? vec3(0.3, 0.5, 1.0) : vec3(1.0, 0.8, 0.4);
        vec2 g = uSun.xy + axis * at;
        float r = length((uv - g) * vec2(aspect, 1.0));
        float disc = smoothstep(rad, rad * 0.7, r) * (0.6 + 0.4 * smoothstep(rad * 0.4, rad, r));
        col += tint * disc * 0.05 * flare;
      }
      // The sun's own starburst and halo ring.
      vec2 sd = (uv - uSun.xy) * vec2(aspect, 1.0);
      float rr = (length(sd) - 0.22) * 30.0;
      float ring = exp(-rr * rr);
      col += vec3(0.6, 0.7, 1.0) * ring * 0.04 * flare;
    }
  }

  // Red light shafts: the glow the road's cracks leak, dragged up the frame
  // from a point under it, keeping only what is red. From the second lap.
  if (uRedRays > 0.001) {
    vec2 dir = uv - vec2(0.5, -0.15);
    float acc = 0.0;
    for (int i = 0; i < 16; i++) {
      float t = float(i) / 16.0;
      vec3 b = glow(uv - dir * t * 0.5);
      acc += max(b.r - max(b.g, b.b) * 1.3, 0.0) * (1.0 - t);
    }
    float flick = 0.85 + 0.15 * sin(iTime * 2.3 + uv.x * 9.0);
    col += vec3(1.0, 0.07, 0.02) * acc / 16.0 * uRedRays * 18.0 * flick;
  }
  // Rain: thin slanting streaks in the air, catching what light there is.
  if (uRain > 0.001) {
    vec2 rq = vec2(vUv.x * aspect * 90.0 + vUv.y * 14.0, vUv.y * 2.0 + iTime * 9.0);
    float rh = grainHash(vec2(floor(rq.x), 3.0));
    float line = 1.0 - smoothstep(0.0, 0.12, abs(fract(rq.x) - 0.5));
    float seg = smoothstep(0.86, 1.0, fract(rq.y * (0.3 + rh * 0.4) + rh * 13.0));
    col += vec3(0.5, 0.55, 0.6) * line * seg * step(0.45, rh) * uRain * 0.12;
  }
  // The storm: the light goes grey and flat, and lightning whites it out in
  // a double flicker every few seconds.
  if (uStorm > 0.001) {
    float l = postLuma(col);
    col = mix(col, vec3(l) * vec3(0.85, 0.9, 1.0), 0.45 * uStorm) * (1.0 - 0.3 * uStorm);
    float k = floor(iTime / 3.7);
    float ph = iTime - k * 3.7;
    float bolt = step(0.55, grainHash(vec2(k, 9.0))) * exp(-ph * 5.0) * (0.55 + 0.45 * sin(ph * 70.0));
    col = col * (1.0 + bolt * 2.5 * uStorm) + vec3(0.6, 0.65, 0.8) * bolt * 0.35 * uStorm;
  }
  fragColor = vec4(col, 1.0);
}
`, [ POST_LUMA ]),
    ],
  }),
}

/** The picture's grade: the sky's exposure, the road's teal and warmth. */
export function scenicLook ({ state }: FrameUniforms<ScenicView>) {
  return {
    exposure:   EXPOSURE_BASE * Math.pow(2, state.env[0]),
    tone:       'aces' as const,
    contrast:   0.22,
    saturation: 1.08,
    lift:       [ -0.007, 0.0025, 0.011 ] as const,
    gain:       [ 1.02, 1, 0.97 ] as const,
    gamma:      [ 2.2, 2.2, 2.2 ] as const,
    bloom:      { threshold: 0.9, strength: 0.55, radius: 1 },
    vignette:   0.2,
    grain:      0.033,
  }
}

/** The lens's inputs: where the sun is on the screen, and how wet, how fast, how late in the lap. */
function lensUniforms (frame: FrameUniforms<ScenicView>, width: number, height: number) {
  const { state, pointer }         = frame
  const { camPos, ride, sun, env } = state
  const { viewProj }               = aimView(view, state, pointer, width / Math.max(1, height))
  fallsCentre ??= buildFalls(getRoute()).centre

  // Where the sun is on the screen, for the shafts and the flare: zero
  // visibility behind the camera, under the horizon, or with no sky.
  const sunX   = camPos[0] + sun[0] * 1000
  const sunY   = camPos[1] + sun[1] * 1000
  const sunZ   = camPos[2] + sun[2] * 1000
  const sunW   = viewProj[3] * sunX + viewProj[7] * sunY + viewProj[11] * sunZ + viewProj[15]
  const sunCx  = viewProj[0] * sunX + viewProj[4] * sunY + viewProj[8] * sunZ + viewProj[12]
  const sunCy  = viewProj[1] * sunX + viewProj[5] * sunY + viewProj[9] * sunZ + viewProj[13]
  const sunVis = sunW > 0 ? env[1] * clamp((sun[1] + 0.03) / 0.08, 0, 1) : 0
  const sunU   = sunCx / sunW * 0.5 + 0.5
  const sunV   = sunCy / sunW * 0.5 + 0.5
  const sunOff = sunW > 0 ? Math.max(-sunU, sunU - 1, -sunV, sunV - 1) : Infinity
  const sunOn  = sunW > 0 && sunOff < SUN_FADE

  // Spray off the waterfall: the windscreen is soaked from a little before
  // the curtain to well after it.
  const fallsD = Math.hypot(camPos[0] - fallsCentre.x, camPos[1] - fallsCentre.y, camPos[2] - fallsCentre.z)

  // Weather by lap: rain from the second, a storm on the third, outdoors only
  // (the spray is wet everywhere). The road's red, as shafts in the air:
  // nothing on the first lap, then more every lap.
  const lap = state.lapF
  return {
    // Past the fade the sun contributes nothing, so it is handed over as no sun:
    // the shader's branch on `uSun.z` skips the streak (24 glow samples of four
    // taps each, a pixel at a time) and the picture is the same.
    uSun:       sunOn ? [ sunU, sunV, sunVis ] : [ 0, 0, 0 ],
    // The speed blur bites only past what the road ever reaches.
    uSpeedBlur: clamp((ride[0] - 36) / 24, 0, 1),
    uRain:      clamp((lap - 0.75) * 2, 0, 1) * env[1],
    uStorm:     clamp((lap - 1.75) * 2, 0, 1) * env[1],
    uSplash:    1 - clamp((fallsD - 4) / 40, 0, 1),
    uRedRays:   clamp((lap - 0.8) / 0.5, 0, 1) * (1 + Math.min(2, Math.max(0, lap - 1))),
  }
}
