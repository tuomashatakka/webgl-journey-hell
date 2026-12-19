// The motion a ride shares when it goes round a closed curve: arc length that
// wraps at the lap line and counts the laps, the odometer, the step cap that
// keeps a backgrounded tab from teleporting, the lap band that ramps the
// journey's scalar across a decay span, and the km/h readout. A ride supplies
// its own speed law (an approach to a target, or an integral with drag and
// gravity) and keeps everything else about itself.

import { smootherstep } from '𐕣/math/scalar'

/** Hard clamp on the integration step, seconds. A backgrounded tab must not teleport. */
const MAX_STEP = 0.05

/**
 * `s` is the arc length along the loop in metres, `travelled` the total distance
 * ever covered (joints and audio ride on it), and `lapF` the lap count plus the
 * band's ramp: the one scalar everything that decays reads.
 */
export abstract class CurveRide {
  protected s = 0
  protected travelled = 0
  protected lap = 0
  protected lapF = 0

  /** The step to integrate: `dt` clamped to MAX_STEP. */
  protected capStep (dt: number): number {
    return Math.min(dt, MAX_STEP)
  }

  /** Move `distance` metres along a loop of `length`, counting a lap when the lap line is crossed. */
  protected advance (distance: number, length: number): void {
    this.s         += distance
    this.travelled += distance
    if (this.s >= length) {
      this.s -= length
      this.lap++
    }
  }

  /** lapF: the lap count plus the smootherstep across the band [s0, s1] metres. */
  protected bandLap (s0: number, s1: number): void {
    this.lapF = this.lap + smootherstep(s0, s1, this.s)
  }

  /** The speed the readout shows, metres a second. */
  protected abstract get metresPerSecond (): number

  detail (): string {
    return `${Math.round(this.metresPerSecond * 3.6)} KM/H`
  }
}
