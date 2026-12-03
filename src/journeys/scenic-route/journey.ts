// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { scene } from '𑁦/journey/render'
import { createScenicRouteAudio } from './audio'
import { SCENIC_TIMELINE, createScenicRouteSimulation } from './kinematics'
import { createScenicRouteScene } from './scene'
import { scenicDashboard, scenicLens, scenicLook } from './look'
import meta from './meta'


const continuity = {
  uRide:   'step', // piecewise constant per section (median step is zero)
  uLoop:   'step', // resets at the lap boundary (3102 -> 0.018 at 180 s)
  uCar:    'step', // resets at the lap boundary (0.12 -> 0.20 at 180 s)
  uSignal: 'step', // piecewise constant per section (median step is zero)
  uSun:    'step', // piecewise constant per section (median step is zero)
  uEnv:    'step', // resets at the lap boundary (-54.6 -> 5.6 at 180 s)
  uFogCol: 'step', // piecewise constant per section (median step is zero)
  uFloat:  'step', // piecewise constant per section (median step is zero)
  uFall:   'step', // piecewise constant per section (median step is zero)
} as const

const scenicRoute = defineJourney({
  meta,
  render:           scene(createScenicRouteScene, { hdr: false, msaa: true, effects: [ scenicLens, scenicDashboard ], look: scenicLook }),
  createAudio:      createScenicRouteAudio,
  createSimulation: createScenicRouteSimulation,
  timeline:         SCENIC_TIMELINE,
  continuity,
  cues:             { entry: { lap: 2 }, exit: 'signal', seam: { colour: [ 0.04, 0.035, 0.04 ], fog: 0.7, shape: 'doorway' }},
})

export default scenicRoute
