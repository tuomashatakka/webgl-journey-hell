// THE VEILBREAK — the walk round what is left of the ring.
//
// Three laps of six chapters at a glide, then the walk slows and stops in front
// of the concourse it began at, and nothing is there: the picture has been
// losing its way the whole walk, and the ending takes what is left of it. The
// shader owns geometry and light; everything that is paced lives here and is
// uploaded: where the camera is and where it looks, how far the rot, the tide,
// the collapse and the confusion have come (timeline.ts), the footfalls of
// what is never seen, the lightning and the floor it breaks, the cliff's shelf
// coming down, the chute down into the brood hall, the slips, and the ending's
// own clock, which runs the finale (finale.ts): the static, the white city on
// its needle, and the sky over it tearing.
//
// Position is an integral (the speed is the chapter's, eased, and falls as the
// tide comes over the floor), so nothing here is a function of time alone, and
// the snapshot carries every number `step` does.

import { set2, set3, set4 } from '𐕣/glsl/uniforms'
import type { Uniforms } from '𐕣/glsl/uniforms'
import { createTrack } from '𐕣/journey/timeline'
import type { Place } from '𐕣/journey/timeline'
import type { JourneySimulation, SectionEvent, Writable } from '𐕣/journey/types'
import { approach, flushTiny, hash1, mix, smoothstep } from '𐕣/math/scalar'
import { BERM_FACE, CHUTE_AT, CRACK, DROP, MOUND, MOUND_FROM, chuteFloor, moundAt } from './chute'
import { MOSH_AT, MOSH_RAMP, RIP_AT, SETTLE, SNOW_AT, SNOW_RISE, TEARS, UTOPIA_AT, WHITE_FROM, calmAt, stillAt } from './finale'
import { VISITS, insectAt } from './insects'
import type { InsectPose } from './insects'
import {
  VEILBREAK_CHAPTERS, VEILBREAK_END, VEILBREAK_FALL, VEILBREAK_HOURS, VEILBREAK_LAP, VEILBREAK_TIMELINE,
  collapseAt, hourOf, lostAt, rotAt, seepAt, tideAt,
} from './timeline'
import { VEILBREAK_UNIFORMS } from './uniforms'

// ---- the camera -------------------------------------------------------------

/** Eye height over the route's floor, metres. */
const EYE = 1.72

const TAU = Math.PI * 2

/**
 * Where the walk looks aside: [ metres into the lap, half-width in metres, yaw,
 * pitch ]. Each is a Gaussian in distance, so the head turns as the thing comes
 * up and turns back as it passes, and a look near the seam closes across it.
 * Yaw is positive to the right.
 */
const GLANCES: readonly (readonly [ number, number, number, number ])[] = [
  [ 62, 30, 0, 0.13 ], // the concourse's skylights, and what hangs through them
  [ 118, 26, 0.2, 0.02 ], // the red stair
  [ 214, 40, -0.45, 0.28 ], // the cliff across the drop, the shelf of it, and what has come off it
  [ 252, 30, -0.2, 0.2 ], // the coil over the ring road, and what lies along the roofs past it
  [ 300, 34, -0.3, 0.3 ], // its eye, come down over the road
  [ 432, 52, -0.5, 0.03 ], // the sea
  [ 492, 30, 0.1, 0.26 ], // the arch out of it
  [ 610, 30, 0.24, -0.06 ], // the clutch
  [ 772, 40, 0.3, 0.09 ], // what climbs the long span
  [ 912, 44, 0.24, -0.03 ], // the standing, on the right
  [ 990, 40, -0.22, -0.02 ], // and on the left
]

// ---- the air -----------------------------------------------------------------

/** How far past a chapter's start in the timeline its gate stands: the heading changes as the next place comes up, not as it is entered. */
const GATE = 26

/** Metres either side of a gate over which one chapter's air becomes the next's. */
const AIR_EASE = 12

/**
 * Each chapter's air: its colour, linear, and its density per metre. Dim
 * everywhere: the tears and the lamps are what is bright, and the air is what
 * shows them.
 */
const AIR: readonly (readonly [ number, number, number, number ])[] = [
  [ 0.009, 0.011, 0.016, 0.017 ], // the concourse: dust in a closed hall
  [ 0.015, 0.021, 0.03, 0.0115 ], // the ring road: open, cold
  [ 0.011, 0.023, 0.026, 0.014 ], // the quay: sea mist, green in it
  [ 0.005, 0.011, 0.009, 0.028 ], // the brood hall: thick, close
  [ 0.017, 0.022, 0.032, 0.0105 ], // the long span: the widest air
  [ 0.008, 0.008, 0.015, 0.016 ], // the mourning: going violet, and darker than anywhere open
]

/** What the rot turns every air toward, and the light through the tears from and to. */
const AIR_ROT: RGB   = [ 0.028, 0.014, 0.042 ]
const SUN_CLEAN: RGB = [ 1.9, 2.4, 2.7 ]
const SUN_ROT: RGB   = [ 2.9, 2.05, 3.5 ]

// ---- the tread of what is never seen, the storm, the heart ----------------------

/** Seconds between the footfalls: at the start, and with the rot complete. */
const TREAD_SLOW = 11
const TREAD_FAST = 6.2

/** The share of a footfall's period its rise takes: about a quarter of a second. */
const TREAD_RISE = 0.03

/** Lightning strikes a second: at the start, and with the rot complete. */
const STORM_SLOW = 0.06
const STORM_FAST = 0.3

/** A strike's afterglow, seconds; when most strike again, and when some a third time. */
const FLASH_TAU = 0.2
const RESTRIKE  = 0.13
const THIRD     = 0.31

// ---- the slips ------------------------------------------------------------------

/** What a slip is: the shader's `uGlitch.x`. */
const WALL_EYE = 1 // an eye opens in a wall
const JUMP     = 2 // something that was standing still is somewhere else, and then is not
const STAND    = 3 // the attendant is in the road
const TURN     = 5 // everything standing in the mourning is turned to the lens

/**
 * The slips: [ lap, metres into the lap the walk is at when it begins, kind,
 * seconds, x, y, metres ahead of the walk, size, number ]. Each begins when
 * the walk passes its mark, lasts its seconds and leaves nothing: the next
 * frame is the city as it was. Where it is, is fixed when it begins.
 *
 *   WALL_EYE  (x, y, ahead) is a place on a wall, size the eye's half-width in metres, number 0 for a wall that faces the route
 *   JUMP      (x, ahead) is what jumps, size how far toward the route, number how many times
 *   STAND     (x, ahead) is where he stands, size how tall he is, in his own heights
 *   TURN      nothing: all of them
 *
 * What walks on the glass in a slip is one of the visits (insects.ts).
 */
const SLIPS: readonly (readonly [ number, number, number, number, number, number, number, number, number ])[] = [
  [ 0, 470, WALL_EYE, 0.13, 14, 8.4, 30, 2, 0 ], // the quay: over a shed's door
  [ 0, 978, JUMP, 0.1, -4.8, 0, 9.5, 1.5, 1 ], // the mourning: one of the markers
  [ 1, 104, JUMP, 0.1, 10.5, 0, 22, 1.1, 1 ], // the concourse: a column
  [ 1, 614, WALL_EYE, 0.13, -7, 2.6, 13, 1.3, 0 ], // the brood hall: in the bore's wall, close
  [ 1, 992, JUMP, 0.26, 4.8, 0, 8, 1.7, 2 ], // the mourning: another, twice
  [ 2, 128, WALL_EYE, 0.16, 25, 7.8, 38, 2.6, 0 ], // the concourse: over the gallery
  [ 2, 314, WALL_EYE, 0.16, -17, 13, 36, 4.2, 0 ], // the ring road: on a tower's face
  [ 2, 606, STAND, 0.13, 0.5, 0, 10, 1.12, 0 ], // the brood hall: the attendant, in the road
  [ 2, 1002, TURN, 0.2, 0, 0, 0, 0, 0 ], // the mourning: all of them
]

/** How fast the coil screws round the ring road once it is awake, radians a second. */
const CRAWL = 0.035

// ---- the shelf --------------------------------------------------------------------

/** Metres walked when the cliff's shelf lets go. */
const FALL_AT = VEILBREAK_FALL.lap * VEILBREAK_LAP + VEILBREAK_FALL.at

/**
 * Seconds after it lets go that the first of it is through the road, the
 * seconds between that and each stretch of the road that goes after it, and
 * where the count stops.
 */
const FALL_LANDS = VEILBREAK_FALL.lands
const FALL_STEP  = VEILBREAK_FALL.step
const FALL_CAP   = 120

/** The jolt as each further stretch of the road goes: less every time. */
const FALL_AFTER = [ 0.55, 0.4 ] as const

/** The share of its speed the walk keeps while the shelf is coming down. */
const FALL_SLOW = 0.42

/**
 * What the shelf took of the ring road, metres into the lap: where the walk
 * moves over to the right of it and back, and how far over.
 */
const GAP_FROM  = 214
const GAP_TO    = 296
const GAP_SHIFT = 2.4

// ---- the floor a bolt breaks --------------------------------------------------------

/**
 * Where a bolt may break the floor, metres into the lap: the ring road past
 * the cliff, the quay to the foot of its heap, the long span. Open to the sky,
 * and clear of the gates.
 */
const BREAK_ZONES: readonly (readonly [ number, number ])[] = [
  [ 312, 376 ],
  [ 396, 506 ],
  [ 708, 880 ],
]

/** The share of strikes that break the floor: at the start, and with the rot complete. */
const BREAK_FEW  = 0.35
const BREAK_MANY = 0.7

/** The jolt a break gives the picture: less than a slip's, so the piece is seen to go. */
const BREAK_JOLT = 0.4

/** How long a jolt takes to go, seconds. */
const JOLT_TAU = 0.3

// ---- the way down ---------------------------------------------------------------

/** Where the quay's band begins, metres into the lap as the track counts them: the chute's numbers (chute.ts) count from it. */
const QUAY = GATE + VEILBREAK_CHAPTERS[0].length + VEILBREAK_CHAPTERS[1].length

/** The quay's length: where its band ends, and the hall's begins, the chute's foot is past. */
const QUAY_END = VEILBREAK_CHAPTERS[2].length

/** Where the walk begins to slow for the hole, and how slowly it comes to the lip, metres a second. */
const HESITATE = 136
const EDGING   = 0.8

/** How fast the chute takes the walk once it is down on its floor, metres a second along the route, and how soon (seconds). */
const SLIDE     = 7
const SLIDE_TAU = 0.45

/** The eye over the chute's floor while the walk is in it, sat, metres; and how far into the hall it has stood up by. */
const SEAT  = 1.05
const STOOD = 9

/** How far into the hall the chute is forgotten, metres: the next lap finds its crust whole. */
const PASSED = 30

// ---- the state ----------------------------------------------------------------

/** A colour, linear. */
type RGB = [ number, number, number ]

/** Everything `step` carries from one call to the next. */
interface VeilbreakState {

  /** Metres walked, held at the stop. */
  distance: number;

  /** Metres a second, eased. */
  speed: number;

  /** Seconds stepped: the phase of the sway and the breathing. */
  clock: number;

  /** The footfalls of what is never seen: whole per footfall. */
  tread: number;

  /** The storm's clock: whole per strike. */
  storm: number;

  /** Seconds since the last strike, and what is left of its light. */
  struck: number;
  flash:  number;

  /** The heart's phase, and seconds since the walk stopped. */
  beat:  number;
  ended: number;

  /** How many slips have begun, and seconds since the last did. */
  slips:   number;
  slipAge: number;

  /** How far the coil has screwed round, radians. */
  crawl: number;

  /** Seconds since the cliff's shelf let go: zero until it does. */
  fall: number;

  /** The floor the last bolt broke: how many there have been, where across the route, metres walked to it, seconds since. */
  breaks:   number;
  breakX:   number;
  breakAt:  number;
  breakAge: number;

  /** What is left of the last jolt. */
  jolt: number;

  /** Seconds since the crust over the chute gave under the walk: zero while it holds, and again once the walk is well into the hall. */
  plunge: number;

  /** How many visits to the glass have begun, and seconds since the last did. */
  bugs:   number;
  bugAge: number;
}

/** What the look and the soundtrack read of the walk (`JourneySimulation.state`): typed, filled in place. */
export interface VeilbreakView {

  /** The chapter under the camera, 0..5, and laps walked, 0..3. */
  readonly chapter: number;
  readonly laps:    number;

  /** The escalation: rot 0..1, the tide in metres against the floor, the collapse 0..1. */
  readonly rot:      number;
  readonly tide:     number;
  readonly collapse: number;

  /** Metres a second. */
  readonly speed: number;

  /** 0..1, how far under a roof the camera is: the concourse and the brood hall. */
  readonly covered: number;

  /** A footfall of what is never seen, 0..1, and how many have landed. */
  readonly footfall:  number;
  readonly footfalls: number;

  /** The lightning, 0..1, and how many strikes there have been. */
  readonly lightning: number;
  readonly strikes:   number;

  /** The ending: the heart 0..1, how far it has unravelled 0..1, the eyes 0..1, and its seconds. */
  readonly heartbeat: number;
  readonly unravel:   number;
  readonly eyes:      number;
  readonly ended:     number;

  /** How far the picture has lost its way, 0..1: none of it while the finale's picture is still. */
  readonly lost: number;

  /**
   * The finale (finale.ts): how far the static's front has climbed, how white
   * the picture is, how clean (no twitch, no heart, no dark in the mix), and
   * how far the mosh has come, each 0..1.
   */
  readonly snow:  number;
  readonly white: number;
  readonly calm:  number;
  readonly mosh:  number;

  /** Seconds since the cliff's shelf let go (zero until it does), and how many pieces of floor the bolts have broken. */
  readonly fall:   number;
  readonly breaks: number;

  /** What is left of the last jolt, 0..1. */
  readonly jolt: number;

  /** Seconds since the crust over the chute gave under the walk (zero while it holds). */
  readonly plunge: number;

  /** The slip that is on, 0 for none, and how many have begun. */
  readonly slip:  number;
  readonly slips: number;

  /** What is on the glass (insects.ts): FLY, ROACH or 0; and 0..1 how far it is up off the glass, in the air. */
  readonly insect: number;
  readonly flight: number;
}

/** How much of a glance is on at `z` metres into the lap: 1 at its centre, across the seam. */
function glance (z: number, centre: number, width: number): number {
  const d = ((z - centre) % VEILBREAK_LAP + VEILBREAK_LAP * 1.5) % VEILBREAK_LAP - VEILBREAK_LAP * 0.5
  return Math.exp(-((d / width) ** 2))
}

/** Chapter `k`'s share of the air `zw` metres past the first gate, eased across both its gates and across the seam. */
function airShare (zw: number, from: number, to: number): number {
  let w = 0
  for (let lap = -1; lap <= 1; lap++) {
    const z = zw + lap * VEILBREAK_LAP
    w      += smoothstep(from - AIR_EASE, from + AIR_EASE, z) * (1 - smoothstep(to - AIR_EASE, to + AIR_EASE, z))
  }
  return w
}

/** How much of a slip is on, `age` seconds after it began: a jump that jumps twice is back between the two. */
function slipOn (slip: typeof SLIPS[number], age: number): number {
  if (age >= slip[3])
    return 0
  // An eye's lids: open in a frame, shut in one.
  if (slip[2] === WALL_EYE)
    return Math.min(1, (age + 0.012) / 0.03, (slip[3] - age) / 0.03)
  if (slip[2] === JUMP && slip[8] > 1)
    return Math.floor(age / slip[3] * (2 * slip[8] - 1)) % 2 === 0 ? 1 : 0
  return 1
}

/** A footfall's envelope at phase 0..1 of its period: zero slope at zero, 1 at TREAD_RISE, gone long before the next. */
function footfall (phase: number): number {
  const x = phase / TREAD_RISE
  return x * x * Math.exp(2 * (1 - x))
}

/** The heart's two thumps at phase 0..1, clear of the wrap. */
function thump (phase: number): number {
  return Math.exp(-(((phase - 0.22) * 9) ** 2)) + 0.6 * Math.exp(-(((phase - 0.44) * 9) ** 2))
}

/** 0..1, how far under a roof a place `z` metres into the lap is: between the concourse's gates, and from the chute's going under the berm to the brood hall's far gate. */
function coveredAt (z: number): number {
  const hall  = smoothstep(GATE - 4, GATE + 8, z) * (1 - smoothstep(GATE + 160, GATE + 172, z))
  const brood = smoothstep(QUAY + BERM_FACE - 2, QUAY + BERM_FACE + 2, z) * (1 - smoothstep(GATE + 664, GATE + 676, z))
  return Math.max(hall, brood)
}

export function createVeilbreakSimulation (): JourneySimulation<VeilbreakState, VeilbreakView> {
  const track        = createTrack(VEILBREAK_TIMELINE)
  const place: Place = { lap: 0, section: 0, progress: 0, within: 0, ending: false }
  const out          = VEILBREAK_UNIFORMS.create()

  const view: Writable<VeilbreakView> = {
    chapter:   0,
    laps:      0,
    rot:       0,
    tide:      tideAt(0, 0),
    collapse:  0,
    speed:     0,
    covered:   0,
    footfall:  0,
    footfalls: 0,
    lightning: 0,
    strikes:   0,
    heartbeat: 0,
    unravel:   0,
    eyes:      0,
    ended:     0,
    lost:      0,
    snow:      0,
    white:     0,
    calm:      0,
    mosh:      0,
    fall:      0,
    breaks:    0,
    jolt:      0,
    plunge:    0,
    slip:      0,
    slips:     0,
    insect:    0,
    flight:    0,
  }

  let distance = 0
  let speed    = 0
  let clock    = 0
  let tread    = 0
  let storm    = 0
  let struck   = 60
  let flash    = 0
  let beat     = 0
  let ended    = 0
  let slips    = 0
  let slipAge  = 60
  let crawl    = 0
  let fall     = 0
  let breaks   = 0
  let breakX   = 0
  let breakAt  = 0
  let breakAge = 60
  let jolt     = 0
  let plunge   = 0
  let bugs     = 0
  let bugAge   = 60

  /** What is on the glass this frame (insects.ts), worked out from the visit and its age. */
  const insect: InsectPose = { kind: 0, x: 0, y: 0, heading: 0, gait: 0, pace: 0, groom: 0, lift: 0 }

  /** Where the last slip is, in the lap's own frame (uSpot). */
  const spot: [ number, number, number, number ] = [ 0, 0, 0, 0 ]

  /** Everything the frame reads, from what `step` carries. Fills the view; `uniforms` packs it. */
  const derive = (): void => {
    const laps = distance / VEILBREAK_LAP
    track.locate(distance, place)

    const rot   = rotAt(laps)
    const still = smoothstep(0, 5, ended)
    const calm  = calmAt(ended)

    view.chapter  = place.section
    view.laps     = laps
    view.rot      = rot
    view.tide     = tideAt(laps, ended)
    view.collapse = collapseAt(laps)
    view.speed    = speed
    view.covered  = coveredAt(place.within)
    // It stands still at the end: the ground stops shaking, and the heart is what is left.
    view.footfall  = footfall(tread % 1) * (0.3 + 0.7 * rot) * (1 - still)
    view.footfalls = Math.floor(tread)
    view.lightning = flash
    view.strikes   = Math.floor(storm)
    // The heart stops as the static goes white, and comes back as the sky tears.
    view.heartbeat = thump(beat % 1) * smoothstep(1, 9, ended) * (1 - calm)
    view.unravel   = smoothstep(2, 11, ended)
    view.eyes      = smoothstep(3, 9, ended)
    view.ended     = ended
    view.lost      = lostAt(laps, ended) * (1 - stillAt(ended))
    view.snow      = smoothstep(SNOW_AT, SNOW_AT + SNOW_RISE, ended)
    view.white     = smoothstep(WHITE_FROM, UTOPIA_AT, ended) * (1 - smoothstep(UTOPIA_AT, UTOPIA_AT + SETTLE, ended))
    view.calm      = calm
    view.mosh      = smoothstep(UTOPIA_AT + MOSH_AT, UTOPIA_AT + MOSH_AT + MOSH_RAMP, ended)
    view.fall      = fall
    view.breaks    = breaks
    view.jolt      = jolt
    view.plunge    = plunge

    // The last slip: its place is its mark's, so it is the same from every frame of it.
    view.slips = slips
    view.slip  = 0
    if (slips > 0) {
      const slip = SLIPS[slips - 1]
      spot[0]    = slip[4]
      spot[1]    = slip[5]
      spot[2]    = (slip[1] + slip[6] - GATE + VEILBREAK_LAP) % VEILBREAK_LAP
      spot[3]    = slip[7]
      view.slip  = slipAge < slip[3] ? slip[2] : 0
    }

    insectAt(bugs - 1, bugAge, insect)
    view.insect = insect.kind
    view.flight = insect.lift
  }

  derive()

  return {
    step (dt) {
      // A long frame is walked as a short one: a tab that was away does not teleport.
      const h    = Math.min(dt, 0.1)
      const laps = distance / VEILBREAK_LAP
      const rot  = rotAt(laps)
      clock     += h

      // The chapter's speed, breathing, slower as the tide comes over the floor;
      // and in the last metres the walk creeps to its mark.
      track.locate(distance, place)

      const wade   = 1 - 0.2 * smoothstep(-0.05, 0.4, tideAt(laps, 0))
      const breath = 1 + 0.035 * Math.sin(clock * 0.47) + 0.02 * Math.sin(clock * 0.19 + 1.3)
      // While the shelf is coming down the walk all but stops to watch it.
      const hush   = fall > 0 && fall < FALL_LANDS + 1.4 ? FALL_SLOW : 1
      const cruise = VEILBREAK_CHAPTERS[place.section].speed * wade * breath * hush
      let target   = Math.min(cruise, (VEILBREAK_END - distance) * 0.42 + 0.05)

      // The way down: the walk comes slowly to the hole at the top of the heap,
      // all but stops as the crust gives under it, and the chute takes it.
      const zq      = place.within - QUAY
      const sliding = plunge >= CRACK + DROP && zq < QUAY_END
      if (plunge === 0 && zq > HESITATE && zq < CHUTE_AT + 2)
        target = Math.min(target, mix(cruise, EDGING, smoothstep(HESITATE, CHUTE_AT - 1, zq)))
      else if (plunge > 0 && zq < QUAY_END)
        target = sliding ? SLIDE : 0.3

      if (distance < VEILBREAK_END) {
        speed    = approach(speed, target, h, sliding ? SLIDE_TAU : 0.9)
        distance = Math.min(VEILBREAK_END, distance + speed * h)
        if (VEILBREAK_END - distance < 0.02)
          distance = VEILBREAK_END
      }
      else {
        speed  = 0
        ended += h
        beat  += h * mix(0.85, 1.7, smoothstep(0, 30, ended))
        // Each tear in the white city's sky jolts the picture as it begins.
        for (let i = 0; i < TEARS.length; i++) {
          const at = UTOPIA_AT + RIP_AT + TEARS[i]
          if (ended - h < at && ended >= at)
            jolt = 1
        }
      }

      tread += h / mix(TREAD_SLOW, TREAD_FAST, rot)
      crawl  = (crawl + h * CRAWL * smoothstep(0.3, 0.66, rot)) % TAU

      // The shelf lets go as the walk passes its mark, and jolts the picture as it goes through the road.
      if (fall > 0) {
        if (fall < FALL_LANDS && fall + h >= FALL_LANDS)
          jolt = 1
        for (let k = 0; k < FALL_AFTER.length; k++) {
          const at = FALL_LANDS + FALL_STEP * (k + 1)
          if (fall < at && fall + h >= at)
            jolt = Math.max(jolt, FALL_AFTER[k])
        }
        fall = Math.min(fall + h, FALL_CAP)
      }
      else if (distance >= FALL_AT)
        fall = h

      // A slip begins as the walk passes its mark.
      jolt    = flushTiny(jolt * Math.exp(-h / JOLT_TAU))
      slipAge = Math.min(slipAge + h, 60)
      if (slips < SLIPS.length && distance >= SLIPS[slips][0] * VEILBREAK_LAP + SLIPS[slips][1]) {
        slips  += 1
        slipAge = 0
        jolt    = 1
      }

      // The crust over the chute gives as the walk comes onto it, with a jolt, and the drop onto the chute's floor is another.
      if (plunge > 0) {
        if (plunge < CRACK + DROP && plunge + h >= CRACK + DROP)
          jolt = 1
        plunge = zq > QUAY_END + PASSED ? 0 : Math.min(plunge + h, 60)
      }
      else if (zq >= CHUTE_AT && zq < QUAY_END) {
        plunge = h
        jolt   = Math.max(jolt, 0.5)
      }

      // Something comes onto the glass as the walk passes its mark; a slip's comes with a jolt.
      bugAge = Math.min(bugAge + h, 60)
      if (bugs < VISITS.length && distance >= VISITS[bugs][0] * VEILBREAK_LAP + VISITS[bugs][1]) {
        bugs  += 1
        bugAge = 0
        if (VISITS[bugs - 1][4] > 0)
          jolt = 1
      }

      // A strike when the storm's clock passes a whole number; most strike twice, some three times.
      const before = Math.floor(storm)
      storm       += h * mix(STORM_SLOW, STORM_FAST, rot)
      struck      += h
      flash        = flushTiny(flash * Math.exp(-h / FLASH_TAU))

      const strike = Math.floor(storm)
      breakAge = Math.min(breakAge + h, 60)
      if (strike > before) {
        struck = 0
        flash  = Math.max(flash, 0.55 + 0.45 * hash1(strike))

        // Some bolts come down on the floor ahead, and a piece of it goes: only
        // where the floor is open to the sky, and only once the last piece is behind.
        const ahead = distance + 11 + 8 * hash1(strike + 0.37)
        const zh    = ahead % VEILBREAK_LAP
        const open  = BREAK_ZONES.some(zone => zh >= zone[0] && zh <= zone[1])
        if (open && distance < VEILBREAK_END - 60 && (breaks === 0 || distance > breakAt + 3) && hash1(strike + 0.71) < mix(BREAK_FEW, BREAK_MANY, rot)) {
          breaks  += 1
          breakX   = (hash1(strike + 0.13) < 0.5 ? -1 : 1) * (5 + 0.6 * hash1(strike + 0.59))
          breakAt  = ahead
          breakAge = 0
          jolt     = Math.max(jolt, BREAK_JOLT)
        }
      }
      else if (struck >= RESTRIKE && struck - h < RESTRIKE && hash1(strike + 0.5) > 0.3)
        flash = Math.max(flash, 0.4 + 0.4 * hash1(strike + 0.25))
      else if (struck >= THIRD && struck - h < THIRD && hash1(strike + 0.83) > 0.6)
        flash = Math.max(flash, 0.3 + 0.4 * hash1(strike + 0.91))

      derive()
    },

    position: () => distance,

    uniforms (): Uniforms<typeof VEILBREAK_UNIFORMS> {
      const z     = place.within
      const local = z - track.starts[place.section]

      // The look: the glances, a hand-held sway that never quite stops, the
      // footfalls, and at the end the eyes go up to it and come down with it.
      let yaw   = 0.012 * Math.sin(clock * 0.31) + 0.008 * Math.sin(clock * 0.83 + 2)
      let pitch = 0.02 + 0.008 * Math.sin(clock * 0.27 + 1)
      for (let i = 0; i < GLANCES.length; i++) {
        const look = GLANCES[i]
        const g    = glance(z, look[0], look[1])
        yaw       += look[2] * g
        pitch     += look[3] * g
      }

      // The shelf: the eyes go out across the drop and up to it as it lets go
      // (with the cliff's glance, nearly a radian, where its middle is), come
      // down with it, and go back to the road. Then they go to what is coming
      // up where it went through.
      if (fall > 0 && fall < 12) {
        const on   = smoothstep(0, 0.7, fall) * (1 - smoothstep(8.5, 12, fall))
        const back = smoothstep(FALL_LANDS + 0.6, 7, fall)
        yaw       += on * (-0.5 + 0.65 * back)
        pitch     += on * (mix(0.12, -0.3, smoothstep(1.4, FALL_LANDS + 0.4, fall)) + 0.3 * back)
      }

      // The way down: the eyes go down into the hole, then away from it, as if
      // there were another way; as the crust gives they come back with a jerk,
      // go down the chute with the walk, and come up as the hall opens.
      const zq    = z - QUAY
      const held  = 1 - smoothstep(0.02, 0.22, plunge)
      const sunk  = plunge > CRACK ? Math.min(1, (plunge - CRACK) / DROP) ** 2 : 0
      const away  = Math.exp(-(((zq - 151.2) / 1.6) ** 2))
      const peer  = Math.exp(-(((zq - 146.5) / 3) ** 2))
      const ahead = (chuteFloor(zq + 0.5) - chuteFloor(zq + 3.5)) / 3
      const jerk  = 1 - smoothstep(CRACK + DROP, CRACK + DROP + 0.7, plunge)
      yaw        -= 0.75 * held * away
      pitch      += held * (0.06 * away - 0.3 * peer) - sunk * (0.66 * Math.atan(ahead) + 0.16 * jerk)

      // A bolt that breaks the floor turns the head to where the piece goes.
      if (breaks > 0 && breakAge < 3) {
        const on = smoothstep(0, 0.25, breakAge) * (1 - smoothstep(1.6, 3, breakAge))
        yaw     += Math.sign(breakX) * 0.3 * on
        pitch   -= 0.16 * on
      }

      // The picture loses its way: the horizon will not stay level, and the look wanders off the road.
      const shake = view.footfall
      const lost  = view.lost * view.lost
      yaw        += lost * (0.11 * Math.sin(clock * 0.17 + 1) + 0.05 * Math.sin(clock * 0.43))
      pitch      += lost * 0.06 * Math.sin(clock * 0.21 + 2.2)
      pitch      += shake * 0.011 * Math.sin(clock * 31)

      const tilt = lost * (0.12 * Math.sin(clock * 0.13 + 0.4) + 0.05 * Math.sin(clock * 0.31 + 2))
      const ride = sunk * 0.045 * Math.sin(clock * 2.1) * (1 - smoothstep(QUAY_END - 6, QUAY_END + 4, zq))
      const roll = 0.006 * Math.sin(clock * 0.23) + 0.004 * Math.sin(clock * 0.61 + 0.7) + shake * 0.009 * Math.sin(clock * 27 + 1) + tilt + ride

      // Where the shelf took the road, the walk keeps to what is left of it; up
      // the heap and down the chute it keeps to the middle.
      const gap    = fall > 0 ? smoothstep(FALL_LANDS - 0.8, FALL_LANDS + 1.2, fall) * smoothstep(GAP_FROM, GAP_FROM + 14, z) * (1 - smoothstep(GAP_TO - 16, GAP_TO, z)) : 0
      const narrow = smoothstep(132, 146, zq) * (1 - smoothstep(QUAY_END + 4, QUAY_END + 14, zq))
      const sway   = (1 - 0.5 * gap) * (1 - narrow)

      // The ground under the eye: the heap, the crust (which trembles as it
      // gives), a notch down onto the chute's floor, sat, and the hall's, stood up again.
      const stand   = (zq > MOUND_FROM && zq < BERM_FACE ? moundAt(zq) : 0) + EYE
      const seat    = chuteFloor(zq) + mix(SEAT, EYE, smoothstep(QUAY_END + 2, QUAY_END + STOOD, zq))
      const tremble = plunge > 0 && plunge < CRACK ? 0.05 * plunge / CRACK * Math.sin(clock * 47) : 0
      const eyeY    = plunge > 0 ? mix(MOUND + EYE, seat, sunk) + tremble : stand

      // The white city: the eyes go out over it and a little down, taking it in
      // side to side, then up to the sky as it tears, and stay there. The
      // terrace's frame (glsl/utopia.ts) is taken over under the white, eased.
      const into  = smoothstep(UTOPIA_AT - 0.5, UTOPIA_AT + 0.6, ended)
      const there = ended - UTOPIA_AT
      const up    = smoothstep(RIP_AT + 0.3, RIP_AT + 2.6, there)
      const uYaw  = 0.2 * Math.sin(0.33 * there - 0.5) * (1 - 0.7 * up) + 0.05 * up + lost * 0.04 * Math.sin(clock * 0.43)
      const uPit  = mix(-0.16, 0.3, up) + 0.008 * Math.sin(clock * 0.27 + 1) + lost * 0.03 * Math.sin(clock * 0.21 + 2.2)

      set4(out.uTrack, z, place.section, local / VEILBREAK_CHAPTERS[place.section].length, view.laps)
      set2(
        out.uEye,
        mix(sway * (0.9 * Math.sin(TAU * 5 * z / VEILBREAK_LAP) + 0.45 * Math.sin(TAU * 13 * z / VEILBREAK_LAP + 1.1)) + GAP_SHIFT * gap, 0.03 * Math.sin(clock * 0.4), into),
        mix(eyeY, EYE, into) + 0.03 * Math.sin(clock * 1.1) + 0.015 * Math.sin(clock * 0.37) + shake * 0.03 * Math.sin(clock * 37),
      )
      set3(out.uLook, mix(yaw, uYaw, into), mix(pitch, uPit, into), mix(roll, 0.004 * Math.sin(clock * 0.23) + tilt * 0.3, into))
      set4(out.uRot, view.rot, view.tide, seepAt(view.laps), view.collapse)

      // The air: each chapter's share of it where the camera is, then what the rot does to all of it.
      const zw = (z - GATE + VEILBREAK_LAP) % VEILBREAK_LAP
      let r   = 0
      let g   = 0
      let b   = 0
      let den = 0
      let sum = 0
      for (let k = 0; k < AIR.length; k++) {
        const w = airShare(zw, track.starts[k], track.starts[k] + VEILBREAK_CHAPTERS[k].length)
        r      += AIR[k][0] * w
        g      += AIR[k][1] * w
        b      += AIR[k][2] * w
        den    += AIR[k][3] * w
        sum    += w
      }

      const sick = 0.5 * view.rot
      set4(out.uAir, mix(r / sum, AIR_ROT[0], sick), mix(g / sum, AIR_ROT[1], sick), mix(b / sum, AIR_ROT[2], sick), den / sum * (1 + 0.45 * view.rot))
      set3(out.uSun, mix(SUN_CLEAN[0], SUN_ROT[0], view.rot), mix(SUN_CLEAN[1], SUN_ROT[1], view.rot), mix(SUN_CLEAN[2], SUN_ROT[2], view.rot))
      set4(out.uPulse, view.footfall, view.lightning, view.heartbeat, view.strikes)
      set2(out.uEnd, view.unravel, view.eyes)

      const slip = slips > 0 ? SLIPS[slips - 1] : undefined
      const on   = slip ? slipOn(slip, slipAge) : 0
      set4(out.uGlitch, view.slip, on, slip && view.slip > 0 ? slip[8] : 0, view.slip > 0 ? slipAge : 0)
      set4(out.uSpot, spot[0], spot[1], spot[2], spot[3])
      out.uCrawl = crawl
      out.uLost  = view.lost
      out.uFall  = fall
      set4(out.uBreak, breakX, (breakAt - GATE + VEILBREAK_LAP) % VEILBREAK_LAP, breakAge, breaks)
      out.uJolt   = jolt
      out.uPlunge = plunge
      set4(out.uFinale, view.snow, view.white, ended, view.mosh)
      set4(out.uBug, insect.x, insect.y, insect.heading, insect.gait)
      set4(out.uBugPose, insect.kind, insect.pace, insect.groom, insect.lift)
      return out
    },

    state: () => view,

    // Every heading is its hour's own: the place's name is what the code calls it.
    event (): SectionEvent {
      const k = ended > 0 ? VEILBREAK_HOURS.length - 1 : place.lap * VEILBREAK_CHAPTERS.length + place.section
      return { title: VEILBREAK_HOURS[k], number: hourOf(k) }
    },

    detail () {
      const tide = view.tide
      return `TIDE ${tide < 0 ? '-' : '+'}${Math.abs(tide).toFixed(1)} M`
    },

    snapshot: () => ({ distance, speed, clock, tread, storm, struck, flash, beat, ended, slips, slipAge, crawl, fall, breaks, breakX, breakAt, breakAge, jolt, plunge, bugs, bugAge }),

    restore (saved) {
      distance = saved.distance
      speed    = saved.speed
      clock    = saved.clock
      tread    = saved.tread
      storm    = saved.storm
      struck   = saved.struck
      flash    = saved.flash
      beat     = saved.beat
      ended    = saved.ended
      slips    = saved.slips
      slipAge  = saved.slipAge
      crawl    = saved.crawl
      fall     = saved.fall
      breaks   = saved.breaks
      breakX   = saved.breakX
      breakAt  = saved.breakAt
      breakAge = saved.breakAge
      jolt     = saved.jolt
      plunge   = saved.plunge
      bugs     = saved.bugs
      bugAge   = saved.bugAge
      derive()
    },
  }
}

// perf: no draw. A step is O(1): one track lookup, a few dozen arithmetic and
// transcendental calls and no allocation; `uniforms()` fills the block in place (eleven glances, six
// chapters' air), and `state()` hands back the one view. `snapshot()` is the
// only thing here that allocates, and the seek cache asks it every thirty
// seconds of journey time, not every frame. All of it is a pure function of the
// steps taken: the strikes are hashes of their own count, nothing draws a random.
