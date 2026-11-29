// The journey, declared once: its page and the bare harness both run this.

import { defineJourney, shaderRenderer } from '@wjh/journey/definition'
import { createHollowOrchardAudio } from './audio'
import { createHollowOrchardSimulation } from './kinematics'
import { hollowOrchardFrag } from './shader'
import meta from './meta'


const hollowOrchard = defineJourney({
  meta,
  renderer:         shaderRenderer(hollowOrchardFrag),
  createAudio:      createHollowOrchardAudio,
  createSimulation: createHollowOrchardSimulation,
})

export default hollowOrchard
