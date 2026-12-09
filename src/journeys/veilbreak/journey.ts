// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𑁦/journey/definition'
import { raymarch } from '𑁦/journey/render'
import { createVeilbreakSimulation } from './kinematics'
import { veilbreakLook } from './look'
import meta from './meta'
import { veilbreakFrag } from './shader'
import { VEILBREAK_TIMELINE } from './timeline'


const veilbreak = defineJourney({
  meta,
  render:           raymarch(veilbreakFrag, { look: veilbreakLook }),
  createSimulation: createVeilbreakSimulation,
  timeline:         VEILBREAK_TIMELINE,
  continuity:       { uSection: 'step', uProgress: 'step' }, // indices and a wrap at the lap boundary: discrete by design
  cues:             { entry: { lap: 1 }, exit: 'signal', seam: { colour: [ 0.02, 0.03, 0.05 ], fog: 0.6, shape: 'void' }}, // the late broadcast: tuned in at lap 1, offered when the signal goes, torn away to the sky's dark
})

export default veilbreak
