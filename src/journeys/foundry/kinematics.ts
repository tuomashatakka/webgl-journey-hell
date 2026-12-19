// THE FOUNDRY — simulation driver + section timeline.
//
// Bridges physics.ts to the shader: owns one FoundryState, advances it on the
// shared frame loop, packs the result into uniform arrays, and derives the HUD
// section label. Unlike the other journeys the label is *not* a function of
// time — it is a function of what the lift is doing to you and, once you are on
// foot, of how far you have actually walked, so a slow-motion run reports the
// same sections in the same order.

import type { JourneySimulation, Writable } from '𐕣/journey/types'
import type { TimelineSpec } from '𐕣/journey/timeline'
import { set4 } from '𐕣/glsl/uniforms'
import type { Uniforms } from '𐕣/glsl/uniforms'
import { FOUNDRY_UNIFORMS } from './uniforms'
import { advance, createFoundryState, MODE_BOARD, pistonExtension } from './physics'
import { CYCLE_LEN, decayFor, LAP_ARC, SECTION_LEN, SPAN_ARC, SPAN_TILES, tileArc } from './physics/route'
import { MODE_BRAKE, OBLIVION_LOOP, shaftHeadFor } from './physics/cage'
import { MODE_FALL, MODE_OBLIVION, MODE_SETTLE, MODE_WALK } from './physics/constants'
import type { FoundryState } from './physics/types'

// Seven 36 m halls in a ring, each a distinct machine environment. The shader
// keys its geometry, corridor profile, rib/lamp cadence and palette off the same
// indices — SECTION_LEN is the single source of truth for where each one starts,
// and the seventh runs straight back into the first. The route ends where the
// pit has no floor: an event the physics reports, not a count of laps.
const HALL_NAMES = [ 'LOADING BAY', 'PISTON GALLERY', 'THE LONG RUN', 'COOLANT TIER', 'GEARWORKS', 'BRAKE RUN', 'FURNACE FLOOR' ]

export const FOUNDRY_TIMELINE: TimelineSpec = {
  lap:       HALL_NAMES.map(name => ({ name, length: SECTION_LEN })),
  ending:    { kind: 'event' },
  word:      'LOOP',
  bareFirst: true,
  numbering: 'SECTION',
}

/** Shown instead of the hall name while something drastic is happening. */
const EVENT_FALL     = 'THE CABLE PARTS'
const EVENT_SHOES    = 'EMERGENCY SHOES'
const EVENT_SLIPPING = 'THE SHOES WILL NOT HOLD'
const EVENT_LANDING  = 'THE GATE OPENS'
const EVENT_BOARD    = 'THE SHUTTER'
const EVENT_SPAN     = 'THE STEPPING STONES'
const EVENT_OBLIVION = 'THE PIT HAS NO FLOOR'

/**
 * What the look reads of the foundry: where in the hall (`z`) and how far into
 * the lap's decay, the cage's acceleration, how far the pit has been fallen, and
 * whether the walker is past saving.
 */
export interface FoundryView {
  readonly z:          number;
  readonly smoothLoop: number;
  readonly decay:      number;
  readonly cageA:      number;
  readonly fallen:     number;
  readonly doomed:     boolean;
}

/** The physics state and the carried sub-step remainder: all a step carries. */
export interface FoundrySnapshot {
  state: FoundryState;
  carry: number;
}

/**
 * True while the walker is out over the melt on the tumbling plate.
 *
 * Measured along the route rather than in z, for the same reason stepSpan is:
 * the crossing spends a third of its length going sideways, and in z alone the
 * middle of it is indistinguishable from standing on the lip.
 */
function onSpan (state: FoundryState): boolean {
  const arc = state.dist - (state.lapEnd - LAP_ARC)
  return arc >= tileArc(0) - 1 && arc <= tileArc(0) + SPAN_ARC + 1
}

/** The ride's own label, or '' once you are on foot. */
function rideEvent (state: FoundryState): string {
  if (state.mode === MODE_OBLIVION)
    return EVENT_OBLIVION
  if (state.mode === MODE_FALL)
    return EVENT_FALL
  if (state.mode === MODE_BRAKE)
    return state.loop >= OBLIVION_LOOP ? EVENT_SLIPPING : EVENT_SHOES
  if (state.mode === MODE_SETTLE)
    return EVENT_LANDING
  if (state.mode === MODE_BOARD)
    return EVENT_BOARD
  return ''
}

/**
 * What the heading says in place of the hall's name: an event overrides it but
 * keeps the section number, so you always know both where you are and what is
 * happening to you. The lift lands in the loading bay, so the whole drop reports
 * as section 1 — the journey opens on `SECTION 1: THE CABLE PARTS`. From the
 * second lap on it is prefixed with the lap count, because by then the halls are
 * no longer quite the ones you walked.
 */
function eventFor (state: FoundryState): string | undefined {
  const event = rideEvent(state)
  if (event)
    return event
  return state.mode === MODE_WALK && onSpan(state) ? EVENT_SPAN : undefined
}

/**
 * One simulation instance per mount. The HOC calls step() on the shared,
 * frame-capped loop and uniforms() immediately after, so the shader always
 * sees the state produced by the sub-steps of that same frame.
 */
export function createFoundrySimulation (): JourneySimulation<FoundrySnapshot, FoundryView> {
  const state = createFoundryState()
  let carry = 0

  const view: Writable<FoundryView> = { z: 0, smoothLoop: 0, decay: 0, cageA: 0, fallen: 0, doomed: false }

  // Scratch buffers — packed in place every frame, never reallocated.
  const out                                                                                                   = FOUNDRY_UNIFORMS.create()
  const { uWalk, uGait, uRide, uCage, uSim, uMech, uFall, uFold0, uFold1, uFold2, uFold3, uDebris, uDebrisQ } = out
  const folds                                                                                                 = [ uFold0, uFold1, uFold2, uFold3 ]

  return {
    step (dt: number) {
      carry = advance(state, dt, carry)
    },

    uniforms (): Uniforms<typeof FOUNDRY_UNIFORMS> {
      for (let i = 0; i < 6; i++) {
        const b         = state.debris[i]
        const o         = i * 4
        uDebris[o]      = b.px
        uDebris[o + 1]  = b.py
        uDebris[o + 2]  = b.pz
        uDebris[o + 3]  = b.scale
        uDebrisQ[o]     = b.qx
        uDebrisQ[o + 1] = b.qy
        uDebrisQ[o + 2] = b.qz
        uDebrisQ[o + 3] = b.qw
      }
      for (let i = 0; i < SPAN_TILES; i++)
        folds[i >> 2][i & 3] = state.fold[i]

      // The camera is in the cage for every phase but the walk, which is what
      // uRide.x switches: it moves the eye into the car and lets the shader skip
      // the corridor entirely while you are up the shaft.
      const riding = state.mode === MODE_WALK ? 0 : 1
      const doomed = state.mode === MODE_OBLIVION

      // Cyclic position, not total distance: the shader's world is periodic,
      // so keeping the camera inside one lap costs no precision after an hour.
      set4(uWalk, state.z, state.smoothLoop, decayFor(state.smoothLoop), state.roll)
      // The route's lateral offset rides in with the sway because the shader's
      // only consumer of that slot is the eye's x — the two are the same
      // number to everything downstream, and the sway alone was never it.
      set4(uGait, state.eyeY, state.sway + state.lateral, state.yaw, state.pitch)
      set4(uRide, riding, state.shutter, state.gate, state.modeTime)
      set4(uCage, state.y, state.cageV, state.cageA, state.mode)
      set4(uSim, state.shakeX, state.shakeY, state.spark, state.cableIntact ? 1 : 0)
      set4(uMech, state.crank, pistonExtension(state.crank), state.hook, state.chain)
      set4(uFall, state.fallen, doomed ? state.modeTime : 0, shaftHeadFor(state.loop), doomed ? 1 : 0)
      return out
    },

    state () {
      view.z          = state.z
      view.smoothLoop = state.smoothLoop
      view.decay      = decayFor(state.smoothLoop)
      view.cageA      = state.cageA
      view.fallen     = state.fallen
      view.doomed     = state.mode === MODE_OBLIVION
      return view
    },

    snapshot () {
      return { state: structuredClone(state), carry }
    },

    restore (saved) {
      Object.assign(state, structuredClone(saved.state))
      carry = saved.carry
    },

    /**
     * Laps unwrapped. `state.z` is already cyclic (the shader's world is
     * periodic), so the lap's own length is its ring.
     */
    position () {
      return state.loop * CYCLE_LEN + state.z
    },

    event () {
      return eventFor(state)
    },

    /** Nothing comes after the pit has no floor. */
    ended () {
      return state.mode === MODE_OBLIVION
    },
  }
}
