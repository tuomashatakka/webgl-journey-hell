// What is on the glass, drawn: the veilbreak's lens pass. A glass stage over
// the canvas at its own size (𐕣/journey/pipeline), so what is on the glass is
// as sharp as the screen however small the governor has made the picture, and
// nothing done to the picture (the film, the damage) is done to it.
//
// The insect the simulation puts on the glass (insects.ts) is drawn from its
// pose, and here its six legs are walked out of its gait: a tripod gait, the
// front and hind legs of one side stepping with the middle leg of the other
// and the two tripods half a stride apart. A foot on the glass stays where it
// is while the body goes over it, then swings forward through the air; the
// tarsus lies along the glass, and the knee is where the thigh and the shin
// meet above the line from hip to tarsus, bent out to the side. A fly that
// cleans itself brings its front feet up to its head and rubs them; one in
// the air lets its legs hang. A roach's feelers sweep while it stands and are
// held out ahead while it runs.
//
// The grubs that climb the lens are worked out here for each of fourteen
// slots, from the clock and the rot, so the pass is told where each one is and
// does not search for them. Each slot rolls, once a cycle of nine to seventeen
// seconds, whether it has a grub (against the density the picture had when
// the cycle began, so none starts in the middle of the picture), where it comes
// in along the bottom, which way it leans and how big it is. It crawls up out
// of the bottom edge by peristalsis: the tail is pulled up and a wave runs up
// the body to the head, which then reaches; its head swings as it goes, and it
// leaves a wet line on the glass. Three seconds before the cycle ends it lets
// go: it drops fast, turning, or slides down the glass, and its line dries. As
// the finale's static goes white (finale.ts) they all let go at once, and no
// more come.

import type { CustomUniforms } from '𐕣/gl/uniforms'
import { HASH21 } from '𐕣/glsl/hash'
import { chunk } from '𐕣/glsl/chunk'
import { program } from '𐕣/glsl/program'
import type { EffectSpec } from '𐕣/journey/render'
import { clamp, hash1, mix, smoothstep } from '𐕣/math/scalar'
import { WHITE_FROM } from './finale'
import { glassGlsl, glassMainGlsl } from './glsl/glass'
import { glassInsectsGlsl } from './glsl/glassInsects'
import { FLY, LENGTH, STRIDE } from './insects'
import type { VeilbreakView } from './kinematics'


const LEGS: readonly (readonly Leg[])[] = [
  [],
  [ // a fly
    [ 0.2, 0.07, 0.5, 0.3, 0.15, 0.17, 0.1 ],
    [ 0.12, 0.09, 0.06, 0.46, 0.15, 0.17, 0.1 ],
    [ 0.04, 0.08, -0.34, 0.4, 0.21, 0.24, 0.11 ],
  ],
  [ // a roach
    [ 0.24, 0.1, 0.52, 0.4, 0.16, 0.19, 0.12 ],
    [ 0.02, 0.13, -0.02, 0.58, 0.18, 0.205, 0.13 ],
    [ -0.12, 0.12, -0.66, 0.5, 0.29, 0.32, 0.15 ],
  ],
]

/** How much bigger a fly is at the top of its flight, nearer the eye. */
const NEARER = 0.8

/** The grub slots, and the seconds before its cycle ends that a grub lets go. */
const SLOTS = 14
const DROP  = 3

/** A roach's feelers: seven points each, base to tip, the segments between them this long (body lengths). */
const FEELER = 0.185

const ZERO = [ 0, 0, 0, 0 ] as const

/** What the pass is told; filled in place each frame. */
const hips                 = Array.from({ length: 24 }, () => 0)
const knees                = Array.from({ length: 24 }, () => 0)
const feel                 = Array.from({ length: 28 }, () => 0)
const grubs                = Array.from({ length: SLOTS * 12 }, () => 0)
const at                   = [ 0, 0, 1, 0 ]
const look                 = [ 0, 0, 0, 0 ]
const told: CustomUniforms = { uBugAt: at, uBugLook: look, uBugHip: hips, uBugKnee: knees, uBugFeel: feel, uGrub: grubs, uGrubs: 0 }

/** The lens pass: on the frames something is on the glass. */
export const veilbreakLens: EffectSpec<VeilbreakView> = {
  name:     'veilbreak/lens',
  stage:    'glass',
  enabled:  ({ time, custom }) => anyOn(time, custom),
  uniforms: ({ time, custom }, width, height) => lensUniforms(time, custom, width / Math.max(height, 1)),
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('veilbreak/lens:head', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform vec2 iResolution;
uniform float iTime;
uniform vec4 uBugAt;
uniform vec4 uBugLook;
uniform vec4 uBugHip[6];
uniform vec4 uBugKnee[6];
uniform vec4 uBugFeel[7];
uniform vec4 uGrub[${SLOTS * 3}];
uniform float uGrubs;
out vec4 fragColor;
`),
      HASH21,
      chunk('veilbreak/glass', glassGlsl),
      chunk('veilbreak/glass:insects', glassInsectsGlsl),
      chunk('veilbreak/glass:main', glassMainGlsl),
    ],
  }),
}

/**
 * A leg of the left side, in body lengths from the middle of the body, x to
 * the head: its hip, its foot at rest, and the lengths of its thigh, its shin
 * and its tarsus. Front, middle, hind; the right side is the mirror.
 */
type Leg = readonly [ number, number, number, number, number, number, number ]

/** A vector of the frame's uniforms, zeros where there is none. */
function vec (custom: CustomUniforms | undefined, name: string): readonly number[] {
  const v = custom?.[name]
  return Array.isArray(v) ? v : ZERO
}

function fract (x: number): number {
  return x - Math.floor(x)
}

/** The legs of a `kind` that has walked `gait` strides, into `hips` and `knees`. */
function walkLegs (kind: number, gait: number, groom: number, lift: number, time: number): void {
  const reach = STRIDE[kind] * 0.5
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? 1 : -1
    const j    = i % 3
    const leg  = LEGS[kind][j]
    const hx   = leg[0]
    const hy   = leg[1] * side

    // In the air for the first half of its cycle, swung forward; on the glass
    // for the second, where the body walks over it. The front and hind legs
    // of the left side are a tripod with the right middle leg.
    const ph    = fract(gait + ((j === 1 ? -side : side) > 0 ? 0 : 0.5))
    const sweep = ph < 0.5 ? smoothstep(0, 1, ph * 2) - 0.5 : 0.5 - (ph - 0.5) * 2
    let fx = leg[2] + sweep * reach
    let fy = leg[3] * side
    if (j === 0 && groom > 0) {
      fx = mix(fx, 0.5 + 0.035 * Math.sin(time * 21 + (side > 0 ? 0 : 1.9)), groom)
      fy = mix(fy, side * (0.035 + 0.02 * Math.cos(time * 21)), groom)
    }
    if (lift > 0) {
      fx = mix(fx, hx + (fx - hx) * 0.55, lift)
      fy = mix(fy, hy + (fy - hy) * 0.55, lift)
    }

    // The tarsus along the way out from the hip; the knee above the rest of it, bent out.
    const thigh = leg[4]
    const shin  = leg[5]
    const dx    = fx - hx
    const dy    = fy - hy
    const dl    = Math.max(Math.hypot(dx, dy), 1e-6)
    const tl    = Math.min(leg[6], dl * 0.4)
    const ax    = fx - dx / dl * tl
    const ay    = fy - dy / dl * tl
    const d     = Math.max(Math.min(Math.hypot(ax - hx, ay - hy), thigh + shin - 1e-4), 1e-6)
    const open  = Math.acos(clamp((thigh * thigh + d * d - shin * shin) / (2 * thigh * d), -1, 1))
    const base  = Math.atan2(ay - hy, ax - hx)
    const a     = Math.sin(base + open) * side > Math.sin(base - open) * side ? base + open : base - open

    hips[i * 4]      = hx
    hips[i * 4 + 1]  = hy
    hips[i * 4 + 2]  = fx
    hips[i * 4 + 3]  = fy
    knees[i * 4]     = hx + thigh * Math.cos(a)
    knees[i * 4 + 1] = hy + thigh * Math.sin(a)
    knees[i * 4 + 2] = ax
    knees[i * 4 + 3] = ay
  }
}

/** A roach's feelers into `feel`: swept wide while it stands, held out ahead while it runs. */
function sweepFeelers (pace: number, time: number): void {
  const busy = 1 - 0.75 * Math.min(pace, 1)
  for (let k = 0; k < 2; k++) {
    const side = k === 0 ? 1 : -1
    let x = 0.46
    let y = 0.05 * side
    let a = side * (0.3 + 0.28 * busy * Math.sin(time * 1.9 + side * 1.3))
    for (let p = 0; p < 7; p++) {
      feel[p * 4 + k * 2]     = x
      feel[p * 4 + k * 2 + 1] = y
      a += side * (0.11 + 0.05 * Math.sin(time * 1.3 + p)) + 0.16 * busy * Math.sin(time * 5.2 - p * 0.9 + side * 2.1)
      x += FEELER * Math.cos(a)
      y += FEELER * Math.sin(a)
    }
  }
}

/**
 * The grubs on the lens at `time`, three vec4 a grub packed into `grubs`, and
 * how many: none in the first lap, a single one now and then from early in
 * the second, several at once on the tide, nearly every slot at the ending,
 * and none once the ending has gone white (`ended` seconds after the stop).
 * `aspect` is the canvas's width over its height: where along the bottom they can come in.
 */
function grubsAt (time: number, rot: number, end: number, ended: number, aspect: number): number {
  const dens  = Math.max(rot >= 0.4 ? 0.03 : 0, rot >= 0.905 ? 0.3 : 0, end > 0.001 ? 0.95 : 0)
  const leave = ended - WHITE_FROM
  if (dens <= 0 || leave > 6)
    return 0

  let n = 0
  for (let i = 0; i < SLOTS; i++) {
    const per = 9 + 8 * hash1(i * 3.7 + 1)
    const ts  = time + per * hash1(i * 5.3 + 2)
    const cyc = Math.floor(ts / per)
    const tc  = ts - cyc * per
    const sd  = i * 61 + cyc * 7

    // The density the cycle began under: the walk and the ending are slow.
    const rs = rot - tc * 0.0025
    const es = Math.max(end - tc / 15, 0)
    const ds = mix(mix(0.03 * smoothstep(0.4, 0.42, rs), 0.3, smoothstep(0.905, 0.925, rs)), 0.95, smoothstep(0, 0.3, es))
    if (hash1(sd + 0.5) >= ds || leave > 0 && tc < leave)
      continue

    const len  = 0.042 + 0.022 * hash1(sd + 1.5)
    const rad  = len * (0.12 + 0.03 * hash1(sd + 2.5))
    const lean = (hash1(sd + 4.5) - 0.5) * 0.6
    const ux   = Math.sin(lean)
    const uy   = Math.cos(lean)
    const x0   = (hash1(sd + 3.5) - 0.5) * (aspect - 0.2)
    const y0   = -0.52 - len

    // A pulse: the tail pulled up and the wave running forward, then the head reaching.
    const hz    = 1.3 + 0.6 * hash1(sd + 5.5)
    const step  = len * (0.3 + 0.12 * hash1(sd + 6.5))
    const climb = leave > 0 ? Math.min(per - DROP, tc - leave) : per - DROP
    const pul   = Math.min(tc, climb) * hz
    const k     = Math.floor(pul)
    const p     = pul - k
    const tail  = (k + smoothstep(0, 0.55, p)) * step
    const head  = (k + smoothstep(0.3, 0.95, p)) * step + len
    const swing = rad * 1.6 * Math.sin(time * 2.2 + sd) * (0.5 + 0.5 * Math.sin(time * 0.9 + sd * 1.7))

    // Then it lets go: most drop away fast, turning; the rest slide down the glass.
    const tf   = Math.max(tc - climb, 0)
    const fast = hash1(sd + 7.5) < 0.65
    const fall = 0.5 * (fast ? 4 : 0.15) * tf * tf
    const spin = fast ? (hash1(sd + 8.5) - 0.5) * 6 * tf : 0
    const mid  = (tail + head) / 2
    const half = (head - tail) / 2
    const cx   = x0 + ux * mid
    const cy   = y0 + uy * mid - fall
    const dx   = ux * Math.cos(spin) - uy * Math.sin(spin)
    const dy   = ux * Math.sin(spin) + uy * Math.cos(spin)

    const o       = n * 12
    grubs[o]      = cx - dx * half
    grubs[o + 1]  = cy - dy * half
    grubs[o + 2]  = cx + dx * half
    grubs[o + 3]  = cy + dy * half
    grubs[o + 4]  = rad
    grubs[o + 5]  = tf > 0 ? swing + rad * 2 * Math.sin(tf * 9) * Math.min(tf * 3, 1) : swing
    grubs[o + 6]  = smoothstep(0, 0.7, p)
    grubs[o + 7]  = sd
    grubs[o + 8]  = x0
    grubs[o + 9]  = y0
    grubs[o + 10] = Math.max(0, 1 - tf / 2.5)
    grubs[o + 11] = Math.sin(Math.PI * clamp(p / 0.75, 0, 1))
    n++
  }
  return n
}

/** Whether anything is on the glass this frame. */
function anyOn (time: number, custom: CustomUniforms | undefined): boolean {
  return vec(custom, 'uBugPose')[0] > 0 || grubsAt(time, vec(custom, 'uRot')[0], vec(custom, 'uEnd')[0], vec(custom, 'uFinale')[2], 1) > 0
}

/** What the pass is told: the insect's place, its legs and feelers, and the grubs. */
function lensUniforms (time: number, custom: CustomUniforms | undefined, aspect: number): CustomUniforms {
  const [ x, y, heading, gait ]     = vec(custom, 'uBug')
  const [ kind, pace, groom, lift ] = vec(custom, 'uBugPose')
  at[0]                             = x
  at[1]                             = y
  at[2]                             = Math.cos(heading)
  at[3]                             = Math.sin(heading)
  look[0]                           = kind
  look[1]                           = LENGTH[kind] * (1 + NEARER * lift)
  look[2]                           = lift
  look[3]                           = time
  if (kind > 0)
    walkLegs(kind, gait, kind === FLY ? groom : 0, lift, time)
  if (kind > 0 && kind !== FLY)
    sweepFeelers(pace, time)
  told.uGrubs = grubsAt(time, vec(custom, 'uRot')[0], vec(custom, 'uEnd')[0], vec(custom, 'uFinale')[2], aspect)
  return told
}


// perf: no allocation a frame: what the pass is told is one object of arrays,
// filled in place. A frame walks fourteen grub slots (a few hashes each, twice:
// once to know whether to draw, once to say where) and, with an insect on the
// glass, six legs of a two-bone reach each and, for a roach, fourteen points
// of feeler. The pass itself is skipped on a frame with nothing on the glass.
