// The journey, declared once: its page and the bare harness both run this.

import { defineJourney, geometryRenderer } from '@wjh/journey/definition'
import { createScenicRouteAudio } from './audio'
import { createScenicRouteSimulation } from './kinematics'
import { createScenicRouteScene } from './scene'
import meta from './meta'


const scenicRoute = defineJourney({
  meta,
  renderer:         geometryRenderer(createScenicRouteScene),
  createAudio:      createScenicRouteAudio,
  createSimulation: createScenicRouteSimulation,
})

export default scenicRoute
