// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { raymarch } from '𑁦/journey/render'
import { createSwitchbackAudio } from './audio'
import { createSwitchbackSimulation } from './kinematics'
import { switchbackFrag } from './shader'
import { switchbackLift, switchbackLook } from './look'
import meta from './meta'


const switchback = defineJourney({
  meta,
  render:           raymarch(switchbackFrag, { effects: [ switchbackLift ], look: switchbackLook }),
  createAudio:      createSwitchbackAudio,
  createSimulation: createSwitchbackSimulation,
})

export default switchback
