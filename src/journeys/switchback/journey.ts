// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { raymarch } from '𑁦/journey/render'
import { createSwitchbackAudio } from './audio'
import { createSwitchbackSimulation } from './kinematics'
import { switchbackFrag } from './shader'
import meta from './meta'


const switchback = defineJourney({
  meta,
  render:           raymarch(switchbackFrag, { hdr: false }),
  createAudio:      createSwitchbackAudio,
  createSimulation: createSwitchbackSimulation,
})

export default switchback
