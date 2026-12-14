// The journey, declared once: its page and the bare harness both run this.

import { defineJourney } from '𐕣/journey/definition'
import { raymarch } from '𐕣/journey/render'
import { createVeilbreakAudio } from './audio'
import { veilbreakEffects } from './glitch'
import { createVeilbreakSimulation } from './kinematics'
import { veilbreakLens } from './lens'
import { veilbreakLook } from './look'
import meta from './meta'
import { VEILBREAK_BUILDS } from './shader'
import { VEILBREAK_TIMELINE } from './timeline'
import { veilbreakWet } from './wet'


const continuity = {
  uTrack:   'step', // metres into the lap and the chapter's index and progress: they wrap at the seam and at each chapter
  uAir:     'C0', // each chapter's air, eased across its gates and all but flat between them
  uPulse:   'step', // a footfall, a lightning strike, a heartbeat: impulses, flat between them (median step is zero)
  uEnd:     'step', // the ending unravelling and its eyes: zero until the walk stops (median step is zero)
  uGlitch:  'step', // a slip: there for a few frames and gone, which is the point of it
  uSpot:    'step', // where that slip is: set when it begins
  uCrawl:   'step', // the coil's phase round the ring road: an angle, it wraps
  uEye:     'C0', // the walk moves over where the shelf took the road, eased, as it lands
  uLook:    'C0', // the eyes go up to the shelf as it lets go
  uFall:    'C0', // seconds since the shelf let go: zero, then a count
  uBreak:   'step', // the piece of floor a bolt broke: set when it strikes
  uJolt:    'step', // a jolt: there at once, gone in a third of a second
  uPlunge:  'step', // seconds since the crust over the chute gave: a count, and zero again once the walk is well into the hall
  uFinale:  'step', // the finale: zero until the walk stops, then the static, the white and the mosh eased, and the seconds counted
  uBug:     'step', // what is on the glass: it comes and goes between frames, and walks in darts
  uBugPose: 'step', // its kind, its pace and its lift: set when it comes, and its legs move fast
} as const

const veilbreak = defineJourney({
  meta,
  render:           raymarch(VEILBREAK_BUILDS[0], { lite: VEILBREAK_BUILDS.slice(1), mobileFrom: 0, look: veilbreakLook, effects: [ veilbreakWet, ...veilbreakEffects, veilbreakLens ]}),
  createAudio:      createVeilbreakAudio,
  createSimulation: createVeilbreakSimulation,
  timeline:         VEILBREAK_TIMELINE,
  continuity,
  cues:             { entry: { lap: 1 }, exit: 'signal', seam: { colour: [ 0.01, 0.012, 0.02 ], fog: 0.75, shape: 'water' }}, // the late broadcast: tuned in with the rot a lap old, offered when the signal goes, and the tide comes over the lens
})

export default veilbreak

// perf: a declaration: nothing here runs per frame. Two builds are listed: a
// phone or a tier 0 GPU starts at the light one, anything else at the full one.
// The soundtrack is not built until the first unmute.
