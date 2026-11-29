// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { scene } from '𑁦/journey/render'
import { createFoundrySimulation } from './kinematics'
import { createFoundryRenderer } from './renderer'
import { foundryEffects, foundryLook } from './look'
import meta from './meta'


const foundry = defineJourney({
  meta,
  render:           scene(createFoundryRenderer, { depth: false, effects: foundryEffects, look: foundryLook }),
  createSimulation: createFoundrySimulation,
})

export default foundry
