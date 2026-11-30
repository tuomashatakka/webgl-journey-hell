// The loop line's finishing, as the shared film takes it (docs/pipeline.md).
//
// What it used to do in its own composite pass is split. The film does the
// generic part: the bloom chain, exposure, ACES, the vignette, the grade, the
// grain. What is a property of this line stays here as a scene effect on the
// HDR picture: the radial smear the speed puts on the edges of the frame, the
// chromatic aberration the rot widens, and the power cuts arriving a lap at a
// time.

import { HASH12 } from '𑁦/glsl/hash'
import { clamp } from '𑁦/math/scalar'
import { vector } from '𑁦/gl/uniforms'
import type { FrameUniforms } from '𑁦/gl/uniforms'
import type { EffectSpec } from '𑁦/journey/render'
import { exposureAt } from './scene/lighting'
import { getCircuits } from './stations'
import { chunk } from '𑁦/glsl/chunk'
import { program } from '𑁦/glsl/program'


/** Speed smear, chromatic aberration and the power cuts, on the HDR scene. */
export const loopLineStreak: EffectSpec = {
  name:     'loop line streak',
  stage:    'scene',
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('loop-line/loop line streak:0', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform vec2 iResolution;
uniform float iTime;
uniform float uHeavy;
uniform vec4 uDecay;
uniform vec4 uRide;
out vec4 fragColor;

`),
      HASH12,
      chunk('loop-line/loop line streak:1', /* glsl */`
void main () {
  vec2 aspect = vec2(iResolution.x / iResolution.y, 1.0);
  vec2 c = vUv - 0.5;
  float r = length(c * aspect);

  // Speed: a radial smear that only touches the edges of the frame, the way
  // the eye loses the periphery and keeps the vanishing point.
  float speed = clamp(uRide.x / 26.0, 0.0, 1.0);
  float amount = speed * speed * smoothstep(0.18, 0.75, r) * 0.045;
  int taps = uHeavy > 0.5 ? 7 : 3;
  vec3 col = vec3(0.0);
  float wsum = 0.0;
  float ca = (0.0009 + uDecay.z * 0.006) * (0.4 + speed);
  for (int i = 0; i < 7; i++) {
    if (i >= taps) break;
    float k = float(i) / float(max(taps - 1, 1));
    vec2 uv = vUv - c * amount * k;
    vec3 s;
    s.r = texture(uScene, uv + c * ca).r;
    s.g = texture(uScene, uv).g;
    s.b = texture(uScene, uv - c * ca).b;
    float w = 1.0 - k * 0.6;
    col += s * w;
    wsum += w;
  }
  col /= wsum;

  // Power cuts, arriving a lap at a time, on a 15 Hz clock so they read as a
  // supply fault rather than as an animation.
  col *= 1.0 - uDecay.y * 0.35 * step(0.965, hash12(vec2(floor(mod(iTime, 997.0) * 15.0), 3.0)));
  fragColor = vec4(col, 1.0);
}
`),
    ],
  }),
}

/** The picture's grade: the line's exposure by where it is, its vignette by speed, its colour by rot. */
export function loopLineLook (frame: FrameUniforms) {
  const ride  = vector(frame.custom, 'uRide', [ 0, 0, 0, 0 ])
  const decay = vector(frame.custom, 'uDecay', [ 0, 0, 0, 0 ])
  const loop  = vector(frame.custom, 'uLoop', [ 0, 0, 0, 0 ])

  const circuits = getCircuits()
  const spans    = ride[3] > 0.5 ? circuits.altBays : circuits.mainBays
  const length   = (ride[3] > 0.5 ? circuits.alt : circuits.main).length
  return {
    exposure:   exposureAt(spans, loop[0], length),
    tone:       'aces' as const,
    // Rot reaches the grade last.
    saturation: 1 - decay[2] * 0.55,
    gamma:      [ 2.2, 2.2, 2.2 ] as const,
    vignette:   0.42 + clamp(ride[0] / 26, 0, 1) * 0.2,
    bloom:      { threshold: 1, strength: 0.075 + decay[2] * 0.05, radius: 1 },
    grain:      0.02,
  }
}
