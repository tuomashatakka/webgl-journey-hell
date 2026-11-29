// The journey, declared once: its page and the bare harness both run this.

import { defineJourney, passRenderer } from '@wjh/journey/definition'
import { createFoundrySimulation } from './kinematics'
import { createFoundryRenderer } from './renderer'
import meta from './meta'


const foundry = defineJourney({
  meta,
  renderer:         passRenderer(createFoundryRenderer),
  createSimulation: createFoundrySimulation,
})

export default foundry
