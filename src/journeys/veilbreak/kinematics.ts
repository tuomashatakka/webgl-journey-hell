// The simulation: the walk along the route. A position that only grows; the
// engine folds it into laps and sections (𑁦/journey/timeline), so this only
// keeps the uniforms the picture reads. Its state is one number, which is what
// the snapshot carries: a seek through snapshots restores it bit for bit.

import type { Uniforms } from '𑁦/glsl/uniforms'
import { createTrack } from '𑁦/journey/timeline'
import type { Place } from '𑁦/journey/timeline'
import type { JourneySimulation, Writable } from '𑁦/journey/types'
import { VEILBREAK_SPEED, VEILBREAK_TIMELINE } from './timeline'
import { VEILBREAK_UNIFORMS } from './uniforms'

/** Everything `step` carries from one call to the next. */
interface WalkState {
  distance: number;
}

/** What the look and a soundtrack read of the walk (`JourneySimulation.state`): typed, filled in place. */
export interface WalkView {
  readonly distance: number;
}

export function createVeilbreakSimulation (): JourneySimulation<WalkState, WalkView> {
  const track                    = createTrack(VEILBREAK_TIMELINE)
  const place: Place             = { lap: 0, section: 0, progress: 0, within: 0, ending: false }
  const out                      = VEILBREAK_UNIFORMS.create()
  const view: Writable<WalkView> = { distance: 0 }
  let distance = 0

  return {
    step (dt) {
      distance += VEILBREAK_SPEED * dt
    },

    position: () => distance,

    uniforms (): Uniforms<typeof VEILBREAK_UNIFORMS> {
      track.locate(distance, place)
      out.uPosition = distance
      out.uProgress = place.progress
      out.uSection  = place.section
      return out
    },

    state () {
      view.distance = distance
      return view
    },

    snapshot: () => ({ distance }),

    restore (saved) {
      distance = saved.distance
    },
  }
}
