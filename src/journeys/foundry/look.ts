// The foundry's finishing, as the shared film takes it (docs/pipeline.md): what
// its shader used to do in the last forty lines. The shader hands the film
// linear light; the tone curve, the grades, the gamma, the vignette and the
// grain are the look's. The lens split of the decay and the scanlines are the
// journey's own, and what the film cannot express, so they are display effects.

import { clamp } from '𑁦/math/scalar'
import { vector } from '𑁦/gl/uniforms'
import type { FrameUniforms } from '𑁦/gl/uniforms'
import type { Look } from '𑁦/gl/look'
import type { EffectSpec } from '𑁦/journey/render'
import { HASH11 } from '𑁦/glsl/hash'
import { chunk } from '𑁦/glsl/chunk'
import { program } from '𑁦/glsl/program'


/**
 * The lens split of the decay: the red the grade rots toward, lifted at the
 * edges of the frame where the lens has pulled the eye out. It needs the
 * lens-warped coordinate the scene was drawn at, so it repeats the lens and the
 * torn scanlines (camera.ts), and it runs on the picture after the film.
 */
const lensSplit: EffectSpec = {
  name:     'foundry lens split',
  stage:    'display',
  enabled:  frame => decayVis(vector(frame.custom, 'uWalk', [ 0, 0, 0, 0 ])) > 0.02,
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('foundry/foundry lens split:0', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform vec2 iResolution;
uniform float iTime;
uniform vec4 uWalk;
out vec4 fragColor;
`),
      HASH11,
      chunk('foundry/foundry lens split:1', /* glsl */`void main () {
  vec2 uv    = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
  float dec  = clamp(max(uWalk.z * 3.2, (uWalk.y - 0.6) * 0.36), 0.0, 0.85);
  float wrap = step(0.5, uWalk.y) * exp(-uWalk.x * 0.45);

  uv += uv * dot(uv, uv) * (0.030 + 0.34 * dec + 0.5 * wrap);
  float tear = dec * 0.30 + wrap;
  if (tear > 0.02) {
    float bandY = floor(uv.y * 26.0 + iTime * 31.0);
    if (hash11(bandY * 0.137 + 3.0) < tear * 0.30)
      uv.x += (hash11(bandY * 1.71) - 0.5) * tear * 0.10;
  }

  // The picture is gamma-encoded by now: decode it, split it, encode it again.
  vec3 lin   = pow(max(texture(uScene, vUv).rgb, 0.0), vec3(2.2));
  float fr   = dot(uv, uv) * (dec * 0.55 + wrap);
  float lum0 = dot(lin, vec3(0.2126, 0.7152, 0.0722));
  lin.r = mix(lin.r, lin.r * 1.25 + lum0 * 0.10, fr);
  lin.b = mix(lin.b, lin.b * 0.80 + lum0 * 0.16, fr);
  fragColor = vec4(pow(max(lin, 0.0), vec3(1.0 / 2.2)), 1.0);
}
`),
    ],
  }),
}

/** Thin TV scanlines, heavier the further round the lap you are. */
const scanlines: EffectSpec = {
  name:     'foundry scanlines',
  stage:    'display',
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('foundry/foundry scanlines', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform float iTime;
uniform vec4 uWalk;
out vec4 fragColor;
void main () {
  vec3 col  = texture(uScene, vUv).rgb;
  float dec = clamp(max(uWalk.z * 3.2, (uWalk.y - 0.6) * 0.36), 0.0, 0.85);
  col -= (0.02 + 0.05 * dec) * sin(gl_FragCoord.y * 1.6 + iTime * 12.0);
  fragColor = vec4(col, 1.0);
}
`),
    ],
  }),
}

export const foundryEffects: readonly EffectSpec[] = [ lensSplit, scanlines ]

/** uWalk = (cyclicZ, smoothLoop, decay, headRoll); the eye's decay, as foundation.ts decayVis(). */
function decayVis (walk: readonly number[]): number {
  return clamp(Math.max(walk[2] * 3.2, (walk[1] - 0.6) * 0.36), 0, 0.85)
}

/**
 * The tone curve (ACES on 0.9 of the linear picture), the decay and oblivion
 * grades as gains, the gamma, the vignette and the grain. Each is a function of
 * the frame's uniforms, so the look follows the lap, the decay and the fall.
 */
export function foundryLook (frame: FrameUniforms): Partial<Look> {
  const walk = vector(frame.custom, 'uWalk', [ 0, 0, 0, 0 ])
  const cage = vector(frame.custom, 'uCage', [ 0, 0, 0, 0 ])
  const fall = vector(frame.custom, 'uFall', [ 0, 0, 0, 0 ])

  const dec  = decayVis(walk)
  const wrap = (walk[1] >= 0.5 ? 1 : 0) * Math.exp(-walk[0] * 0.45)
  const ob   = fall[3] > 0.5 ? 1 : 0
  const deep = clamp(fall[0] / 900, 0, 1)

  // The decay rots the grade toward oxblood: multiply the red up and the green and blue down.
  const rot = dec > 0.02 ? [ 1 + 0.099 * dec, 1 - 0.143 * dec, 1 - 0.187 * dec ] : [ 1, 1, 1 ]

  // Oblivion: the fall turns the grade to the red of the pit, and darkens it with depth.
  const t    = 0.45 + 0.35 * deep
  const dark = 1 - 0.3 * deep
  const pit  = ob
    ? [ (1 + t * 0.35) * dark, (1 - t * 0.48) * dark, (1 - t * 0.56) * dark ]
    : [ 1, 1, 1 ]

  return {
    exposure:            0.9,
    tone:                'aces',
    gain:                [ rot[0] * pit[0], rot[1] * pit[1], rot[2] * pit[2] ] as const,
    gamma:               [ 2.2, 2.2, 2.2 ] as const,
    vignette:            0.65 + 0.12 * dec,
    vignetteAfterEncode: true,
    grain:               0.025 + 0.05 * dec + 0.12 * wrap + 0.04 * clamp(Math.abs(cage[2]) / 40, 0, 1) +
      ob * 0.1 * clamp(fall[0] / 600, 0, 1),
  }
}
