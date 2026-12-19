// A journey's precomputed timeline: its uniforms and marks walked headless from
// zero, the same walk `wjh sweep` and the continuity test make (continuity's
// walker), kept so the live overlay can show the sweep around any instant.
//
// The walk can only be extended forward, one step at a time, so a timeline is
// advanced in slices (`advance`) by the pump between frames and never all at
// once. Sample k of every series is the value at time (k + 1) * dt.

import { createWalker, kindOf } from '𐕣/journey/continuity'
import type { Channel, ContinuityKind } from '𐕣/journey/continuity'
import type { JourneyDefinition } from '𐕣/journey/definition'
import { emptyMarks, pushMarks } from './bands'
import type { MarkSamples } from './bands'


export interface Timeline {
  readonly dt: number;

  /** Steps walked so far. */
  readonly steps: number;

  /** Every uniform component walked so far. A persistent array: it grows in place. */
  readonly channels: Channel[];

  /** The marks of every step walked so far. */
  readonly marks: MarkSamples;

  /** Walks `count` more steps. */
  advance(count: number): void;

  /** How a channel is held (its continuity kind). */
  kindOf(channel: string): ContinuityKind;
}

export function createTimeline (definition: JourneyDefinition, dt: number): Timeline {
  const marks  = emptyMarks()
  const walker = createWalker(definition, dt, (_k, _t, m) => pushMarks(marks, m))
  return {
    dt,
    marks,
    get steps () {
      return walker.steps
    },
    get channels () {
      return walker.channels()
    },
    advance (count) {
      for (let i = 0; i < count; i++)
        walker.step()
    },
    kindOf: channel => kindOf(definition.continuity, channel),
  }
}

/**
 * The number of steps that covers `seconds`. Rounded through a tolerance, so
 * 300 s at 1/60 is 18000 steps and not 18001 for float error in the division.
 */
export function stepsFor (seconds: number, dt: number): number {
  return Math.ceil(seconds / dt - 1e-9)
}

/**
 * The value of a series at time `t`, interpolated between its samples: NaN
 * outside the walked range. Sample k is at (k + 1) * dt.
 */
export function sampleAt (values: ArrayLike<number>, dt: number, t: number): number {
  const n = values.length
  const f = t / dt - 1
  if (n === 0 || f < 0 || f > n - 1)
    return NaN

  const k = Math.min(Math.floor(f), n - 1)
  if (k === n - 1)
    return values[k]

  const frac = f - k
  return values[k] + (values[k + 1] - values[k]) * frac
}
