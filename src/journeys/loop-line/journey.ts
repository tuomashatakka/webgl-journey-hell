// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𐕣/journey/definition'
import { scene } from '𐕣/journey/render'
import { createLoopLineAudio } from './audio'
import { LOOP_LINE_TIMELINE, createLoopLineSimulation } from './kinematics'
import { createLoopLineScene } from './scene'
import { loopLineLook, loopLineStreak } from './look'
import meta from './meta'


const continuity = {
  uRide:  'step', // piecewise constant per section (median step is zero)
  uDecay: 'step', // piecewise constant per section (median step is zero)
  uLoop:  'step', // resets at the lap boundary (2081 -> 0.035 at 141 s)
  uBay:   'step', // piecewise constant per section (median step is zero)
} as const

const loopLine = defineJourney({
  meta,
  render:           scene(createLoopLineScene, { msaa: true, effects: [ loopLineStreak ], look: loopLineLook }),
  createAudio:      createLoopLineAudio,
  createSimulation: createLoopLineSimulation,
  timeline:         LOOP_LINE_TIMELINE,
  continuity,
  cues:             { entry: { lap: 3 }, exit: 'signal', seam: { colour: [ 0.62, 0.68, 0.78 ], fog: 0.5, shape: 'horizon' }},
})

export default loopLine
