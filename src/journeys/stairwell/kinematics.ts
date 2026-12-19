// smootherstep, not smoothstep, wherever an act hands over: zeroing the second
// derivative as well is what removed the kick as a blend opened and closed.
import type { JourneySimulation, SectionEvent, Writable } from '𐕣/journey/types'
import { createTrack } from '𐕣/journey/timeline'
import type { TimelineSpec } from '𐕣/journey/timeline'
import type { Uniforms } from '𐕣/glsl/uniforms'
import { STAIRWELL_UNIFORMS } from './uniforms'
import { clamp01, smoothstep } from '𐕣/math/scalar'


export const LOOP_LENGTH = 500
export const LOOP_COUNT = 4

/**
 * Where the anthology stops repeating. Past this there is no fifth traversal —
 * the fall at the end of the fourth shear horizon delivers you into purgatory
 * instead, and purgatory does not end.
 */
export const PURGATORY_START = LOOP_LENGTH * LOOP_COUNT

/** One circuit of the residue. It re-enters itself, so this is a period, not a length. */
export const PURGATORY_LENGTH = 260

/**
 * Half the length of the tunnel through the wall at every seam. The renderer
 * and the shader read it from here, so the place the stair blends its slope,
 * the place the sky changes and the place the act changes are one place.
 */
export const SEAM_HALF = 9

/** Units over which the fall's aftermath settles into the drift. */
const PURGATORY_SETTLE = 30

/** Units over which the residue finishes taking the colour out of the world. */
const PURGATORY_BLOOM = 60

/** Speed at the exact instant the fall ends. Both sides of the seam use it. */
const PURGATORY_ENTRY_SPEED = 1

/** Steady-state walking pace in purgatory. Slower than any act; nothing is arrived at. */
const PURGATORY_DRIFT = 1.6

/** How much of the residue has bled into the world by the last traversal. */
const MAX_BLEED = 0.73

export const STAIRWELL_SECTIONS: readonly StairwellSection[] = [
  { id: 0, start: 0, end: 70, speed: 6.2, name: 'THE SPILLWAY THRESHOLD', short: 'spillway' },
  { id: 1, start: 70, end: 155, speed: 4.2, name: 'PROTEAN WEATHER BRIDGE', short: 'storm' },
  { id: 2, start: 155, end: 235, speed: 5.4, name: 'THE TURBINE CANYON', short: 'turbines' },
  { id: 3, start: 235, end: 325, speed: 5, name: 'CONVEYOR ESCARPMENT', short: 'quarry' },
  { id: 4, start: 325, end: 410, speed: 4.6, name: 'THE COOLING FIELD', short: 'cooling' },
  { id: 5, start: 410, end: 500, speed: 4.1, name: 'THE SHEAR HORIZON', short: 'shear' },
] as const

/**
 * The terminal act. Kept out of STAIRWELL_SECTIONS because that table is the
 * *anthology* — six acts that tile one 500-unit traversal exactly, which is
 * what assertStairwellRoute checks. Purgatory is not part of the loop; it is
 * what is left when the loop stops.
 */
const PURGATORY_SECTION: StairwellSection = {
  id:    6,
  start: 0,
  end:   PURGATORY_LENGTH,
  speed: PURGATORY_DRIFT,
  name:  'PURGATORY',
  short: 'purgatory',
}

/**
 * Four traversals of the six acts, then purgatory, which does not end and is
 * not left. Acts are numbered in Roman; the lap is counted as a loop.
 */
export const STAIRWELL_TIMELINE: TimelineSpec = {
  lap:       STAIRWELL_SECTIONS.map(section => ({ name: section.name, length: section.end - section.start })),
  ending:    { kind: 'section', afterLaps: LOOP_COUNT, section: { name: PURGATORY_SECTION.name, length: PURGATORY_LENGTH }},
  word:      'LOOP',
  numbering: 'ROMAN',
}

const TRACK = createTrack(STAIRWELL_TIMELINE)

export interface StairwellSection {
  id:    number;
  start: number;
  end:   number;
  speed: number;
  name:  string;
  short: string;
}

export interface StairwellState {
  z:               number;
  loop:            number;
  loopProgress:    number;
  section:         StairwellSection;
  sectionProgress: number;

  /**
   * How deep in a seam's tunnel the walker is: 1 at the wall's midline (which
   * is where one act hands to the next), falling to 0 at the portals. The
   * same either side of the handover, by construction.
   */
  seam: number;

  /**
   * The acts either side, for the renderer: the next one is visible through
   * the far portal, and so is its own far wall, with the act after that
   * framed in the bore.
   */
  prevSection: number;
  nextSection: number;
  farSection:  number;

  /**
   * Traversal damage, normalised to 0..1 across the four loops. Kept as the
   * headline number because the audio graph and the SPEC are both written
   * against it; `decay` is the underlying continuous quantity.
   */
  rupture: number;

  /**
   * The eased traversal counter, 0..LOOP_COUNT — the same shape liminal uses
   * for its own decay (`smoothLoop = loop + smoothstep(400, 500, z)`). Every
   * rupture effect scales off this rather than off the integer loop, so the
   * damage arrives as a ramp instead of a step at the reset.
   */
  decay: number;

  /**
   * How far the residue has taken hold, 0..1. Non-zero from the second
   * traversal onward — purgatory is not somewhere you arrive, it is something
   * that has been leaking backwards into the route the whole time.
   */
  purgatory: number;

  finale:            number;
  inPurgatory:       boolean;
  purgatoryLap:      number;
  purgatoryProgress: number;
}

/** The distance walked: everything else is a function of it. */
export interface StairwellSnapshot {
  z: number;
}

/**
 * What the renderer, the look and the soundtrack read of the stairwell: the act
 * the walker is in (`section`, the section's id) and how far through it, the
 * acts either side and beyond, how deep in a seam's tunnel, and the damage.
 */
export interface StairwellView {
  readonly section:         number;
  readonly sectionProgress: number;
  readonly seam:            number;
  readonly prevSection:     number;
  readonly nextSection:     number;
  readonly farSection:      number;
  readonly rupture:         number;
  readonly purgatory:       number;
  readonly finale:          number;
}

function seamDepth (localZ: number, length: number): number {
  const d = Math.min(localZ, length - localZ)
  return 1 - smoothstep(0, SEAM_HALF, d)
}


export function getStairwellState (z: number): StairwellState {
  const safeZ = Math.max(0, z)

  if (safeZ >= PURGATORY_START) {
    const depth  = safeZ - PURGATORY_START
    const lap    = Math.floor(depth / PURGATORY_LENGTH)
    const localZ = depth - lap * PURGATORY_LENGTH

    return {
      z:                 safeZ,
      loop:              LOOP_COUNT - 1,
      loopProgress:      1,
      section:           PURGATORY_SECTION,
      sectionProgress:   localZ / PURGATORY_LENGTH,
      seam:              seamDepth(localZ, PURGATORY_LENGTH),
      prevSection:       lap === 0 ? 5 : 6,
      nextSection:       6,
      farSection:        6,
      rupture:           1,
      decay:             LOOP_COUNT,
      purgatory:         MAX_BLEED + (1 - MAX_BLEED) * smoothstep(0, PURGATORY_BLOOM, depth),
      // The fall is over the moment you are here. It releases rather than cuts,
      // so the camera pitch and the broken path unwind instead of snapping —
      // but quickly, over about ten seconds of drift. Held longer, the finale's
      // narrowed field of view and downward pitch leave you staring at the floor
      // through the whole entry into the residue.
      finale:            1 - smoothstep(0, 14, depth),
      inPurgatory:       true,
      purgatoryLap:      lap,
      purgatoryProgress: localZ / PURGATORY_LENGTH,
    }
  }

  const loop         = Math.floor(safeZ / LOOP_LENGTH)
  const localZ       = safeZ - loop * LOOP_LENGTH
  const section      = STAIRWELL_SECTIONS[TRACK.locate(localZ).section]
  const sectionLen   = section.end - section.start
  const sectionLocal = localZ - section.start
  const progress     = clamp01(sectionLocal / sectionLen)
  const loopProgress = clamp01(localZ / LOOP_LENGTH)

  // The eased traversal counter. Ramping over the closing fifth of the loop —
  // rather than over the tail of the sixth act alone, as it used to — is what
  // makes the reset arrive as a slide instead of a step.
  const decay  = loop + smoothstep(0.8, 1, loopProgress)
  const next   = actAfter(section.id, loop)
  const finale = loop === LOOP_COUNT - 1 && section.id === 5
    ? smoothstep(0.04, 0.96, progress)
    : 0

  return {
    z:                 safeZ,
    loop,
    loopProgress,
    section,
    sectionProgress:   progress,
    seam:              seamDepth(sectionLocal, sectionLen),
    prevSection:       section.id === 0 ? 5 : section.id - 1,
    nextSection:       next,
    farSection:        actAfter(next, section.id === 5 ? loop + 1 : loop),
    rupture:           Math.min(1, decay / (LOOP_COUNT - 1)),
    decay,
    purgatory:         clamp01(decay / LOOP_COUNT) * MAX_BLEED,
    finale,
    inPurgatory:       false,
    purgatoryLap:      0,
    purgatoryProgress: 0,
  }
}

/**
 * The act after `id` on traversal `loop`. The last act of the last traversal
 * does not hand back to the spillway: its far wall opens on the residue, and
 * the residue only ever opens on more of itself.
 */
function actAfter (id: number, loop: number): number {
  if (id >= 6)
    return 6
  if (id === 5)
    return loop === LOOP_COUNT - 1 ? 6 : 0
  return id + 1
}

export function getWalkSpeed (z: number): number {
  const state = getStairwellState(z)

  if (state.inPurgatory) {
    const depth = state.z - PURGATORY_START
    // A slow, uneven drift. Sine of distance rather than of time, so the pace
    // at a given point is the same on every replay — the seek depends on it.
    const drift = PURGATORY_DRIFT + 0.22 * Math.sin(depth * 0.037)
    return PURGATORY_ENTRY_SPEED +
      (drift - PURGATORY_ENTRY_SPEED) * smoothstep(0, PURGATORY_SETTLE, depth)
  }

  let speed = state.section.speed
  speed *= 1 - 0.22 * smoothstep(0.82, 1, state.sectionProgress)

  // Leave each tunnel at the pace you went into it, and settle to this act's
  // over its first stretch: the pace and its rate of change are continuous
  // across every switch of act. (It used to step at the midline, which the
  // eye reads as a hitch even where the picture is seamless.)
  if (state.loop > 0 || state.section.id > 0) {
    const entry = STAIRWELL_SECTIONS[state.prevSection].speed * 0.78
    speed = entry + (speed - entry) * smoothstep(0, 0.18, state.sectionProgress)
  }

  if (state.loop === LOOP_COUNT - 1 && state.section.id === 5) {
    const fall = smoothstep(0.18, 0.52, state.sectionProgress) *
      (1 - smoothstep(0.68, 0.98, state.sectionProgress))
    speed = speed * (1 - state.finale * 0.32) + fall * 7.5

    // Land exactly on the purgatory entry speed rather than decaying toward a
    // standstill. The seam between the fall and the drift has to be continuous
    // in the first derivative too, or the scan picks it up as a discontinuity.
    speed += (PURGATORY_ENTRY_SPEED - speed) * smoothstep(0.72, 1, state.sectionProgress)
  }

  return Math.max(0.08, speed)
}

/** What the heading says in place of the act's name: the residue's circuits, and the fall that delivers you to it. The numeral stays. */
export function eventFor (state: StairwellState): SectionEvent | undefined {
  if (state.inPurgatory)
    return { title: `PURGATORY · ∞${String(state.purgatoryLap + 1).padStart(2, '0')}`, lap: LOOP_COUNT + state.purgatoryLap }
  return state.finale > 0.76 ? { title: 'THE WORLD COMES APART', bare: true } : undefined
}

export function assertStairwellRoute (): string[] {
  const failures: string[] = []
  let cursor = 0
  for (const section of STAIRWELL_SECTIONS) {
    if (section.start !== cursor)
      failures.push(`${section.short}: starts at ${section.start}, expected ${cursor}`)
    if (section.end <= section.start)
      failures.push(`${section.short}: non-positive length`)
    cursor = section.end
  }
  if (cursor !== LOOP_LENGTH)
    failures.push(`route ends at ${cursor}, expected ${LOOP_LENGTH}`)
  return failures
}

export function createStairwellSimulation (): JourneySimulation<StairwellSnapshot, StairwellView> {
  let z = 0

  const out                           = STAIRWELL_UNIFORMS.create()
  const view: Writable<StairwellView> = { section: 0, sectionProgress: 0, seam: 0, prevSection: 0, nextSection: 0, farSection: 0, rupture: 0, purgatory: 0, finale: 0 }

  return {
    step (dt) {
      if (!Number.isFinite(dt) || dt <= 0)
        return

      z += getWalkSpeed(z) * dt
    },

    uniforms (): Uniforms<typeof STAIRWELL_UNIFORMS> {
      const state = getStairwellState(z)

      out.uPlayerZ         = state.z
      out.uSection         = state.section.id
      out.uSectionProgress = state.sectionProgress
      out.uSeam            = state.seam
      out.uPrevSection     = state.prevSection
      out.uNextSection     = state.nextSection
      out.uFarSection      = state.farSection
      out.uLoop            = state.loop
      out.uRupture         = state.rupture
      out.uDecay           = state.decay
      out.uPurgatory       = state.purgatory
      out.uFinale          = state.finale
      return out
    },

    state () {
      const state = getStairwellState(z)

      view.section         = state.section.id
      view.sectionProgress = state.sectionProgress
      view.seam            = state.seam
      view.prevSection     = state.prevSection
      view.nextSection     = state.nextSection
      view.farSection      = state.farSection
      view.rupture         = state.rupture
      view.purgatory       = state.purgatory
      view.finale          = state.finale
      return view
    },

    event () {
      return eventFor(getStairwellState(z))
    },

    snapshot () {
      return { z }
    },

    restore (saved) {
      z = saved.z
    },

    /** Distance walked, laps unwrapped: four traversals, then the residue. */
    position () {
      return z
    },
  }
}
