// The stairwell's post, as the shared pipeline takes it (docs/pipeline.md).
//
// What it used to do in its own pass over a mipped HDR target is split. The film
// does the generic part: the bloom, the authored exposure, ACES, the print
// curve (a little more saturation, a little more bite in the mids), the
// vignette and the gamma and grain, with the purgatory's drained colour and the
// finale's dimming folded into the grade. What is a property of this place
// stays an effect on the HDR picture: the lens, the chromatic fringe the
// rupture widens, and the interference of the rupture (𑁦/glsl/interference,
// shared with the liminal).

import { HASH12 } from '𑁦/glsl/hash'
import { INTERFERENCE } from '𑁦/glsl/interference'
import { scalar } from '𑁦/gl/uniforms'
import type { FrameUniforms } from '𑁦/gl/uniforms'
import type { EffectSpec } from '𑁦/journey/render'
import { smoothstep } from '𑁦/math/scalar'
import { exposureAt } from './acts'
import { chunk } from '𑁦/glsl/chunk'
import { program } from '𑁦/glsl/program'


/** Lens, chromatic fringe and interference, on the HDR scene. */
export const stairwellTear: EffectSpec = {
  name:     'stairwell tear',
  stage:    'scene',
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('stairwell/stairwell tear:0', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform vec2 iResolution;
uniform float iTime;
uniform float uRupture;
uniform float uDecay;
uniform float uPurgatory;
uniform float uFinale;
out vec4 fragColor;

`),
      HASH12,
      INTERFERENCE,
      chunk('stairwell/stairwell tear:1', /* glsl */`
void main () {
  float t = mod(iTime, 3600.0);
  vec2 center = vUv - 0.5;
  float r2 = dot(center, center);
  vec2 warped = vUv + center * r2 * mix(0.03, 0.12, uFinale);

  // How much of the image has gone: continuous in uDecay, calmed by the
  // residue (liminal's calm term), so the quiet end is quiet.
  float damage = (clamp(uDecay * 0.16, 0.0, 0.52) + uFinale * 0.42) * (1.0 - uPurgatory * 0.78);

  // Two-tier interference: a hash-gated coarse band displacement, and the shared
  // fine tear (and, independently, the injected red flash below).
  float band = floor(warped.y * 38.0 + t * 8.0);
  float glitch = step(0.92 - uRupture * 0.11 - uFinale * 0.18, hash12(vec2(band, floor(t * 7.0))));
  warped.x += (hash12(vec2(band, 17.0)) - 0.5) * glitch * (0.012 + uFinale * 0.045) * (1.0 - uPurgatory * 0.85);
  warped.x += interferenceTear(warped.y, t, damage);

  float caScale = 0.012 + uRupture * 0.05 + uFinale * 0.08;
  if (uFinale > 0.5) {
    warped += interferenceJolt(t);
    caScale *= 2.2;
  }
  vec2 ca = center * (r2 + 0.02) * caScale;
  vec3 color;
  color.r = texture(uScene, warped - ca).r;
  color.g = texture(uScene, warped).g;
  color.b = texture(uScene, warped + ca).b;

  color += interferenceFlash(warped.y, t, damage);
  fragColor = vec4(color, 1.0);
}
`),
    ],
  }),
}

/**
 * The act's own exposure, ACES, and the print curve a grey industrial morning
 * wants; the corners close in; the gamma and the grain. In purgatory the colour
 * drains to a grey a hair brighter than the luma it came from, and at the end
 * of the finale the picture is dimmed a fifth (a gain in linear light, so it
 * is the dimming the gamma then gives).
 */
export function stairwellLook (frame: FrameUniforms) {
  const purgatory = scalar(frame.custom, 'uPurgatory')
  const dim       = 1 - smoothstep(0.82, 1, scalar(frame.custom, 'uFinale')) * 0.22
  const gain      = Math.pow(dim * (1 + purgatory * 0.028), 2.2)
  return {
    exposure:      exposureAt(frame.custom),
    tone:          'aces' as const,
    saturation:    1.12 * (1 - purgatory * 0.7),
    contrast:      0.25,
    vignette:      0.45,
    vignetteInner: 0.22,
    vignetteOuter: 0.8,
    vignetteFrame: true,
    bloom:         { threshold: 1, strength: 0.15, radius: 1 },
    gamma:         [ 2.2, 2.2, 2.2 ] as const,
    gain:          [ gain, gain, gain ] as const,
    grain:         0.03,
  }
}
