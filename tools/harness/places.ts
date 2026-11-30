// Where a place on the route is in time: the first instant the route is at it.
//
// A simulation has no closed form for "where is section 3": position is an
// integral (natatorium's speed depends on where it already is), so the only way
// to know when a section starts is to walk there, the way a seek does. This
// walks a fresh run on the seek's fixed grid and stops at the first step that is
// at the place or past it. The dev panel's section and lap jumps and the perf
// lab's representative instants both come from here.

import type { JourneyDefinition } from '𑁦/journey/definition'
import { createRun } from '𑁦/journey/run'
import type { JourneyMarks } from '𑁦/journey/types'
import { CONFIG } from '𑁦/config/config'


/** A lap and a section of it, and how far through that section (0..1). */
export interface Place {
  lap:      number;
  section:  number;
  progress: number;
}

/** Whether the marks are at `place` or past it. Sections are in order within a lap, so this is monotonic. */
function reached (marks: JourneyMarks, place: Place): boolean {
  if (marks.loop !== place.lap)
    return marks.loop > place.lap
  if (marks.section !== place.section)
    return marks.section > place.section
  return marks.progress >= place.progress
}

/**
 * The first instant on the grid of `dt` at which the route is at `place`, or
 * null if it is not reached within the seek's step cap (CONFIG.transport).
 */
export function instantOf (journey: JourneyDefinition, place: Place, dt: number = 1 / 60): number | null {
  const run = createRun(journey)
  try {
    for (let i = 1; i <= CONFIG.transport.maxSeekSteps; i++) {
      const time = i * dt
      run.step(dt, time)
      if (reached(run.marks(time), place))
        return time
    }
    return null
  }
  finally {
    run.dispose()
  }
}
