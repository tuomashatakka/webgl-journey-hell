// THE HOLLOW ORCHARD — the descent timeline.
//
// Twelve stages on one 660-unit loop: six scapes you walk (THE NURSERY through
// TRANSITION), then six setpieces you fall through (THE BLOOM through COMPOST).
// Unlike app/journeys/liminal, none of this table is mirrored in GLSL — the
// simulation uploads the answer as uniforms every frame, so the shader owns
// geometry and nothing else. That is the whole reason this journey is built on
// `JourneySimulation` rather than a `sectionNameAt(time)` lookup: walk speed
// varies per stage, so z is an *integral*, not `time * SPEED`.
//
// Three things carry the horror arc, all continuous, none table-driven:
//   • descent — 0..1 through the abyss band
//   • rot     — 0..1 escalation across loops; drives displacement, wetness,
//               palette sickness and (falling) walk speed
//   • fall    — per-stage pitch amount; the camera never flips, it leans

import type { JourneySimulation, SectionEvent } from '𑁦/journey/types'
import { createTrack } from '𑁦/journey/timeline'
import type { TimelineSpec } from '𑁦/journey/timeline'
import { set3, set4 } from '𑁦/glsl/uniforms'
import type { Uniforms } from '𑁦/glsl/uniforms'
import { HOLLOW_ORCHARD_UNIFORMS } from './uniforms'
import { clamp01, mix, smoothstep } from '𑁦/math/scalar'
import { lerp3 } from '𑁦/math/vec3'

// ---- Stage ids (mirrored as plain float comparisons in the shader) ----

export const STAGE_NURSERY   = 1
export const STAGE_CATHEDRAL = 2
export const STAGE_MARROW    = 3
export const STAGE_ROOTS     = 4
export const STAGE_FRUITING  = 5

const STAGE_TRANSIT = 6
const STAGE_BLOOM   = 7

export const STAGE_HOST      = 8

const STAGE_HARVEST   = 9

export const STAGE_MYCELIAL  = 10

const STAGE_SEEDVAULT = 11

export const STAGE_COMPOST   = 12

const ORCHARD_LOOP_Z = 660
const ABYSS_START_Z  = 530
const ABYSS_LEN      = ORCHARD_LOOP_Z - ABYSS_START_Z
// 130
const ABYSS_SLOTS = 6
const SCAPE_W     = 12
// scape -> scape crossfade, world units
const PIECE_W        = 0.3
// setpiece crossfade, fraction of a slot
const STALL_LOOP     = 3
// loop at which COMPOST stops letting you leave

// ---- the breach ------------------------------------------------------------
//
// Under the orchard is the thing it feeds. The first loop never sees it: that
// lap is the authored orchard, untouched, the reference the rest are measured
// against. From the seam into the second loop the ground starts to crack, red
// light comes up through the cracks and rises through the air as shafts, the
// geometry writhes, and the lanterns turn red. `breach` is that one ramp, 0..1,
// a function of distance walked so it cannot jump: it starts in the last
// stretch of the first COMPOST, eases out, and is all but full by the time the
// fourth COMPOST stalls.
const BREACH_FROM = 0.9
// in laps: where the first crack opens
const BREACH_LAPS = 3
// laps from there to a full breach
const BREACH_WARP = 0.75
// domain-warp amplitude at a full breach, world units
const BEAT_HZ     = 0.62
// the heartbeat under the floor, quickening with the breach
const BREACH_RED: RGB = [ 1, 0.16, 0.08 ]

// ---- the route ------------------------------------------------------------
//
// The twelve stages are all authored around a straight +Z axis, and for a long
// time that is exactly what you walked: a 660-unit corridor with a sine wobble
// on top, which reads as a treadmill. The route bends instead, and it bends by
// warping the *domain* rather than by re-authoring any geometry — the shader
// offsets x by `pathX(z)` before it evaluates a stage, so walls, trunks, shafts
// and floors all snake together and the camera simply rides the centreline.
//
// Two constraints fix the numbers:
//
//  1. Both harmonics must complete a whole number of cycles per loop, or the
//     world fails to close at the seam and z = 660 lands somewhere z = 0 isn't.
//     Hence the frequencies are integer multiples of 2*pi / ORCHARD_LOOP_Z.
//  2. The shear inflates the shader's distance estimate by up to
//     `(sqrt(s^2 + 4) + s) / 2` for a slope s, and the march has to stay under
//     the reciprocal of that or it steps through walls. s peaks at 0.95 here
//     (a 43 degree heading swing), so the march runs at 0.48 rather than 0.55.
const PATH_K1 = Math.PI * 2 / ORCHARD_LOOP_Z * 2
// two long sweeps a loop
const PATH_A1 = 32
const PATH_K2 = Math.PI * 2 / ORCHARD_LOOP_Z * 5
// five tighter kinks
const PATH_A2 = 7

// ---- the aisle ------------------------------------------------------------
//
// Turning is only half of it. Every stage that repeats a cell puts something at
// the centre of that cell — a sapling in THE NURSERY, a trunk in TRANSITION,
// a pod in the SEED VAULT — and the route walks straight down x = 0, which is
// exactly where those centres are. So the camera has always been passing through
// solid geometry several times a second.
//
// Rather than dodging twelve different layouts by hand, the route bores its own
// aisle: the scene is intersected with the complement of a capsule swept along
// the walked line. It cannot fail to clear the camera, because it is defined by
// where the camera goes, and an orchard with a row eaten through it is the
// reading this journey wants anyway.
const AISLE_R  = 0.95
// radius around the walked line
const AISLE_DY = 0.35
// how far below the eye the capsule is centred
const AISLE_HY = 0.45

// Index = id - 1. The six scape lengths sum to ABYSS_START_Z (530).
const ORCHARD_STAGES: OrchardStage[] = [
  {
    id:      STAGE_NURSERY,
    name:    'THE NURSERY',
    len:     90,
    eye:     1.7,
    speed:   7.5,
    fall:    0,
    sway:    0.5,
    bg:      [ 0.09, 0.075, 0.045 ],
    key:     [ 1, 0.86, 0.58 ],
    tint:    [ 0.92, 0.78, 0.5 ],
    lantern: [ 0.55, 1, 0.42 ],
  },
  {
    id:      STAGE_CATHEDRAL,
    name:    'SPORE CATHEDRAL',
    len:     100,
    eye:     1.8,
    speed:   5.5,
    fall:    0,
    sway:    0.8,
    bg:      [ 0.075, 0.055, 0.07 ],
    key:     [ 1, 0.78, 0.42 ],
    tint:    [ 0.95, 0.62, 0.38 ],
    lantern: [ 0.82, 1, 0.38 ],
  },
  {
    id:      STAGE_MARROW,
    name:    'MARROW GROVE',
    len:     90,
    eye:     1.65,
    speed:   7,
    fall:    0,
    sway:    0.6,
    bg:      [ 0.06, 0.058, 0.075 ],
    key:     [ 0.92, 0.92, 0.86 ],
    tint:    [ 0.88, 0.8, 0.72 ],
    lantern: [ 0.42, 0.86, 1 ],
  },
  {
    id:      STAGE_ROOTS,
    name:    'THE ROOT LABYRINTH',
    len:     100,
    eye:     1.15,
    speed:   4,
    fall:    0,
    sway:    1.1,
    bg:      [ 0.03, 0.022, 0.03 ],
    key:     [ 0.72, 0.52, 0.3 ],
    tint:    [ 0.6, 0.34, 0.22 ],
    lantern: [ 0.5, 1, 0.5 ],
  },
  {
    id:      STAGE_FRUITING,
    name:    'FRUITING BODY',
    len:     90,
    eye:     1.4,
    speed:   3.2,
    fall:    0,
    sway:    0.7,
    bg:      [ 0.075, 0.028, 0.038 ],
    key:     [ 1, 0.55, 0.48 ],
    tint:    [ 1, 0.38, 0.34 ],
    lantern: [ 0.66, 0.94, 1 ],
  },
  {
    id:      STAGE_TRANSIT,
    name:    'TRANSITION',
    len:     60,
    eye:     1.6,
    speed:   6,
    fall:    0.15,
    sway:    1.4,
    bg:      [ 0.04, 0.028, 0.05 ],
    key:     [ 0.85, 0.62, 0.55 ],
    tint:    [ 0.72, 0.42, 0.6 ],
    lantern: [ 0.5, 0.86, 0.42 ],
  },

  // ---- The abyss. Six evenly-split slots across ABYSS_LEN. ----
  {
    id:      STAGE_BLOOM,
    name:    'THE ABYSS — THE BLOOM',
    len:     0,
    eye:     1.2,
    speed:   5,
    fall:    0.9,
    sway:    1.8,
    bg:      [ 0.09, 0.04, 0.02 ],
    key:     [ 1, 0.66, 0.3 ],
    tint:    [ 1, 0.46, 0.22 ],
    lantern: [ 1, 0.8, 0.36 ],
  },
  {
    id:      STAGE_HOST,
    name:    'THE ABYSS — HOST',
    len:     0,
    eye:     1.75,
    speed:   4,
    fall:    0.3,
    sway:    0.9,
    bg:      [ 0.045, 0.03, 0.055 ],
    key:     [ 0.88, 0.7, 0.62 ],
    tint:    [ 0.95, 0.4, 0.42 ],
    lantern: [ 0.52, 1, 0.72 ],
  },
  {
    id:      STAGE_HARVEST,
    name:    'THE ABYSS — THE HARVEST',
    len:     0,
    eye:     1.6,
    speed:   4.5,
    fall:    0.1,
    sway:    1.2,
    bg:      [ 0.055, 0.038, 0.022 ],
    key:     [ 0.96, 0.74, 0.4 ],
    tint:    [ 0.9, 0.5, 0.28 ],
    lantern: [ 0.86, 1, 0.42 ],
  },
  {
    id:      STAGE_MYCELIAL,
    name:    'THE ABYSS — MYCELIAL FALL',
    len:     0,
    eye:     0.9,
    speed:   12,
    fall:    1,
    sway:    2.4,
    bg:      [ 0.02, 0.016, 0.032 ],
    key:     [ 0.8, 0.84, 1 ],
    tint:    [ 0.66, 0.72, 1 ],
    lantern: [ 0.42, 0.62, 1 ],
  },
  {
    id:      STAGE_SEEDVAULT,
    name:    'THE ABYSS — SEED VAULT',
    len:     0,
    eye:     1.5,
    speed:   5,
    fall:    0.2,
    sway:    0.6,
    bg:      [ 0.038, 0.026, 0.048 ],
    key:     [ 0.86, 0.72, 0.52 ],
    tint:    [ 0.78, 0.48, 0.66 ],
    lantern: [ 0.82, 0.58, 1 ],
  },
  {
    id:      STAGE_COMPOST,
    name:    'THE ABYSS — COMPOST',
    len:     0,
    eye:     1.3,
    speed:   2.5,
    fall:    0.6,
    sway:    1,
    bg:      [ 0.014, 0.011, 0.016 ],
    key:     [ 0.44, 0.36, 0.3 ],
    tint:    [ 0.4, 0.24, 0.28 ],
    lantern: [ 0.46, 0.84, 0.32 ],
  },
]

/**
 * Twelve stages on one loop: the six scapes by their length, then the six abyss
 * slots evenly across what is left. Only the scapes are numbered. The loop
 * counts from the second, and the journey ends where it stalls.
 */
export const HOLLOW_ORCHARD_TIMELINE: TimelineSpec = {
  lap: ORCHARD_STAGES.map(st => st.id < STAGE_BLOOM
    ? { name: st.name, length: st.len }
    : { name: st.name, length: ABYSS_LEN / ABYSS_SLOTS, number: null }),
  ending:    { kind: 'event' },
  word:      'LOOP',
  bareFirst: true,
  numbering: 'SECTOR',
}

const TRACK = createTrack(HOLLOW_ORCHARD_TIMELINE)

type RGB = [ number, number, number ]
// half-height of its straight part

interface OrchardStage {

  /** 1..12; matches the STAGE_* constants and the shader's if-chain. */
  id:   number;
  name: string;

  /** Band length in world units. Abyss slots ignore this (they split ABYSS_LEN evenly). */
  len: number;

  /** Camera height above the local floor. The shader anchors its floor at y = 0. */
  eye: number;

  /** Base walk/fall speed in units per second. */
  speed: number;

  /** 0..1 pitch-down amount — how much this stage reads as falling rather than walking. */
  fall: number;

  /** Lateral sway amplitude. */
  sway: number;

  /** Fog / horizon colour. */
  bg: RGB;

  /** Key light colour. */
  key: RGB;

  /** Subsurface tint — what light looks like coming *through* the flesh. */
  tint: RGB;

  /** Colour of the stage's bioluminescent lanterns (glsl/lanterns.ts). */
  lantern: RGB;
}

interface OrchardState {

  /** Total distance walked. CPU-only — never uploaded (highp loses it after ~10 min). */
  z: number;

  /** z wrapped into one loop. This is what the shader sees. */
  loopZ:    number;
  loop:     number;
  stageA:   number;
  stageB:   number;
  blend:    number;
  localZ:   number;
  stageLen: number;

  /** 0..1 through the abyss band, 0 while still walking a scape. */
  descent: number;

  /** 0..1 decay escalation; grows with loop count and abyss progress. */
  rot: number;

  /** 0..1 how far the red under the orchard has broken through. 0 for the whole first loop. */
  breach: number;

  /** Integrated walk speed for this frame. */
  speed: number;

  camX: number;
  eyeY: number;

  /** Blended lateral sway amplitude — the aisle has to follow the same track. */
  sway:  number;
  fall:  number;
  yaw:   number;
  pitch: number;
  roll:  number;
  bob:   number;

  /** Lung phase 0..1 — the walls inhale on this, and so does the audio. */
  breath: number;
  spore:  number;
  wet:    number;
  glow:   number;

  bg:      RGB;
  key:     RGB;
  tint:    RGB;
  lantern: RGB;

  /** What the heading says in place of the section's name, where the blend has crossed into the next stage or the walk has stopped. */
  event?: SectionEvent;
}

/** What the look and the soundtrack read of the orchard: the stage, how far down, how sick, how it breathes. */
export type HollowOrchardView = Readonly<Pick<OrchardState, 'stageA' | 'descent' | 'rot' | 'breath'>>

interface LoopPlace {
  stageA:   number;
  stageB:   number;
  blend:    number;
  localZ:   number;
  stageLen: number;
  descent:  number;
}

/** The distance walked and the heartbeat's phase: the rest is a function of the distance. */
export interface HollowOrchardSnapshot {
  z:    number;
  beat: number;
}

/** Its slope — the tangent of the heading, so the camera can face down it. */
function pathDX (z: number): number {
  return Math.cos(z * PATH_K1) * PATH_A1 * PATH_K1 +
         Math.cos(z * PATH_K2) * PATH_A2 * PATH_K2
}

/** Its curvature, up to a factor — what the camera banks into. */
function pathDDX (z: number): number {
  return -Math.sin(z * PATH_K1) * PATH_A1 * PATH_K1 * PATH_K1 -
       Math.sin(z * PATH_K2) * PATH_A2 * PATH_K2 * PATH_K2
}

function stage (id: number): OrchardStage {
  return ORCHARD_STAGES[Math.max(0, Math.min(ORCHARD_STAGES.length - 1, id - 1))]
}

/** Which stage pair (and crossfade) a distance into the loop falls in. */
function placeInLoop (loopZ: number): LoopPlace {
  let stageA   = STAGE_NURSERY
  let stageB   = STAGE_NURSERY
  let blend    = 0
  let localZ   = loopZ
  let stageLen = ORCHARD_STAGES[0].len
  let descent  = 0

  if (loopZ < ABYSS_START_Z) {
    // --- Walking a scape. Crossfade over the last SCAPE_W units of the band. ---
    const idx = TRACK.locate(loopZ).section
    stageA   = idx + 1
    stageB   = idx + 2 // TRANSITION (6) hands over to THE BLOOM (7) — ids are contiguous
    stageLen = ORCHARD_STAGES[idx].len
    localZ   = loopZ - TRACK.starts[idx]
    blend    = smoothstep(stageLen - SCAPE_W, stageLen, localZ)
  }
  else {
    // --- Falling through the abyss. Six evenly-split slots. ---
    const abyssZ = loopZ - ABYSS_START_Z
    descent      = abyssZ / ABYSS_LEN

    const slotLen = ABYSS_LEN / ABYSS_SLOTS
    const slotF   = descent * ABYSS_SLOTS
    const slot    = Math.min(ABYSS_SLOTS - 1, Math.floor(slotF))
    const frac    = slotF - slot

    stageA   = STAGE_BLOOM + slot
    stageB   = STAGE_BLOOM + Math.min(slot + 1, ABYSS_SLOTS - 1)
    blend    = smoothstep(1 - PIECE_W, 1, frac)
    localZ   = frac * slotLen
    stageLen = slotLen
  }

  return { stageA, stageB, blend, localZ, stageLen, descent }
}

/**
 * The whole timeline as a pure function of distance walked.
 *
 * Both branches emit the same `(stageA, stageB, blend)` triple, so the shader
 * has exactly one dispatch path: evaluate A, and evaluate B only when the
 * crossfade is actually open.
 */
function getOrchardState (z: number): OrchardState {
  const loop  = Math.floor(z / ORCHARD_LOOP_Z)
  const loopZ = z - loop * ORCHARD_LOOP_Z

  const { stageA, stageB, blend, localZ, stageLen, descent } = placeInLoop(loopZ)

  const a = stage(stageA)
  const b = stage(stageB)

  // Decay escalation. Loops stack it; the abyss adds the rest within a loop.
  const rot = Math.min(1, loop * 0.33 + descent * 0.22)

  // Eased out, so the second loop already shows it and the fourth is drowning.
  const breachX = clamp01((z / ORCHARD_LOOP_Z - BREACH_FROM) / BREACH_LAPS)
  const breach  = 1 - (1 - breachX) * (1 - breachX)

  const eyeY = mix(a.eye, b.eye, blend)
  const fall = mix(a.fall, b.fall, blend)
  const sway = mix(a.sway, b.sway, blend)

  // The stall: once COMPOST has come around STALL_LOOP times it stops handing
  // you back to THE NURSERY. Speed reaches exactly zero before the band ends, so
  // z freezes and `loop` never increments again — liminal's endless finale with
  // no special case in the state machine, just an integrand that hits 0.
  // Everything else (breath, spores, iTime) keeps running: you stop, it doesn't.
  const stalled = loop >= STALL_LOOP && stageA === STAGE_COMPOST
  let speed     = mix(a.speed, b.speed, blend) * mix(1, 0.78, rot)
  if (stalled)
    speed = mix(speed, 0, smoothstep(0.86, 0.955, descent))

  // Breathing quickens in FRUITING BODY and HOST, and with rot.
  const fleshy    = stageA === STAGE_FRUITING || stageA === STAGE_HOST ? 1 : 0
  const breathHz  = mix(0.22, 0.52, Math.max(fleshy, rot * 0.6))
  const breath    = 0.5 + 0.5 * Math.sin(z * breathHz * 0.14)
  const breathAmp = 0.35 + 0.65 * Math.max(fleshy, rot)

  return {
    z,
    loopZ,
    loop,
    stageA,
    stageB,
    blend,
    localZ,
    stageLen,
    descent,
    rot,
    breach,
    speed,
    // Lateral position *within* the bent frame — the shader adds pathX(z) to it
    // to get world x, and centres the aisle on the same track.
    camX:  Math.sin(loopZ * 0.055) * sway + Math.sin(loopZ * 0.017) * sway * 0.6,
    eyeY,
    sway,
    fall,
    // Face down the route. The wobble that used to be the entire heading is
    // still here, now riding on top of a real turn.
    yaw:   Math.atan(pathDX(loopZ)) + Math.sin(loopZ * 0.021) * 0.1 * sway,
    pitch: -fall * 0.85,
    // Bank into the corner. Curvature, not heading: heading is periodic and
    // would roll the camera to one side for a third of the loop at a time.
    roll:  Math.sin(loopZ * 0.013) * 0.06 +
          fall * 0.1 * Math.sin(loopZ * 0.09) +
          Math.max(-0.11, Math.min(0.11, pathDDX(loopZ) * 7)) +
          breach * 0.1 * Math.sin(loopZ * 0.071) * Math.sin(loopZ * 0.023 + 1),
    bob:     Math.abs(Math.sin(loopZ * 0.55)) * 0.09 * (1 - fall) - 0.04,
    breath:  breath * breathAmp,
    spore:   clamp01(0.15 + fleshy * 0.25 + rot * 0.55 + (stageA === STAGE_CATHEDRAL ? 0.5 : 0)),
    wet:     clamp01(fleshy * 0.8 + rot * 0.5 + (stageA === STAGE_ROOTS ? 0.25 : 0)),
    glow:    clamp01(descent * 0.6 + rot * 0.4),
    // Palette lerps on the CPU so the shader carries no colour table at all,
    // then slides toward bruised violet as the rot escalates.
    bg:      lerp3(lerp3(lerp3(a.bg, b.bg, blend), [ 0.055, 0.02, 0.075 ], rot * 0.55), [ 0.07, 0.012, 0.01 ], breach * 0.6),
    key:     lerp3(a.key, b.key, blend),
    tint:    lerp3(lerp3(a.tint, b.tint, blend), [ 0.72, 0.28, 0.85 ], rot * 0.4),
    // The lanterns sicken with the rest of it, but stay the brightest thing
    // there, until the breach takes them and the lure is the red under it.
    lantern: lerp3(lerp3(lerp3(a.lantern, b.lantern, blend), [ 0.8, 0.5, 1 ], rot * 0.3), BREACH_RED, breach * 0.8),
    event:   eventOf(stalled && speed < 0.05, blend, stageB, b),
  }
}

/** The name is the stage's until the crossfade is half over, then the next one's: the heading follows what is on screen. Only the scapes are numbered. */
function eventOf (stopped: boolean, blend: number, stageB: number, b: OrchardStage): SectionEvent | undefined {
  if (stopped)
    return 'THE ABYSS — COMPOST (STOPPED)'
  return blend < 0.5 ? undefined : { title: b.name, number: stageB <= STAGE_TRANSIT ? stageB : null }
}

/**
 * One simulation instance per mount. The HOC steps it on the shared frame-capped
 * loop and reads uniforms() immediately after, so the shader always renders the
 * state this frame's integration produced.
 */
export function createHollowOrchardSimulation (): JourneySimulation<HollowOrchardSnapshot, HollowOrchardView> {
  let z     = 0
  let state = getOrchardState(0)

  // The heartbeat's phase, integrated so it can quicken without jumping.
  let beat = 0

  // Packed in place every frame, never reallocated.
  const out                                                          = HOLLOW_ORCHARD_UNIFORMS.create()
  const { uStage, uWalk, uCam, uLook, uPulse, uPath, uAisle, uRift } = out

  // The route's shape, uploaded rather than duplicated in GLSL. The shader needs
  // pathX at every *marched* z, not just the camera's, so it cannot be a scalar
  // — but it can be the four coefficients the CPU authored it from.
  set4(uPath, PATH_A1, PATH_K1, PATH_A2, PATH_K2)

  return {
    step (dt: number) {
      // Integrate before sampling: speed is a property of where you already are.
      z    += state.speed * Math.min(dt, 0.1)
      state = getOrchardState(z)
      beat += dt * BEAT_HZ * (1 + state.breach * 0.7)
    },

    uniforms (): Uniforms<typeof HOLLOW_ORCHARD_UNIFORMS> {
      uStage[0] = state.stageA
      uStage[1] = state.stageB
      uStage[2] = state.blend
      uStage[3] = state.localZ

      // loopZ, not z: the world is periodic, so staying inside one lap costs no
      // mantissa precision after an hour of walking.
      uWalk[0] = state.loopZ
      uWalk[1] = state.loop
      uWalk[2] = state.descent
      uWalk[3] = state.rot

      uCam[0] = state.camX
      uCam[1] = state.eyeY
      uCam[2] = state.fall
      uCam[3] = state.stageLen

      uLook[0] = state.yaw
      uLook[1] = state.pitch
      uLook[2] = state.roll
      uLook[3] = state.bob

      uPulse[0] = state.breath
      uPulse[1] = state.spore
      uPulse[2] = state.wet
      uPulse[3] = state.glow

      uAisle[0] = state.sway
      uAisle[1] = AISLE_R
      uAisle[2] = state.eyeY - AISLE_DY
      uAisle[3] = AISLE_HY

      // breach · warp amplitude · shaft strength · heartbeat. The double thump
      // sits inside the cycle, clear of the wrap, or the beat would step at it.
      const ph = beat % 1
      uRift[0] = state.breach
      uRift[1] = BREACH_WARP * state.breach ** 1.4
      uRift[2] = state.breach ** 1.5
      uRift[3] = Math.exp(-(((ph - 0.25) * 9) ** 2)) + 0.6 * Math.exp(-(((ph - 0.45) * 9) ** 2))

      set3(out.uBg, state.bg[0], state.bg[1], state.bg[2])
      set3(out.uKey, state.key[0], state.key[1], state.key[2])
      set3(out.uTint, state.tint[0], state.tint[1], state.tint[2])
      set3(out.uLantern, state.lantern[0], state.lantern[1], state.lantern[2])
      return out
    },

    state () {
      return state
    },

    snapshot () {
      return { z, beat }
    },

    restore (saved) {
      z     = saved.z
      beat  = saved.beat
      state = getOrchardState(z)
    },

    /** Distance walked, laps unwrapped. */
    position () {
      return z
    },

    event () {
      return state.event
    },

    /**
     * The stall, not merely the last stage: COMPOST on the stalling loop takes
     * a while to actually stop, and the signal should start going as the world
     * does rather than as it enters the room where it will.
     */
    ended () {
      return state.loop >= STALL_LOOP && state.stageA === STAGE_COMPOST && state.speed < 0.5
    },
  }
}
