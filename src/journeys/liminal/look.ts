// The liminal's post, as the shared pipeline takes it (docs/pipeline.md).
//
// What it used to do in its own pass after an 8-bit scene is split three ways.
// The film does the generic part: the long bloom the rot brings on (a look that
// follows the lap) and the enclosing vignette. What is a property of this
// corridor stays as effects: the fisheye lens, the chromatic split, the
// anamorphic flares and the interference on the HDR picture; then, on the
// film's result, the scanlines, the colour the rot drains toward, the pentagram
// of the endless fall and the fades between laps.

import { HASH12 } from '𑁦/glsl/hash'
import { INTERFERENCE } from '𑁦/glsl/interference'
import { clamp, smoothstep } from '𑁦/math/scalar'
import { scalar } from '𑁦/gl/uniforms'
import type { FrameUniforms } from '𑁦/gl/uniforms'
import type { EffectSpec } from '𑁦/journey/render'
import { chunk } from '𑁦/glsl/chunk'
import { program } from '𑁦/glsl/program'


/**
 * The lens: intense barrel distortion, a chromatic split that widens toward the
 * edges, anamorphic oxblood flares, and the interference of the rot and of
 * sector 666 (the tear, the red flash, the jolt).
 */
export const liminalLens: EffectSpec = {
  name:     'liminal lens',
  stage:    'scene',
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('liminal/liminal lens:0', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform float iTime;
uniform float uPlayerZ;
out vec4 fragColor;

`),
      HASH12,
      INTERFERENCE,
      chunk('liminal/liminal lens:1', /* glsl */`
// Whether the walk is in sector 666 (and in its fall): mirrors getSegmentData in glsl/core.ts.
void sector666 (float z, out bool is666, out bool isFall) {
  float lz = mod(z, 500.0);
  float local666 = lz - 360.0;
  is666 = z >= 2000.0 || (lz >= 360.0 && z >= 500.0);
  isFall = z >= 2000.0 || (is666 && local666 >= 30.0 && local666 < 120.0);
}

void main () {
  float t = mod(iTime, 3600.0);
  vec2 dist = vUv - 0.5;

  // Intense barrel distortion, and a split that is reduced toward the centre.
  float r2 = dot(dist, dist);
  vec2 uvDistorted = vUv + dist * r2 * 0.42;
  vec2 chromAbOffset = dist * (r2 + 0.02) * 0.12;

  bool is666, isFall;
  sector666(uPlayerZ, is666, isFall);

  float decayFactor = clamp(floor(uPlayerZ / 500.0) * 0.15, 0.0, 0.9);
  // As the journey stops in the abyss, calm the post toward the still reference look.
  float calm = smoothstep(2000.0, 2300.0, uPlayerZ);
  chromAbOffset *= (1.0 - calm * 0.6);

  if (is666 && !isFall) {
    uvDistorted += interferenceJolt(t);
    chromAbOffset *= 2.2;
  }

  float glitchStrength = (decayFactor * 0.22 + (is666 ? 0.45 : 0.0)) * (1.0 - calm * 0.9);
  if (glitchStrength > 0.05)
    uvDistorted.x += interferenceTear(uvDistorted.y, t, glitchStrength);

  vec3 col = vec3(0.0);
  col.r += texture(uScene, uvDistorted - chromAbOffset).r;
  col.g += texture(uScene, uvDistorted).g;
  col.b += texture(uScene, uvDistorted + chromAbOffset).b;

  // Horizontal anamorphic flares. Twelve taps for a term that is exactly zero
  // until the decay starts: skipped then, so the first loop's post is three samples.
  float flarePower = (decayFactor * 0.35 + (is666 ? 0.45 : 0.0)) * (1.0 - calm * 0.9);
  vec3 flare = vec3(0.0);
  if (flarePower > 0.0)
  for (int i = 1; i <= 6; i++) {
    float flOffset = float(i) * 0.022;
    vec3 tapL = texture(uScene, uvDistorted - vec2(flOffset, 0.0)).rgb;
    vec3 tapR = texture(uScene, uvDistorted + vec2(flOffset, 0.0)).rgb;
    flare += max(tapL - 0.28, 0.0);
    flare += max(tapR - 0.28, 0.0);
  }
  col += flare * flarePower * vec3(1.0, 0.3, 0.06);

  if (glitchStrength > 0.05)
    col += interferenceFlash(uvDistorted.y, t, glitchStrength);

  fragColor = vec4(col, 1.0);
}
`),
    ],
  }),
}

/** Scanlines, the colour the rot drains toward, the pentagram of the fall, and the fades between laps. */
export const liminalScreen: EffectSpec = {
  name:     'liminal screen',
  stage:    'display',
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('liminal/liminal screen', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform vec2 iResolution;
uniform float iTime;
uniform float uPlayerZ;
out vec4 fragColor;

float sdStar5 (vec2 p, float r, float rf) {
  const vec2 k1 = vec2(0.80901699, -0.58778525);
  const vec2 k2 = vec2(-0.80901699, 0.30901699);
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= r;
  vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0, 1) * r;
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, 1.0);
  return length(p - ba * h) * sign(p.y - ba.y * h);
}

void main () {
  vec2 dist = vUv - 0.5;
  vec3 col = texture(uScene, vUv).rgb;

  float decayFactor = clamp(floor(uPlayerZ / 500.0) * 0.15, 0.0, 0.9);

  // Thin TV scanlines, down the lens's own curve.
  vec2 warped = vUv + dist * dot(dist, dist) * 0.42;
  col -= vec3(sin(warped.y * iResolution.y * 1.5 + iTime * 12.0) * 0.06);

  // The rot drains the picture toward oxblood.
  if (decayFactor > 0.05) {
    vec3 decayTone = vec3(col.r * 1.15, col.g * 0.72, col.b * 0.65);
    col = mix(col, decayTone, decayFactor * 0.75);
  }

  // Pentagram light leak: the last, endless fall.
  if (uPlayerZ > 2000.0) {
    float angle = iTime * 0.22;
    float cStar = cos(angle), sStar = sin(angle);
    vec2 starP = vec2(dist.x * cStar - dist.y * sStar, dist.x * sStar + dist.y * cStar);

    float dStar = sdStar5(starP, 0.26, 0.38);
    float starOutline = smoothstep(0.06, 0.0, abs(dStar) - 0.005);

    float dCircle = abs(length(starP) - 0.26);
    float circleOutline = smoothstep(0.06, 0.0, dCircle - 0.005);

    float pentaLeak = max(starOutline, circleOutline);
    float pentaIntensity = clamp((uPlayerZ - 2000.0) * 0.005, 0.0, 0.88);
    col += vec3(1.0, 0.12, 0.06) * pentaLeak * pentaIntensity * (1.2 + 0.8 * sin(iTime * 18.0));
  }

  // Transition fade to black, and the smooth re-entry of the next lap.
  float lzPost = mod(uPlayerZ, 500.0);
  float fade = 1.0;
  if (uPlayerZ < 2000.0) {
    if (lzPost > 460.0)
      fade = clamp(1.0 - (lzPost - 460.0) / 40.0, 0.0, 1.0);
    else if (lzPost < 15.0)
      fade = clamp(lzPost / 15.0, 0.0, 1.0);
  }
  fragColor = vec4(col * fade, 1.0);
}
`),
    ],
  }),
}

/**
 * The enclosing shadow, and the long bloom the rot brings on: none on the first
 * lap, wider each lap, calmed in the abyss. The tone is a clamp: the scene is
 * drawn as the old 8-bit target held it.
 */
export function liminalLook (frame: FrameUniforms) {
  const z     = scalar(frame.custom, 'uPlayerZ')
  const decay = clamp(Math.floor(z / 500) * 0.15, 0, 0.9)
  const calm  = smoothstep(2000, 2300, z)
  return {
    vignette:      0.82,
    vignetteInner: 0.38,
    vignetteOuter: 0.95,
    vignetteFrame: true,
    bloom:         { threshold: 0, strength: decay * 0.55 * (1 - calm * 0.85) * 0.15, radius: 1.5 },
  }
}
