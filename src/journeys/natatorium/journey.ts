// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𐕣/journey/definition'
import { raymarch } from '𐕣/journey/render'
import { createNatatoriumAudio } from './audio'
import { createNatatoriumSimulation } from './kinematics'
import { NATATORIUM_TIMELINE } from './kinematics/route'
import { NATATORIUM_BUILDS } from './shader'
import { natatoriumLook, natatoriumTeal } from './look'
import meta from './meta'


const continuity = {
  uSecA: 'step', // section table: constant within a section, rewritten at the boundary
  uSecB: 'step', // section table: constant within a section, rewritten at the boundary
  uSecC: 'step', // section table: constant within a section, rewritten at the boundary
  uSecD: 'step', // section table: constant within a section, rewritten at the boundary
  uCam:  'step', // resets at the lap boundary (8.0 -> 1.6 at 273 s)
  uLook: 'step', // piecewise constant per section (median step is zero)
  uWave: 'step', // piecewise constant per section (median step is zero)
} as const

const natatorium = defineJourney({
  meta,
  render: raymarch(NATATORIUM_BUILDS[0], {
    lite:     NATATORIUM_BUILDS.slice(1),
    premarch: true,
    effects:  [ natatoriumTeal ],
    look:     natatoriumLook,
  }),
  createAudio:      createNatatoriumAudio,
  createSimulation: createNatatoriumSimulation,
  timeline:         NATATORIUM_TIMELINE,
  continuity,
  cues:             { entry: { lap: 3 }, exit: 'signal', seam: { colour: [ 0.02, 0.15, 0.17 ], fog: 0.85, shape: 'water' }},
})

export default natatorium
