// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { raymarch } from '𑁦/journey/render'
import { createNatatoriumAudio } from './audio'
import { createNatatoriumSimulation } from './kinematics'
import { natatoriumFrag } from './shader'
import meta from './meta'


const natatorium = defineJourney({
  meta,
  render:           raymarch(natatoriumFrag, { hdr: false }),
  createAudio:      createNatatoriumAudio,
  createSimulation: createNatatoriumSimulation,
})

export default natatorium
