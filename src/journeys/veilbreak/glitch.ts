// The veilbreak's digital damage: a display pass over the finished picture that
// breaks it up on the frames the world jumps. Its energy is the strongest of
// the jolt (a slip beginning, a floor broken, the cliff landing), the twitch
// the scene itself moves things by (the same twitchAt, on the scene's clock)
// and, once the walk has stopped, a flickering floor that rises with the
// unravelling, so the ending decays without a seam. At zero energy the pass
// returns its input untouched. Scaled by that energy it offsets the colour
// channels per slice, slides rows of macroblocks sideways (a new set every
// 1/24 s), drops blocks to few bits, to a coarse chroma, to a mosaic or to a
// stale copy, sticks a channel, and now and then tears a line or rolls the
// picture as a vertical hold slips. Digital only: no blur, no scratches.
//
// In the finale (finale.ts) the floor lifts while the picture is still, so the
// white city is clean until the mosh (but for the jolt of each tear); and from the mosh (uFinale.w) the picture is moshed as a
// stream is that has lost its keyframes: blocks keep what they had and move it
// by vectors that belong to nothing in the picture, further every frame of a
// run of a second and a half, then a new run; and in some of the moving blocks
// the colours are smeared out of one edge along the way it moves.
//
// A display pass because the damage belongs to the picture as it is shown: it
// works on the 8-bit result of the film, where a bit is a bit, and the
// quantising would be lost on HDR light that the tone curve has yet to meet.

import type { EffectSpec } from '𐕣/journey/render'
import { HASH11 } from '𐕣/glsl/hash'
import { chunk } from '𐕣/glsl/chunk'
import { program } from '𐕣/glsl/program'
import { MOSH_AT, SNOW_AT, UTOPIA_AT } from './finale'
import { twitchGlsl } from './glsl/twitch'
import type { VeilbreakView } from './kinematics'


/** The floor the ending's decay never drops below, at full unravelling. */
const ENDING_FLOOR = 0.32

const GLITCH_SOURCE = /* glsl */`
const float STILL_FROM = ${(SNOW_AT + 2).toFixed(2)};
const float STILL_TO   = ${UTOPIA_AT.toFixed(2)};
const float STIRS      = ${(UTOPIA_AT + MOSH_AT - 1).toFixed(2)};
const float MOSHED     = ${(UTOPIA_AT + MOSH_AT + 2).toFixed(2)};

vec2  gSize;
float gE;
float gTick;

float hh (float a, float b) {
  return hash11(a * 0.7311 + b * 13.17 + 5.0);
}

// The scene's colour at pixel p of the picture: x wraps (a slid row comes
// round), y holds. The picture is the corner of its texture (uSceneView), so
// gSize is the picture's own size and a fetch never leaves it.
vec3 grab (vec2 p) {
  p.x = mod(p.x, gSize.x);
  return texelFetch(uScene, ivec2(floor(clamp(p, vec2(0.0), gSize - 1.0))), 0).rgb;
}

vec3 quant (vec3 c, float bits) {
  float n = exp2(bits) - 1.0;
  return floor(c * n + 0.5) / n;
}

// The mosh: where the pixel at p fetches from. A block of twice the
// macroblock moves by its own vector, dragged further every frame of the run;
// in some the colours are smeared out of the edge it moves away from.
vec2 moshed (vec2 p, float bs, float M, float t) {
  float ms  = bs * 2.0;
  vec2  mb  = floor(p / ms);
  float run = floor(t * 0.7);
  float age = fract(t * 0.7);
  if (hh(mb.x + mb.y * 157.0, run + 211.0) >= M * 0.8)
    return p;
  vec2 mv = vec2(sin(mb.y * 0.37 + run * 1.3 + t * 0.6) + sin(mb.x * 0.21 - t * 0.4),
                 cos(mb.x * 0.29 + run * 2.1 + t * 0.5) - sin(mb.y * 0.17 + t * 0.3));
  p -= floor(mv * ms * (0.3 + 3.0 * age) * M);
  if (hh(mb.x * 3.0 + mb.y, run + 223.0) < 0.55 * M) {
    vec2 dir = mv / max(length(mv), 1e-3);
    p -= dir * (dot(p - (mb + 0.5) * ms, dir) + 0.5 * ms);
  }
  return floor(p);
}

void main () {
  float t = mod(iTime, 3600.0);
  float e = max(uJolt, twitchAt(t, uLost));
  float tw = gTwitch;
  float still  = smoothstep(STILL_FROM, STILL_TO, uFinale.z) * (1.0 - smoothstep(STIRS, MOSHED, uFinale.z));
  float ending = uEnd.x * ${ENDING_FLOOR.toFixed(2)} * (1.0 + 0.4 * sin(t * 1.3) * sin(t * 0.47 + 1.0)) * (1.0 - still);
  float M      = uFinale.w;
  gE = clamp(max(max(e, ending), 0.55 * M), 0.0, 1.0);
  if (gE < 0.004) {
    fragColor = texture(uScene, vUv);
    return;
  }

  gSize = floor(vec2(textureSize(uScene, 0)) * uSceneView.xy + 0.5);
  gTick = mod(floor(t * 24.0), 4096.0);
  float E  = gE;
  float bs = max(6.0, floor(gSize.y / 38.0));
  vec2 p   = floor(vUv * gSize);
  if (M > 0.0)
    p = moshed(p, bs, M, t);

  // A vertical hold slipping: the whole picture rolls, and a band of it tears.
  float hv = hh(gTick, 71.0);
  if (hv < E * E * 0.22)
    p.y = mod(p.y + floor((hh(gTick, 72.0) - 0.5) * 0.4 * gSize.y), gSize.y);
  float tearY = floor(hh(gTick, 73.0) * gSize.y);
  if (hh(gTick, 74.0) < E * 0.45 && p.y > tearY && p.y < tearY + bs * (1.0 + 3.0 * hh(gTick, 75.0)))
    p.x += floor((hh(gTick, 76.0) - 0.5) * E * 0.5 * gSize.x);

  // Rows of macroblocks slid sideways, a different set each tick.
  float row = floor(p.y / bs);
  float hr  = hh(row, gTick);
  if (hr < E * 0.5)
    p.x += floor((hh(row, gTick + 9.0) - 0.5) * E * 0.36 * gSize.x / bs) * bs;

  // The block this pixel is in, and what has happened to it.
  vec2 blk  = floor(p / bs);
  float bi  = blk.x + blk.y * 131.0;
  float hb  = hh(bi, gTick + 17.0);
  float hc  = hh(bi, gTick + 31.0);
  float hd  = hh(bi, gTick + 47.0);

  vec2 q = p;
  // A stale copy: this block shows the picture from somewhere else.
  if (hb < E * 0.06) q += floor((vec2(hc, hd) - 0.5) * bs * (3.0 + 9.0 * E));

  // The colour channels, split by slice: wider, and more often, as E rises.
  float slice = floor(p.y / 5.0);
  float hs    = hh(slice, gTick + 3.0);
  float off   = floor((hs - 0.35) * E * 0.03 * gSize.x * (0.4 + E));
  vec3 col    = vec3(grab(q + vec2(off, 0.0)).r, grab(q).g, grab(q - vec2(off, 0.0)).b);

  // A coarse mosaic: the block shows a block four times the size, flat.
  if (hb > 0.06 && hb < 0.06 + E * 0.08) {
    float cs = bs * 4.0;
    col = grab(floor(q / cs) * cs + cs * 0.5);
  }
  // Chroma at quarter resolution: the light stays, the colour is blocky.
  else if (hc < E * 0.22) {
    float cs = bs * 0.5;
    vec3 cc  = grab(floor(q / cs) * cs + cs * 0.5);
    float lc = dot(col, vec3(0.299, 0.587, 0.114));
    float ls = dot(cc,  vec3(0.299, 0.587, 0.114));
    col = clamp(cc - ls + lc, 0.0, 1.0);
  }

  // Bit decay: fewer levels in more blocks as E rises, a few down to two bits.
  if (hd < E * 0.7) {
    float k    = hh(bi, gTick + 59.0);
    float bits = floor(mix(7.0, 2.0, clamp(k * E * 1.3, 0.0, 1.0)));
    col = quant(col, bits);
  }

  // A channel stuck for the block: the red or the blue pinned part way on or off, the green only ever off.
  float hk = hh(bi, gTick + 83.0);
  if (hk < E * E * 0.04) {
    float ch = floor(hh(bi, gTick + 89.0) * 3.0);
    float v  = 0.6 * step(0.5, hh(bi, gTick + 97.0));
    col = vec3(ch < 0.5 ? v : col.r, (ch > 0.5 && ch < 1.5) ? 0.0 : col.g, ch > 1.5 ? v : col.b);
  }

  fragColor = vec4(col, 1.0);
}
`

/**
 * The damage, after the film. Energy is the strongest of the jolt, the scene's
 * own twitch and the ending's floor; 'enabled' skips the pass where none of
 * them can be above its threshold. It reads the frame's custom uniforms
 * (which carry what the view does, and what a tool may override), so the
 * early journey draws nothing.
 */
export const veilbreakEffects: readonly EffectSpec<VeilbreakView>[] = [
  {
    name:    'veilbreak/glitch',
    stage:   'display',
    enabled: ({ custom }) => {
      const end  = custom?.uEnd
      const fin  = custom?.uFinale
      const mosh = Array.isArray(fin) ? fin[3] : 0
      return Number(custom?.uJolt ?? 0) >= 0.004 || Number(custom?.uLost ?? 0) >= 0.03 || (Array.isArray(end) ? end[0] : Number(end ?? 0)) > 0 || mosh > 0
    },
    fragment: program({
      dialect:   '300',
      stage:     'fragment',
      precision: 'highp',
      chunks:    [
        chunk('veilbreak/glitch:head', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform float iTime;
uniform float uJolt;
uniform float uLost;
uniform vec2 uEnd;
uniform vec4 uFinale;
out vec4 fragColor;
`),
        HASH11,
        chunk('veilbreak/twitch', twitchGlsl),
        chunk('veilbreak/glitch:main', GLITCH_SOURCE),
      ],
    }),
  },
]

// perf: a pixel pays one fetch when the energy is zero (the pass is also skipped
// while jolt, lost and the unravelling are all quiet). Damaged, it pays three
// texel fetches (the channels), one more in a mosaic or chroma block, a dozen
// hashes of block and row, and a few branches: well under a bloom level. The
// mosh adds two hashes and four sines a pixel, and no fetch.
