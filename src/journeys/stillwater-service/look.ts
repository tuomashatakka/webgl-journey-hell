// The stillwater service's finishing, as the shared film takes it (docs/pipeline.md).
//
// The film does what a camera's exposure and print do: bloom, exposure, ACES,
// colour drained toward a cold blue-grey with the blacks a little milky, the
// display encode. The rest is the lens and the sensor, and stays here as
// effects, in the order the light meets them:
//
//   lens      (scene)    on the HDR picture, before exposure: the shutter's
//                        motion blur, the lens that bends and fringes (the warp
//                        much more), the warp's ghost.
//   sensor    (display)  on the film's picture: noise in the picture, heavier
//                        in the shadows.
//
// The corners are the film's vignette, after the encode, in fractions of the
// frame: the old multiplier `1 - smoothstep(0.12, 0.6, r^2) * s` raised to
// 1/2.2 after the encode is, to within half a percent of the light, the film's
// `1 - smoothstep(0.39, 0.8, r) * (1 - (1 - s)^(1/2.2))`.

import type { EffectSpec } from '𑁦/journey/render'
import type { FrameUniforms } from '𑁦/gl/uniforms'
import { exposureAt, rideAt } from './camera'
import { CLIP } from './depthShaders'
import { chunk } from '𑁦/glsl/chunk'
import { POST_LUMA } from '𑁦/glsl/post'
import { program } from '𑁦/glsl/program'


/** Motion blur over the shutter, the lens, the warp's ghost: on the HDR scene. */
export const stillwaterLens: EffectSpec = {
  name:     'stillwater lens',
  stage:    'scene',
  uniforms: lensUniforms,
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('stillwater-service/stillwater lens', /* glsl */`precision highp int;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uSceneDepth;
uniform vec2 iResolution;
uniform float uWarp;
uniform float uClock;
uniform float uShutter;
uniform vec4 uInverse0;
uniform vec4 uInverse1;
uniform vec4 uInverse2;
uniform vec4 uInverse3;
uniform vec4 uPrevious0;
uniform vec4 uPrevious1;
uniform vec4 uPrevious2;
uniform vec4 uPrevious3;
uniform vec3 uEye;
uniform vec3 uCamForward;
out vec4 fragColor;

vec3 tap (vec2 uv) {
  vec3 c = texture(uScene, uv).rgb;
  if (any(isnan(c)) || any(isinf(c)))
    c = vec3(0.0);
  return clamp(c, vec3(0.0), vec3(64.0));
}

float linearDepth (float z) {
  float n = ${CLIP.near.toFixed(4)};
  float f = ${CLIP.far.toFixed(1)};
  return 2.0 * n * f / (f + n - (z * 2.0 - 1.0) * (f - n));
}

/** How far this pixel's point has crossed the frame during the shutter, in uv. */
vec2 travel (vec2 uv) {
  mat4 inverse = mat4(uInverse0, uInverse1, uInverse2, uInverse3);
  mat4 previous = mat4(uPrevious0, uPrevious1, uPrevious2, uPrevious3);
  vec4 far = inverse * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(far.xyz / far.w - uEye);
  float z = texture(uSceneDepth, uv).r;
  float d = z < 1.0 ? linearDepth(z) : 0.0;
  vec3 world = uEye + dir * (d > 0.0 ? d / max(dot(dir, uCamForward), 1e-3) : 1e4);
  vec4 before = previous * vec4(world, 1.0);
  if (before.w <= 1e-4)
    return vec2(0.0);
  vec2 v = uv - (before.xy / before.w * 0.5 + 0.5);
  float len = length(v);
  return len > 0.04 ? v * (0.04 / len) : v;
}

void main () {
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  float r2 = dot(c, c);
  float w = uWarp;
  float k = 0.03 + w * 0.22 * (1.0 + 0.5 * sin(uClock * 0.31));
  vec2 bent = 0.5 + c * (1.0 + k * r2) / (1.0 + k * 0.5);
  vec2 split = c * (0.0016 + w * 0.012) * (1.0 + r2 * 4.0);
  vec2 v = uShutter > 0.5 ? travel(uv) : vec2(0.0);
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 color = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec2 at = bent + v * ((float(i) + ign) / 6.0 - 0.5);
    color += vec3(tap(at + split).r, tap(at).g, tap(at - split).b);
  }
  color /= 6.0;
  vec2 ghost = vec2(sin(uClock * 0.23), cos(uClock * 0.17)) * 0.035 * w;
  color = mix(color, tap(bent + ghost) * vec3(0.9, 1.0, 1.08), clamp(w * 0.32, 0.0, 0.45));
  fragColor = vec4(color, 1.0);
}
`),
    ],
  }),
}

/** The sensor's noise, on the finished picture. */
export const stillwaterSensor: EffectSpec = {
  name:     'stillwater sensor',
  stage:    'display',
  uniforms: sensorUniforms,
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('stillwater-service/stillwater sensor', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform float uClock;
out vec4 fragColor;

void main () {
  vec3 shown = texture(uScene, vUv).rgb;
  // The sensor: noise in the picture, not on it, heavier in the shadows, a
  // little colour in it.
  vec2 cell = gl_FragCoord.xy + fract(uClock * 7.31) * 113.0;
  float n1 = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  float n2 = fract(sin(dot(cell, vec2(39.3468, 11.135))) * 24634.6345);
  float n3 = fract(sin(dot(cell, vec2(73.156, 52.235))) * 13579.2468);
  float amount = 0.012 + 0.035 * (1.0 - smoothstep(0.0, 0.6, postLuma(shown)));
  shown += ((n1 + n2 - 1.0) + vec3(-0.15, 0.0, 0.15) * (n3 - 0.5)) * amount;
  fragColor = vec4(shown, 1.0);
}
`, [ POST_LUMA ]),
    ],
  }),
}

/** The grade the print gives: colour drained, blacks milky, a cold cast. */
export function stillwaterLook (frame: FrameUniforms) {
  const { now, cue } = rideAt(frame)
  return {
    exposure:   exposureAt(now.pose),
    tone:       'aces' as const,
    saturation: 0.72,
    lift:       [ 0.01, 0.014, 0.016 ] as const,
    gain:       [ 0.92 * 0.94, 0.99 * 0.94, 0.94 ] as const,
    gamma:      [ 2.2, 2.2, 2.2 ] as const,
    bloom:      { threshold: 1.4, strength: 0.42, radius: 1 },

    // The corners close in, harder in the warp, on the picture as shown.
    vignette:            1 - Math.pow(1 - (0.36 + 0.25 * cue.warp), 1 / 2.2),
    vignetteAfterEncode: true,
    vignetteInner:       0.39,
    vignetteOuter:       0.8,
    vignetteFrame:       true,
  }
}

/** A matrix as four columns, which is how a uniform map carries one. */
function columns (name: string, m: ArrayLike<number>) {
  return {
    [`${name}0`]: [ m[0], m[1], m[2], m[3] ],
    [`${name}1`]: [ m[4], m[5], m[6], m[7] ],
    [`${name}2`]: [ m[8], m[9], m[10], m[11] ],
    [`${name}3`]: [ m[12], m[13], m[14], m[15] ],
  }
}

/** The camera as the lens needs it: now and as the shutter opened, the clock, the warp. */
function lensUniforms (frame: FrameUniforms, width: number, height: number) {
  const { now, before, cue, clock } = rideAt(frame, { width, height })
  const { forward }                 = now.pose
  const fl                          = Math.hypot(...forward) || 1
  return {
    ...columns('uInverse', now.invViewProj),
    ...columns('uPrevious', before.viewProj),
    uEye:        [ ...now.pose.eye ],
    uCamForward: [ forward[0] / fl, forward[1] / fl, forward[2] / fl ],
    uWarp:       cue.warp,
    uClock:      clock,
    // No motion blur on the low tier, which draws no depth pass of its own.
    uShutter:    frame.quality.tier > 0 ? 1 : 0,
  }
}

/** What the sensor sees of the warp, for the display pass. */
function sensorUniforms (frame: FrameUniforms) {
  return { uClock: rideAt(frame).clock }
}
