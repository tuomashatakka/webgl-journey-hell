// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { scene } from '𑁦/journey/render'
import { createScenicRouteAudio } from './audio'
import { createScenicRouteSimulation } from './kinematics'
import { createScenicRouteScene } from './scene'
import { scenicDashboard, scenicLens, scenicLook } from './look'
import meta from './meta'


const scenicRoute = defineJourney({
  meta,
  render:           scene(createScenicRouteScene, { hdr: false, msaa: true, effects: [ scenicLens, scenicDashboard ], look: scenicLook }),
  createAudio:      createScenicRouteAudio,
  createSimulation: createScenicRouteSimulation,
})

export default scenicRoute
