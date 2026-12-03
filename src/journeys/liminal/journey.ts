// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { raymarch } from '𑁦/journey/render'
import { createLiminalAudio } from './audio'
import { LIMINAL_TIMELINE, createLiminalSimulation } from './kinematics'
import { liminalLens, liminalLook, liminalScreen } from './look'
import { LIMINAL_BUILDS } from './shaders'
import meta from './meta'


const continuity = {
  uIteration: 'step', // integer iteration counter: steps by one per descent
} as const

const liminal = defineJourney({
  meta,
  render: raymarch(LIMINAL_BUILDS[0], {
    lite:         LIMINAL_BUILDS.slice(1),
    checkerboard: true,
    premarch:     true,
    effects:      [ liminalLens, liminalScreen ],
    look:         liminalLook,
  }),
  createAudio:      createLiminalAudio,
  createSimulation: createLiminalSimulation,
  timeline:         LIMINAL_TIMELINE,
  continuity,
  cues:             { entry: { lap: 2 }, exit: 'signal', seam: { colour: [ 0.02, 0.03, 0.04 ], fog: 0.7, shape: 'void' }},
})

export default liminal
