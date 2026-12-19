import type { JourneySimulation, Writable } from '𐕣/journey/types'
import { set4 } from '𐕣/glsl/uniforms'
import type { Uniforms } from '𐕣/glsl/uniforms'
import { clamp01, mix } from '𐕣/math/scalar'
import { detailFor, eventFor, getSwitchbackState } from './kinematics/state'
import { SWITCHBACK_UNIFORMS } from './uniforms'
import { assertRouteSane } from './kinematics/check'
import { FALL_START, liftAt } from './kinematics/route'
import { DRAG, G, ROLL_RES, TYPE_FALL, V_MAX, V_MIN } from './kinematics/constants'

/** Eye height above the rail head, sitting in the cart. */
const EYE = 1.15

/** Arc length, speed and the head's roll: the state is a function of the three. */
export interface SwitchbackSnapshot {
  s:    number;
  v:    number;
  roll: number;
}

/**
 * One simulation instance per mount. Stepped on the shared frame-capped loop,
 * read immediately after, so the frame renders the state this step produced.
 */
/**
 * What the look and the soundtrack read of the ride: how far round the lap it
 * is and how fast, the chain, the bank, how far into the shaft (and how fast
 * past the ride's own), and what kind of room it is in.
 */
export interface SwitchbackView {
  readonly phase:       number;
  readonly speed:       number;
  readonly lapF:        number;
  readonly chain:       number;
  readonly bank:        number;
  readonly fall:        number;
  readonly fallSpeed:   number;
  readonly sectionType: number;
}

/** Speed *past* what the ride was ever capable of, 0..1 (`uFall.y`). */
const fallSpeedOf = (speed: number): number => clamp01(Math.log2(1 + Math.max(0, speed - V_MAX) / 20) / 8)

export function createSwitchbackSimulation (): JourneySimulation<SwitchbackSnapshot, SwitchbackView> {
  let s    = 0
  let v    = 9
  let roll = 0

  let state = getSwitchbackState(0, v, 0)

  if (process.env.NODE_ENV !== 'production') {
    const problems = assertRouteSane()
    for (const p of problems)
      console.warn('[switchback route]', p)
  }

  const view: Writable<SwitchbackView> = { phase: 0, speed: 0, lapF: 0, chain: 0, bank: 0, fall: 0, fallSpeed: 0, sectionType: 0 }

  const out                                                                  = SWITCHBACK_UNIFORMS.create()
  const { uSecA, uSecB, uSecC, uBend, uCart, uRide, uAtm, uSun, uUp, uFall } = out

  return {
    step (dt: number) {
      const h = Math.min(dt, 0.05)

      if (s >= FALL_START) {
        // Nothing is holding it any more. No drag term and no ceiling: the shaft
        // has no bottom in it and the speed has no limit, which is the whole of
        // what this section is for. Everything downstream is a pure function of
        // s, so a seek still reproduces it exactly.
        v += G * Math.sin(-state.grade) * h
        s += v * h
        roll  = state.headRoll
        state = getSwitchbackState(s, v, roll)
        return
      }

      const chain = liftAt(s)
      if (chain > 0) {
        // A chain (or a brake fin) does not accelerate you, it *takes* you: the
        // dog is either engaged or it is not. An exponential approach with a
        // half-second constant is what that sounds and looks like from inside.
        //
        // But it takes you less every lap. This — not the drag and not the
        // grades — is what actually held the ride down: the brake at the
        // platform pinned the cart back to walking pace once a lap however fast
        // it arrived, so no amount of tipping the descents over made the ride
        // faster than one section's worth of runway. By the last lap the dog is
        // not catching and the fins are not gripping, and the cart carries what
        // it has straight through the station.
        const grip   = Math.max(0, 1 - state.lapF * 0.3)
        const target = chain * (1 + state.lapF * 0.5)
        v += (target - v) * (1 - Math.exp(-h / 0.55)) * grip
      }
      else {
        const g = state.grade
        // Drag falls off per lap: the ride is not getting faster because anything
        // pushes it, but because less and less is slowing it down.
        //
        // It has to fall off *hard*, or the pitch-over is cosmetic. Quadratic
        // drag sets a terminal velocity of sqrt(g sin θ / k), and at the old
        // rate that number barely moved — the fourth lap descended at seventy-
        // eight degrees and still ran at a hundred and fifty, which looks like a
        // steep track being ridden slowly rather than like a railway coming
        // apart. At this rate it stops binding altogether by the last lap, and
        // what limits the speed there is the honest one — how much height a lap
        // has in it. The fourth is descending at seventy-eight degrees for four
        // hundred and ninety metres of arc, and arrives at about eighty-five
        // percent of what falling that far would give you.
        const drag = DRAG / (1 + state.lapF * 2.4)
        v += (-G * Math.sin(g) - drag * v * v - ROLL_RES * G * Math.cos(g)) * h
      }

      // The ceiling lifts every lap, and lifts out of the way: a railway this
      // far over is no longer one a 26 m/s cap describes, and past the second
      // lap the cap should not be the thing deciding the speed — the height of
      // the drop should be. It stays only as a guard against a bad table.
      v = Math.max(V_MIN, Math.min(V_MAX * (1 + state.lapF * 1.1), v))
      s += v * h
      roll  = state.headRoll
      state = getSwitchbackState(s, v, roll)
    },

    uniforms (): Uniforms<typeof SWITCHBACK_UNIFORMS> {
      for (let i = 0; i < 3; i++) {
        const slot = state.slots[i]
        const o    = i * 4

        uSecA[o]     = slot.z0
        uSecA[o + 1] = slot.z1
        uSecA[o + 2] = slot.type
        uSecA[o + 3] = slot.bore

        uSecB[o]     = slot.ceilH
        uSecB[o + 1] = slot.floorD
        uSecB[o + 2] = slot.lamp
        uSecB[o + 3] = mix(slot.grime, 1, state.decay * 0.6)

        uSecC[o]     = slot.sky
        uSecC[o + 1] = slot.id
        // Folded here rather than in GLSL so the failure curve exists once. A
        // room's lamps go out as the laps pile up and as its own grime rises,
        // and a neighbour seen through a portal has to be lit by *its* answer,
        // not by the one the cart happens to be standing in.
        uSecC[o + 2] = Math.max(0, 1 - state.lightFail * (0.6 + slot.grime * 0.8))
        uSecC[o + 3] = slot.lampY
      }

      set4(uBend, state.bend.ax, state.bend.bx, state.bend.ay, state.bend.by)

      set4(uCart, state.phase, state.speed, state.lapF, EYE)

      set4(uRide, state.lookYaw, state.lookPitch + state.joltY, state.headRoll + state.joltX, state.chain)

      // Speed *past* what the ride was ever capable of. uCart.y already pins the
      // shader's lens widening at 20 m/s, so this is the term that keeps saying
      // something after the fall has left every previous number behind.
      //
      // Logarithmic, because the fall is unbounded and a linear map saturates
      // fifteen seconds in — after which the picture stops acknowledging speed
      // at exactly the point the speed becomes the only thing happening.
      set4(uFall, state.fall, fallSpeedOf(state.speed), state.twist, state.crack)

      set4(uAtm, state.lightFail, state.decay, state.grade, state.bank)

      set4(uSun, state.sun[0], state.sun[1], state.sun[2], 1)

      set4(uUp, state.up[0], state.up[1], state.up[2], state.slots[1].sky)

      return out
    },

    state () {
      view.phase       = state.phase
      view.speed       = state.speed
      view.lapF        = state.lapF
      view.chain       = state.chain
      view.bank        = state.bank
      view.fall        = state.fall
      view.fallSpeed   = fallSpeedOf(state.speed)
      view.sectionType = state.slots[1].type
      return view
    },

    snapshot () {
      return { s, v, roll }
    },

    restore (saved) {
      s     = saved.s
      v     = saved.v
      roll  = saved.roll
      state = getSwitchbackState(s, v, roll)
    },

    detail () {
      return detailFor(state)
    },

    event () {
      return eventFor(state)
    },

    /** Arc length run, laps unwrapped; past the last lap it is the shaft's. */
    position () {
      return s
    },
  }
}
