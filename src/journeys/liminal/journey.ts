// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { createLiminalAudio } from './audio'
import { createLiminalSimulation } from './kinematics'
import { LIMINAL_BUILDS, createLiminalRenderer } from './renderer'
import meta from './meta'


const continuity = {
  uIteration: 'step', // integer iteration counter: steps by one per descent
} as const

const liminal = defineJourney({
  meta,
  render:           { builds: LIMINAL_BUILDS, mobileFrom: 1, hdr: false, create: createLiminalRenderer },
  createAudio:      createLiminalAudio,
  createSimulation: createLiminalSimulation,
  continuity,
})

export default liminal
