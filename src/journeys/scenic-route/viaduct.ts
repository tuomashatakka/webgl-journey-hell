// THE SCENIC ROUTE — downtown's viaduct.
//
// The ramp was the road's own ribbon and nothing else: no thickness, a gravel
// verge forty metres up, no parapet, and the pier heads standing up through
// the asphalt. This is what holds it, built once, on the CPU:
//
//   * a prestressed box girder two metres deep, its deck cantilevered out to a
//     concrete parapet either side, one open cross-section swept from the foot
//     of one parapet round underneath to the foot of the other;
//   * a steel rail on posts along each parapet;
//   * a street lamp every LAMP_EVERY metres on the outside of the turn, its arm
//     over the lane.
//
// Every vertex is an offset in the road's level frame (geometry/sweep), so the
// bank LUT rolls the bridge with the road it carries. The section slot says
// what a vertex is made of (DECK_PART); boxes are shaded from their facets.

import { sweepProfile } from '𐕣/geometry/sweep'
import type { ProfilePoint, SweepArrays } from '𐕣/geometry/sweep'
import { SweepWriter } from '𐕣/geometry/sweepWriter'
import { smoothstep } from '𐕣/math/scalar'
import { SECTIONS } from './course'
import type { Route } from './course'


/** What the fragment shader makes of a vertex: concrete, a swept steel tube, a steel box, a lamp's lens. */
export const DECK_PART = { CONCRETE: 0, TUBE: 1, STEEL: 2, LENS: 3 }

/** Metres between lamps, and how far their lens hangs over the lane from the road's edge. */
export const LAMP_EVERY = 28
export const LAMP_IN    = 0.9

/** The half width of the road it carries, once it is downtown. */
export const DECK_HALF = SECTIONS[2].roadHalf

/** The girder's depth under the road; a pier's head stops inside it (`PIER_HEAD`). */
const DEPTH            = 2

export const PIER_HEAD = 1.65

/** The deck's outer edge and the parapet's foot, metres past the road's edge. */
const EDGE = 0.95
const FOOT = 0.5

/** Metres over which the parapet rises out of the deck at either end. */
const NOSE = 9

/** The rail's height over the road, its radius, and its posts' spacing. */
const RAIL_Y     = 1.28
const RAIL_R     = 0.045
const POST_EVERY = 2.5

export interface Deck {
  s0: number;
  s1: number;
}

/**
 * Where the road is on the viaduct: from the end of the incline's walls, where
 * its embankment ends too (ABUTMENT in geometry.ts), to where the ramp meets the plaza.
 */
export function deckSpan (route: Route): Deck {
  return { s0: route.spans[1].s0 + 428, s1: route.spans[2].s1 - 20 }
}

/** How far onto the deck the road is, 0 on land to 1 a few metres on. */
export function deckWeight (deck: Deck, s: number): number {
  return smoothstep(deck.s0 - 4, deck.s0, s) * (1 - smoothstep(deck.s1, deck.s1 + 4, s))
}

/**
 * The girder and both parapets at half road width `hw`, the parapets at `rise`
 * of their height. Walked from the right parapet's foot over it, down and
 * under, so the outside is the front. A corner is two points, or the normals
 * would round it.
 */
function girder (hw: number, rise: number): ProfilePoint[] {
  const y                    = (u: number) => -0.2 + (u + 0.2) * rise
  const half: ProfilePoint[] = [
    [ hw + FOOT, -0.2 ], [ hw + FOOT, y(0.08) ],
    [ hw + FOOT, y(0.08) ], [ hw + 0.62, y(0.32) ],
    [ hw + 0.62, y(0.32) ], [ hw + 0.7, y(0.93) ],
    [ hw + 0.7, y(0.93) ], [ hw + EDGE, y(0.93) ],
    [ hw + EDGE, y(0.93) ], [ hw + EDGE, -0.45 ],
    [ hw + EDGE, -0.45 ], [ hw - 1.1, -0.8 ],
    [ hw - 1.1, -0.8 ], [ 2.1, -DEPTH ],
    [ 2.1, -DEPTH ],
  ]
  return [ ...half, ...half.map(([ r, u ]): ProfilePoint => [ -r, u ]).reverse() ]
}

/** A hexagonal tube about (r, u), walked clockwise so its outside is the front. */
function tube (r: number, u: number): ProfilePoint[] {
  return Array.from({ length: 6 }, (_, i): ProfilePoint => {
    const a = -i / 6 * Math.PI * 2
    return [ r + RAIL_R * Math.cos(a), u + RAIL_R * Math.sin(a) ]
  })
}

/** An upright or an arm: along and out half sizes about (r, u0..u1). */
function bar (w: SweepWriter, s: number, along: number, r0: number, r1: number, u0: number, u1: number): void {
  w.box(s, 0, (i, j, k) => [ i ? along : -along, j ? r1 : r0, k ? u1 : u0 ])
}

/** The viaduct. `halfAt` is the road's half width at an arc length. */
export function buildViaduct (route: Route, halfAt: (s: number) => number): SweepArrays {
  const deck  = deckSpan(route)
  const rise  = (s: number) => smoothstep(deck.s0, deck.s0 + NOSE, s) * (1 - smoothstep(deck.s1 - NOSE, deck.s1, s))
  const rail0 = deck.s0 + NOSE
  const rail1 = deck.s1 - NOSE

  const arrays = sweepProfile(route.curve, {
    ...deck,
    step:      1.5,
    sectionAt: () => DECK_PART.CONCRETE,
    profile:   s => girder(halfAt(s), rise(s)),
  })
  for (const side of [ -1, 1 ])
    sweepProfile(route.curve, {
      s0:        rail0,
      s1:        rail1,
      step:      2,
      closed:    true,
      sectionAt: () => DECK_PART.TUBE,
      profile:   s => tube(side * (halfAt(s) + 0.83), RAIL_Y),
      into:      arrays,
    })

  const w = new SweepWriter(route.curve, DECK_PART.STEEL)
  for (let s = Math.ceil(rail0 / POST_EVERY) * POST_EVERY; s < rail1; s += POST_EVERY)
    for (const side of [ -1, 1 ]) {
      const r = side * (halfAt(s) + 0.83)
      bar(w.at(s), s, 0.03, r - 0.03, r + 0.03, 0.9, RAIL_Y)
    }

  // The lamps stand on the outside of the turn, which on a left-hand helix is
  // the right. Counted from s = 0, as the shader counts their light.
  for (let s = Math.ceil(rail0 / LAMP_EVERY) * LAMP_EVERY; s < rail1; s += LAMP_EVERY) {
    const r         = halfAt(s) + 0.83
    const r1        = halfAt(s) - LAMP_IN
    w.at(s).section = DECK_PART.STEEL
    bar(w, s, 0.13, r - 0.13, r + 0.13, 0.9, 1.7)
    bar(w, s, 0.065, r - 0.065, r + 0.065, 1.7, 8)
    bar(w, s, 0.045, r1 + 0.3, r, 7.85, 7.95)
    bar(w, s, 0.16, r1 - 0.35, r1 + 0.35, 7.84, 7.98)
    w.section = DECK_PART.LENS
    bar(w, s, 0.12, r1 - 0.28, r1 + 0.28, 7.8, 7.84)
  }
  return w.onto(arrays)
}
