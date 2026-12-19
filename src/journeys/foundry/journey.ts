// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𐕣/journey/definition'
import { scene } from '𐕣/journey/render'
import { FOUNDRY_TIMELINE, createFoundrySimulation } from './kinematics'
import { createFoundryRenderer } from './renderer'
import { foundryEffects, foundryLook } from './look'
import { FOUNDRY_BUILDS } from './shader'
import meta from './meta'


const continuity = {
  uWalk:   'step', // resets at the lap boundary (252 -> 0.016 at 114 s)
  uGait:   'step', // piecewise constant per gait cycle (median step is zero)
  uRide:   'step', // resets at the lap boundary (112 -> 0.008 at 122 s)
  uCage:   'step', // piecewise constant per section (median step is zero)
  uSim:    'step', // phase angle wraps (-0.99 -> 1.00 at 4 s)
  uMech:   'step', // piecewise constant per section (median step is zero)
  uFall:   'step', // piecewise constant per section (median step is zero)
  uFold0:  'step', // fold snaps shut in one step at its section (0.61 -> 0.55); the plateau moves in float noise
  uFold1:  'step', // fold snaps shut in one step at its section (0.61 -> 0.55); the plateau moves in float noise
  uFold2:  'step', // fold snaps shut in one step at its section (0.61 -> 0.55); the plateau moves in float noise
  uFold3:  'step', // fold snaps shut in one step at its section (0.61 -> 0.55); the plateau moves in float noise
  uDebris: 'step', // debris piece set is re-seeded at each section (median step is zero)
} as const

const foundry = defineJourney({
  meta,
  render:           scene(createFoundryRenderer, { depth: false, builds: FOUNDRY_BUILDS, mobileFrom: 1, premarch: true, effects: foundryEffects, look: foundryLook }),
  createSimulation: createFoundrySimulation,
  timeline:         FOUNDRY_TIMELINE,
  continuity,
  cues:             { entry: { lap: 2 }, exit: 'signal', seam: { colour: [ 0.12, 0.03, 0.02 ], fog: 0.7, shape: 'void' }},
})

export default foundry
