// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { scene } from '𑁦/journey/render'
import { createStairwellAudio } from './audio'
import { createStairwellSimulation } from './kinematics'
import { stairwellLook, stairwellTear } from './look'
import { createStairwellRenderer } from './renderer'
import meta from './meta'


const stairwell = defineJourney({
  meta,
  render:           scene(createStairwellRenderer, { depth: false, effects: [ stairwellTear ], look: stairwellLook }),
  createAudio:      createStairwellAudio,
  createSimulation: createStairwellSimulation,
})

export default stairwell
