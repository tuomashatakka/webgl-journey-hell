// How long a journey has been over, counted once, the same way for every journey.
//
// The signal goes after a journey's ending (see signalLoss), and the seconds
// since it began are the one number everything about the failing picture is a
// function of. They are counted here, on the clock the simulation is stepped
// by (the settings-scaled dt, never a capped step of the simulation's own), and
// the clock is stepped wherever the simulation is: `?t=` replays a journey from
// zero without anyone watching, so a count kept by whoever happens to be
// looking would not survive a seek. Once started it only grows, so the age is
// monotonic and `terminal` sticky by construction.

import type { Ending } from './timeline'


/** All the clock carries between steps. */
export interface EndingState {
  begun:   boolean;
  elapsed: number;
}

export interface EndingClock {

  /** Seconds of journey time in the ending, past its hold; 0 before. */
  readonly age: number;

  /** Advance by `dt`. `position` is the route's, `ended` the simulation's own word (for an `event` ending). */
  step(dt: number, position: number, ended: boolean): void;

  snapshot(): EndingState;
  restore(state: EndingState): void;
}

export function createEndingClock (ending: Ending, lapLength: number): EndingClock {
  const at   = ending.kind === 'laps' ? ending.laps * lapLength : ending.kind === 'section' ? ending.afterLaps * lapLength : Infinity
  const hold = ending.kind === 'laps' ? ending.hold ?? 0 : 0

  let begun   = false
  let elapsed = 0

  return {
    get age () {
      return Math.max(0, elapsed - hold)
    },

    step (dt, position, ended) {
      begun ||= ending.kind === 'event' ? ended : position >= at
      if (begun)
        elapsed += dt
    },

    snapshot () {
      return { begun, elapsed }
    },

    restore (state) {
      begun   = state.begun
      elapsed = state.elapsed
    },
  }
}
