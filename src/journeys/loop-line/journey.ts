// The journey, declared once: its page and the bare harness both run this.

import { defineJourney, geometryRenderer } from '@wjh/journey/definition'
import { createLoopLineAudio } from './audio'
import { createLoopLineSimulation } from './kinematics'
import { createLoopLineScene } from './scene'
import meta from './meta'


const loopLine = defineJourney({
  meta,
  renderer:         geometryRenderer(createLoopLineScene),
  createAudio:      createLoopLineAudio,
  createSimulation: createLoopLineSimulation,
})

export default loopLine
