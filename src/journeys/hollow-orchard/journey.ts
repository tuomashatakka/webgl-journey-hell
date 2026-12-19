// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𐕣/journey/definition'
import { raymarch } from '𐕣/journey/render'
import { createHollowOrchardAudio } from './audio'
import { HOLLOW_ORCHARD_TIMELINE, createHollowOrchardSimulation } from './kinematics'
import { HOLLOW_ORCHARD_BUILDS, hollowOrchardVariants } from './shader'
import { hollowOrchardLook } from './look'
import meta from './meta'


const continuity = {
  uStage:   'step', // resets at the lap boundary (100 -> 0.05 at 211 s)
  uWalk:    'step', // resets at the lap boundary (660 -> 0.007 at 284 s)
  uCam:     'step', // resets at the section boundary (-1.57 -> 0.0009 at 137 s)
  uLook:    'step', // piecewise constant per section (median step is zero)
  uPulse:   'step', // resets at the pulse boundary (0.004 -> 0.81 at 111 s)
  uAisle:   'step', // piecewise constant per section (median step is zero)
  uBg:      'step', // background colour steps at the section boundary (137 s); flat between
  uKey:     'step', // piecewise constant per section (median step is zero)
  uTint:    'step', // piecewise constant per section (median step is zero)
  uLantern: 'step', // lantern colour steps at the section boundary (137 s); flat between
} as const

const hollowOrchard = defineJourney({
  meta,
  render:           raymarch(HOLLOW_ORCHARD_BUILDS[0], { lite: HOLLOW_ORCHARD_BUILDS.slice(1), mobileFrom: 0, premarch: true, look: hollowOrchardLook, variants: hollowOrchardVariants }),
  createAudio:      createHollowOrchardAudio,
  createSimulation: createHollowOrchardSimulation,
  timeline:         HOLLOW_ORCHARD_TIMELINE,
  continuity,
  cues:             { entry: { lap: 3 }, exit: 'signal', seam: { colour: [ 0.35, 0.04, 0.05 ], fog: 0.6, shape: 'doorway' }},
})

export default hollowOrchard
