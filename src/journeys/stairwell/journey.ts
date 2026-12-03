// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { scene } from '𑁦/journey/render'
import { createStairwellAudio } from './audio'
import { STAIRWELL_TIMELINE, createStairwellSimulation } from './kinematics'
import { stairwellLook, stairwellTear } from './look'
import { createStairwellRenderer } from './renderer'
import meta from './meta'


const continuity = {
  uSection:         'step', // section index: steps by one at each section boundary
  uSectionProgress: 'step', // resets to 0 at each section boundary (1.0 -> 0.0003 at 109 s)
  uSeam:            'step', // seam flag: steps between states
  uPrevSection:     'step', // section index: steps at each section boundary
  uNextSection:     'step', // section index: steps at each section boundary
  uFarSection:      'step', // section index: steps at each section boundary
  uLoop:            'step', // loop counter: steps at each lap
  uRupture:         'step', // phase flag: switches on at the rupture
  uDecay:           'step', // phase flag: switches on at the decay
  uPurgatory:       'step', // phase flag: switches on at the purgatory section
} as const

const stairwell = defineJourney({
  meta,
  render:           scene(createStairwellRenderer, { depth: false, effects: [ stairwellTear ], look: stairwellLook }),
  createAudio:      createStairwellAudio,
  createSimulation: createStairwellSimulation,
  timeline:         STAIRWELL_TIMELINE,
  continuity,
  cues:             { entry: { lap: 2 }, exit: 'signal', seam: { colour: [ 0.55, 0.55, 0.58 ], fog: 0.6, shape: 'horizon' }},
})

export default stairwell
