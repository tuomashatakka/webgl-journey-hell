// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { raymarch } from '𑁦/journey/render'
import { createHollowOrchardAudio } from './audio'
import { createHollowOrchardSimulation } from './kinematics'
import { hollowOrchardFrag } from './shader'
import meta from './meta'


const hollowOrchard = defineJourney({
  meta,
  render:           raymarch(hollowOrchardFrag, { hdr: false }),
  createAudio:      createHollowOrchardAudio,
  createSimulation: createHollowOrchardSimulation,
})

export default hollowOrchard
