// Tuning in late: a journey met part of the way through, as the broadcast
// meets each of its programmes.
//
// A journey is an integrator, not a timeline, so the start of its third lap is
// not a number anyone wrote down: it is wherever the simulation gets to. This
// walks a fresh simulation forward at the transport's replay step until its
// marks say the lap has begun, and hands over the simulation itself, already
// there, so nothing has to be replayed twice. A journey with no simulation is
// walked through its `marksAt` the same way.

import { CONFIG } from '@wjh/config/config'
import type { JourneyDefinition } from './definition'
import type { JourneySimulation } from './types'


export interface TunedIn {

  /** The simulation, stepped to `time`; null for a journey without one. */
  sim: JourneySimulation | null;

  /** Journey seconds at the start of the lap. */
  time: number;
}

/**
 * The journey at the start of lap `lap` (from zero), or wherever it stopped
 * advancing before getting there. Bounded by the transport's forward budget
 * per lap, so a journey whose laps never come cannot hang the page.
 */
export function tuneIn (definition: Pick<JourneyDefinition, 'createSimulation' | 'marksAt'>, lap: number): TunedIn {
  const sim = definition.createSimulation?.() ?? null
  if (lap <= 0)
    return { sim, time: 0 }

  const dt    = CONFIG.transport.seekDt
  const limit = CONFIG.transport.forwardBudget * lap
  let time    = 0
  for (let i = 1; i * dt <= limit; i++) {
    time = i * dt
    sim?.step(dt, time)

    const marks = sim?.marks?.() ?? definition.marksAt?.(time)
    if (!marks || marks.loop >= lap || marks.terminal)
      break
  }
  return { sim, time }
}
