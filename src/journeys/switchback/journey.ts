// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𐕣/journey/definition'
import { raymarch } from '𐕣/journey/render'
import { createSwitchbackAudio } from './audio'
import { createSwitchbackSimulation } from './kinematics'
import { SWITCHBACK_TIMELINE } from './kinematics/route'
import { SWITCHBACK_BUILDS } from './shader'
import { switchbackLift, switchbackLook } from './look'
import meta from './meta'


const continuity = {
  uSecA: 'step', // section table: constant within a section, rewritten at the boundary
  uSecB: 'step', // section table: constant within a section, rewritten at the boundary
  uSecC: 'step', // section table: constant within a section, rewritten at the boundary
  uCart: 'step', // resets at the lap boundary (2559 -> 0.8 at 151 s)
  uRide: 'step', // piecewise constant per section (median step is zero)
  uAtm:  'step', // piecewise constant per section (median step is zero)
  uUp:   'step', // piecewise constant per section (median step is zero)
  uFall: 'step', // resets at the lap boundary (6.3 -> 0.0086 at 155 s)
} as const

const switchback = defineJourney({
  meta,
  render: raymarch(SWITCHBACK_BUILDS[0], {
    lite:     SWITCHBACK_BUILDS.slice(1),
    premarch: true,
    effects:  [ switchbackLift ],
    look:     switchbackLook,
  }),
  createAudio:      createSwitchbackAudio,
  createSimulation: createSwitchbackSimulation,
  timeline:         SWITCHBACK_TIMELINE,
  continuity,
  cues:             { entry: { lap: 0 }, exit: 'signal', seam: { colour: [ 0.02, 0.02, 0.03 ], fog: 0.6, shape: 'void' }},
})

export default switchback
