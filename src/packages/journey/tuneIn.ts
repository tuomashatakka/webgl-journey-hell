// Tuning in late: a journey met part of the way through, as the broadcast
// meets each of its programmes.
//
// A journey is an integrator, not a timeline, so the start of its third lap is
// not a number anyone wrote down: it is wherever the simulation gets to. This
// walks a fresh run forward at the transport's search step until its marks say
// the lap has begun, and hands over the run itself, already there, so nothing
// has to be replayed twice.

import { CONFIG } from '𐕣/config/config'
import { createRun } from './run'
import type { JourneyRun, RunDefinition } from './run'


export interface TunedIn {

  /** The run, stepped to `time`. */
  run: JourneyRun;

  /** Journey seconds at the start of the lap. */
  time: number;
}

/**
 * The journey at the start of lap `lap` (from zero), or wherever it stopped
 * advancing before getting there. Bounded by the transport's forward budget
 * per lap, so a journey whose laps never come cannot hang the page.
 */
export function tuneIn (definition: RunDefinition, lap: number): TunedIn {
  const run = createRun(definition)
  if (lap <= 0)
    return { run, time: 0 }

  const dt    = CONFIG.transport.searchDt
  const limit = CONFIG.transport.forwardBudget * lap
  let time    = 0
  for (let i = 1; i * dt <= limit; i++) {
    time = i * dt
    run.step(dt, time)

    const marks = run.marks(time)
    if (marks.loop >= lap || marks.terminal)
      break
  }
  return { run, time }
}
