// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { raymarch } from '𑁦/journey/render'
import { createNatatoriumAudio } from './audio'
import { createNatatoriumSimulation } from './kinematics'
import { natatoriumFrag } from './shader'
import { natatoriumLook, natatoriumTeal } from './look'
import meta from './meta'


const natatorium = defineJourney({
  meta,
  render:           raymarch(natatoriumFrag, { effects: [ natatoriumTeal ], look: natatoriumLook }),
  createAudio:      createNatatoriumAudio,
  createSimulation: createNatatoriumSimulation,
})

export default natatorium
