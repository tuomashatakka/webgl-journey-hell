// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { scene } from '𑁦/journey/render'
import { createLoopLineAudio } from './audio'
import { createLoopLineSimulation } from './kinematics'
import { createLoopLineScene } from './scene'
import meta from './meta'


const loopLine = defineJourney({
  meta,
  render:           scene(createLoopLineScene, { hdr: false, depth: false }),
  createAudio:      createLoopLineAudio,
  createSimulation: createLoopLineSimulation,
})

export default loopLine
