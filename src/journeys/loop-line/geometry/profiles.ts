import { JUNCTION_LEAD, Theme } from '../stations'
import { SurfaceKey } from './surfaces'

/**
 * THE CUT's section, metres off the centre line and up from the track: the
 * walls, their counterforts and the overbridges' bearings all stand on it.
 */
export const CUT = {
  top:         10.4,
  copingBack:  8.75,
  copingFront: 7.55,
  soffit:      10.08,
  plinth:      1.05,
  plinthFace:  5.25,
  drain:       -0.55,
  drainLip:    4.85,
  cess:        -0.3,
  shoulder:    2.75,
  crib:        1.95,
  bed:         -0.12,

  /** The face's distance off the centre line at the plinth, and its batter. */
  foot:   5.45,
  batter: 0.25,
} as const

/**
 * THE CONCOURSE's section, metres off the centre line and up from the track:
 * the walls, the vault (an ellipse springing at `spring`), the galleries and
 * the floors. Its ribs, columns and balustrades all stand on it.
 */
export const HALL = {
  left:   -12,
  right:  24,
  spring: 8.6,
  rise:   7.4,

  /** The track well's half width, and the concourse floor either side of it. */
  well:  1.9,
  floor: 1,

  /** The gallery: its soffit, its deck, and how far it reaches out from the wall. */
  gallery: 5,
  deck:    5.6,
  depth:   3.2,

  /** Where the right floor stops, metres before the hall's end: short of the points. */
  floorEnd: JUNCTION_LEAD + 6,
} as const

/**
 * THE VIADUCT's section, metres off the centre line and up from the track:
 * the parapets' faces, the coping on them, the string course along the
 * outside and the bed between them.
 */
export const VIADUCT = {
  outer:  4.1,
  inner:  3.5,
  coping: 1.22,
  under:  1.04,
  drip:   0.09,
  string: -0.5,
  course: 0.32,
  proud:  0.14,
  cess:   -0.3,
  bedTo:  2.3,
  toe:    2,
  bed:    -0.38,
  soffit: -2.8,
} as const

/**
 * THE ANNEX's section, metres off the centre line and up from the track: a
 * platform along the left wall, open floor for the chord to come in over on
 * the right, and the beams that coffer the ceiling over both.
 */
export const ANNEX = {
  left:    -7.2,
  right:   22,
  ceiling: 4.9,

  /** The underside of the cross beams, and of the girders that run with the track. */
  beam:   4.2,
  girder: 4.4,

  /** The platform: its deck, its edge, and how far from either end of the bay its ramp starts. */
  deck: 0.92,
  edge: -1.95,
  ramp: 9,

  /** The column rows. The chord crosses to the right of the track, so only those rows miss one. */
  rows: [ -3.5, 5.6, 15.2 ],

  /** The far road, where a set was left standing. */
  road: 10.4,
} as const

// --- profiles ----------------------------------------------------------------

/** One section point: right, up (metres), the surface of the edge leaving it, and options. */
export interface PP {
  r:       number;
  u:       number;
  s:       SurfaceKey;
  ao?:     number;
  smooth?: boolean;
}

export interface Profile {
  points: PP[];
  closed: boolean;

  /** Start the sweep this many metres into the bay. */
  from?: number;

  /** Stop the sweep this many metres before the bay's end. */
  until?: number;
}

const pp = (r: number, u: number, s: SurfaceKey, ao = 1, smooth = false): PP =>
  ({ r, u, s, ao, smooth })

/** An arc of points, anticlockwise from a0 to a1 (radians), all smooth. */
function arc (cr: number, cu: number, rr: number, ru: number, a0: number, a1: number,
  n: number, s: SurfaceKey, ao = 1): PP[] {
  const out: PP[] = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n)
    out.push(pp(cr + Math.cos(a) * rr, cu + Math.sin(a) * ru, s, ao, true))
  }
  return out
}

/**
 * The viaduct's open section: the left parapet from its outer foot up, over
 * the coping and down to the cess and the bed, then the right one mirrored and
 * walked back down to its outer foot. Mirrored and reversed, each point takes
 * the surface of the edge that now leaves it, which is its predecessor's.
 */
function viaductSection (): PP[] {
  const V          = VIADUCT
  const left: PP[] = [
    pp(-V.outer, V.soffit, 'brick'),
    pp(-V.outer, V.string - V.course, 'coping'),
    pp(-V.outer - V.proud, V.string - V.course, 'coping'),
    pp(-V.outer - V.proud, V.string, 'coping'),
    pp(-V.outer, V.string, 'brick'),
    pp(-V.outer, V.under, 'coping'),
    pp(-V.outer - V.drip, V.under, 'coping'),
    pp(-V.outer - V.drip, V.coping, 'coping', 0.95),
    pp(-V.inner + V.drip, V.coping, 'coping', 0.95),
    pp(-V.inner + V.drip, V.under, 'coping', 0.85),
    pp(-V.inner, V.under, 'brick', 0.85),
    pp(-V.inner, V.cess, 'concreteDim', 0.5),
    pp(-V.bedTo, V.cess, 'ballast', 0.7),
    pp(-V.toe, V.bed, 'ballast', 0.55),
  ]
  const right = left.map((p, i) => pp(-p.r, p.u, i > 0 ? left[i - 1].s : 'brick', p.ao)).reverse()
  return [ ...left, ...right ]
}

/**
 * THE ANNEX: a low, wide hall, its floor a single slab the water can lie on;
 * the platform on it, short of both ends (its ramps are props); a girder over
 * each column row; and the pipes hung under the beams.
 */
function annexSection (): Profile[] {
  const { left, right, ceiling, girder, deck, edge, ramp, rows } = ANNEX

  const beams = rows.map((r): Profile => ({
    closed: false,
    points: [
      pp(r + 0.24, ceiling, 'tideSoffit', 0.7),
      pp(r + 0.24, girder, 'tideSoffit', 0.9),
      pp(r - 0.24, girder, 'tideSoffit', 0.9),
      pp(r - 0.24, ceiling, 'tideSoffit', 0.7),
    ],
  }))
  const pipe  = (r: number, u: number, radius: number, s: SurfaceKey): Profile =>
    ({ closed: true, from: ramp, until: ramp, points: arc(r, u, radius, radius, 0, -Math.PI * 2 + 0.8, 7, s) })

  return [{
    closed: true,
    points: [
      pp(left, -0.38, 'ballastWet', 0.65),
      pp(2.6, -0.38, 'concreteWet', 0.7),
      pp(right, -0.38, 'tideTile', 0.6),
      pp(right, ceiling, 'tideSoffit', 0.7),
      pp(left, ceiling, 'tideTile', 0.75),
    ],
  }, {
    closed: false,
    from:   ramp,
    until:  ramp,
    points: [
      pp(left, deck, 'tideFloor', 0.7),
      pp(edge - 0.62, deck, 'yellowWorn'),
      pp(edge - 0.32, deck, 'coping'),
      pp(edge, deck, 'tideConcrete'),
      pp(edge, -0.38, 'tideConcrete', 0.4),
    ],
  }, ...beams, pipe(3.35, 4.07, 0.08, 'girderRust'), pipe(3.62, 4.1, 0.05, 'steel'), pipe(-6.95, 3.75, 0.05, 'black'), pipe(-6.95, 3.6, 0.05, 'black') ]
}

/** Where THE CUT's brick face stands at height `u`. */
export const cutFace = (u: number): number => CUT.foot + (u - CUT.plinth) * CUT.batter

/**
 * The cross-sections. +r is the curve's `right`, which on this circuit is the
 * inside of the loop: the chord leaves to the right, so the two halls it
 * passes through are wide on the right.
 */
export function profilesFor (theme: Theme): Profile[] {
  switch (theme) {
    case Theme.STATION:
      // Walk it the way a wheel would: trackbed, up the platform riser, out
      // across the platform, up the back wall, back along the ceiling, down the
      // trackside wall. Trace the riser outward first and you build a wall in
      // front of the platform, hiding the thing the bay is named for.
      return [{
        closed: true,
        points: [
          pp(-3.7, -0.38, 'ballast', 0.55),
          pp(1.3, -0.38, 'concreteDim', 0.5),
          pp(1.3, 0.92, 'coping'),
          pp(1.62, 0.92, 'yellow'),
          pp(2.15, 0.92, 'floor'),
          pp(9.6, 0.92, 'tile', 0.6),
          pp(9.6, 3.6, 'plaster'),
          pp(9.6, 5.5, 'panel', 0.8),
          pp(8.8, 6.3, 'panel', 0.85),
          pp(-3, 6.3, 'panel', 0.85),
          pp(-3.7, 5.6, 'tile', 0.8),
        ],
      }]
    case Theme.TUBE: {
      // A bored tube: a circle with its invert filled to a flat trackbed.
      const R    = 2.9,
        cu       = 1.55
      const a0   = Math.atan2(-0.38 - cu, Math.sqrt(R * R - (cu + 0.38) ** 2))
      const half = Math.sqrt(R * R - (cu + 0.38) ** 2)
      const ring = arc(0, cu, R, R, a0, Math.PI - a0, 30, 'lining')
      // The invert meets the lining at a corner, not a curve: leave it sharp
      // or the trackbed's normal bends up into the wall.
      ring[0].smooth = false
      return [
        { closed: true, points: [ pp(-half, -0.38, 'concreteDim', 0.55), ...ring.slice(0, -1) ]},
        // Cable runs on hangers along the left wall: four thin closed circles,
        // walked clockwise so they face out.
        ...[ 0, 1, 2, 3 ].map(k => ({
          closed: true,
          points: arc(-2.35 + k * 0.03, 0.95 + k * 0.16, 0.045, 0.045, 0, -Math.PI * 2 + 0.6, 6, 'black'),
        })),
      ]
    }

    case Theme.CONCOURSE: {
      // A tall vaulted hall in glazed tile, wide to the right where the chord
      // diverges. The track runs in a ballasted well between two terrazzo
      // concourse floors at platform height, under a mezzanine gallery along
      // both walls. The right floor is its own section, stopped short of the
      // points (HALL.floorEnd), so from there the well opens out to the right
      // wall for the chord to swing across to its mouth.
      const { left: L, right: R, spring, well, floor, gallery, deck, depth } = HALL

      const vault =  arc((L + R) / 2, spring, (R - L) / 2, HALL.rise, 0, Math.PI, 16, 'tile', 0.9)
      return [{
        closed: true,
        points: [
          pp(-well, -0.38, 'ballast', 0.6),
          pp(R - 3, -0.38, 'concrete', 0.55),
          pp(R - 3, floor, 'terrazzo'),
          pp(R, floor, 'tile', 0.6),
          pp(R, gallery, 'panelDark', 0.7),
          pp(R - depth, gallery, 'darkGrey'),
          pp(R - depth, deck, 'terrazzo'),
          pp(R, deck, 'tile', 0.6),
          ...vault.slice(0, -1),
          pp(L, spring, 'tile'),
          pp(L, deck, 'terrazzo', 0.6),
          pp(L + depth, deck, 'darkGrey'),
          pp(L + depth, gallery, 'panelDark'),
          pp(L, gallery, 'tile', 0.7),
          pp(L, floor, 'terrazzo', 0.6),
          pp(-well, floor, 'concrete'),
        ],
      }, {
        // The right floor, open: the well's side, then the floor out to the
        // walkway along the wall.
        closed: false,
        until:  HALL.floorEnd,
        points: [
          pp(well, -0.38, 'concrete', 0.55),
          pp(well, floor, 'terrazzo'),
          pp(R - 3, floor, 'terrazzo'),
        ],
      }]
    }
    case Theme.CUT: {
      // An open trench under the day. Ten metres of retaining wall is what
      // makes it a cutting rather than a ditch: from a seat at two metres the
      // world above is only ever a strip of sky. Walked from the field on the
      // left to the field on the right: a coping, a brick face battered back
      // one in four, a concrete plinth, the drain at its foot, the cess, the
      // ballast shoulder, and the bed filled to the top of the sleepers.
      const left: PP[] = [
        pp(-60, CUT.top, 'dirt'),
        pp(-CUT.copingBack, CUT.top, 'coping'),
        pp(-CUT.copingFront, CUT.top, 'coping', 0.95),
        pp(-CUT.copingFront, CUT.soffit, 'coping', 0.9),
        pp(-cutFace(CUT.soffit), CUT.soffit, 'brickCut', 0.85),
        pp(-cutFace(CUT.plinth), CUT.plinth, 'concrete', 0.7),
        pp(-CUT.plinthFace, CUT.plinth - 0.1, 'concrete', 0.65),
        pp(-CUT.plinthFace, CUT.drain, 'concreteWet', 0.45),
        pp(-CUT.drainLip, CUT.drain, 'concreteDim', 0.5),
        pp(-CUT.drainLip, CUT.cess, 'ballastDark', 0.6),
        pp(-CUT.shoulder, CUT.cess, 'ballast', 0.65),
        pp(-CUT.crib, CUT.bed, 'ballast', 0.7),
      ]
      // The right is the left reflected, walked back to front.
      const right = left.map((p, i) => pp(-p.r, p.u, left[Math.max(0, i - 1)].s, p.ao))
      right.reverse()
      return [{ closed: false, points: [ ...left, ...right ]}]
    }
    case Theme.ANNEX:
      return annexSection()
    case Theme.VIADUCT:
      // The deck between two brick parapets, traced as an open section so the
      // parapets' outer faces look outward and their inner faces at the track.
      // Walked over: a stone string course along the outer face at deck
      // level, the parapet up to a coping that overhangs both faces, and a
      // concrete cess either side of the ballast bed (VIADUCT).
      return [{
        closed: false,
        points: viaductSection(),
      }, {
        // The soffit, for the arches seen from afar.
        closed: false,
        points: [ pp(4.1, -2.8, 'brickSoot'), pp(-4.1, -2.8, 'brickSoot') ],
      }]
    case Theme.STACKS:
      return [{
        closed: true,
        points: [
          pp(-7.2, -0.38, 'floor', 0.6),
          pp(7.2, -0.38, 'panelDark', 0.6),
          pp(7.2, 4.6, 'panelDark', 0.75),
          pp(-7.2, 4.6, 'panelDark', 0.75),
        ],
      }, {
        // The building's outside, for THE VIADUCT to look at: walked clockwise.
        closed: true,
        points: [
          pp(-26, -18, 'corrugated'),
          pp(-26, 13, 'concreteDim'),
          pp(26, 13, 'corrugated'),
          pp(26, -18, 'corrugated'),
        ],
      }, {
        // Overhead cable trays, seen from below: a U walked clockwise so its
        // underside and outer flanks face the aisle.
        closed: false,
        points: [ pp(-3.6, 3.9, 'steel'), pp(-3.6, 3.6, 'steel'), pp(-5.4, 3.6, 'steel'), pp(-5.4, 3.9, 'steel') ],
      }, {
        closed: false,
        points: [ pp(5.4, 3.9, 'steel'), pp(5.4, 3.6, 'steel'), pp(3.6, 3.6, 'steel'), pp(3.6, 3.9, 'steel') ],
      }]
    case Theme.DEPOT:
      return [{
        closed: false,
        points: [
          pp(-90, -0.42, 'dirt'),
          pp(-21, -0.42, 'ballastDark'),
          pp(21, -0.42, 'dirt'),
          pp(90, -0.42, 'dirt'),
        ],
      }]
    case Theme.TRESTLE:
      // A plate deck seen from above and below: a closed thin slab, walked
      // clockwise so every face looks out.
      return [{
        closed: true,
        points: [
          pp(-2.4, -0.3, 'deckRust'),
          pp(2.4, -0.3, 'deckRust'),
          pp(2.4, -0.95, 'deckRust'),
          pp(-2.4, -0.95, 'deckRust'),
        ],
      }]
    case Theme.CHORD:
    default: {
      // A horseshoe bore in old brick, wet underfoot.
      const crown = arc(0, 1.7, 3.3, 3.1, 0, Math.PI, 14, 'brickSoot', 0.9)
      return [{
        closed: true,
        points: [
          pp(-3.1, -0.38, 'ballastWet', 0.5),
          pp(3.1, -0.38, 'brickSoot', 0.5),
          pp(3.3, 1.7, 'brickSoot'),
          ...crown.slice(1, -1),
          pp(-3.3, 1.7, 'brickSoot'),
        ],
      }]
    }
  }
}

/**
 * The earth behind a wall: the bay's main section pushed outward and left
 * whole. A fractured wall opens gaps, and what a gap in a tunnel shows is not
 * the sky — it is the ground the tunnel was dug through. Without this layer
 * the sky map behind everything showed through every crack as white glass.
 * Bays built in the air (the viaduct, the trestle) have nothing behind them,
 * and their gaps rightly show what is out there.
 */
export function rockLayer (theme: Theme, depth = 1.6): Profile | null {
  if (theme === Theme.VIADUCT || theme === Theme.TRESTLE)
    return null

  const main     = profilesFor(theme)[0]
  const pts      = main.points
  const n        = pts.length
  const normalOf = (a: PP, b: PP): [ number, number ] => {
    const dr = b.r - a.r,
      du     = b.u - a.u
    const l  = Math.hypot(dr, du) || 1
    return [ -du / l, dr / l ]
  }
  const points = pts.map((p, i) => {
    const hasPrev = main.closed || i > 0
    const hasNext = main.closed || i < n - 1
    const a       = hasPrev ? normalOf(pts[(i - 1 + n) % n], p) : null
    const b       = hasNext ? normalOf(p, pts[(i + 1) % n]) : null
    let nr = (a?.[0] ?? 0) + (b?.[0] ?? 0)
    let nu = (a?.[1] ?? 0) + (b?.[1] ?? 0)
    const l = Math.hypot(nr, nu) || 1
    nr /= l
    nu /= l
    return pp(p.r - nr * depth, p.u - nu * depth, 'void' as SurfaceKey, 1, false)
  })
  return { closed: main.closed, points }
}

/**
 * The opening a bay presents to the bay before it, as a polygon in the wall
 * plane (right, up). Used to cut the portal in a headwall; null where a bay
 * has no mouth to speak of.
 */
export function portalFor (theme: Theme): [ number, number ][] | null {
  const rectArch = (hw: number, h: number, rise: number): [ number, number ][] => {
    const pts: [ number, number ][] = [[ -hw, -0.6 ], [ hw, -0.6 ], [ hw, h ]]
    for (let i = 1; i < 10; i++) {
      const a = i / 10 * Math.PI
      pts.push([ Math.cos(a) * hw, h + Math.sin(a) * rise ])
    }
    pts.push([ -hw, h ])
    return pts
  }
  switch (theme) {
    case Theme.STATION: return rectArch(3.9, 4.6, 1.5)
    case Theme.TUBE: {
      const pts: [ number, number ][] = []
      for (let i = 0; i < 24; i++) {
        const a = -Math.PI / 2 + i / 24 * Math.PI * 2
        pts.push([ Math.cos(a) * 2.95, Math.max(-0.6, 1.55 + Math.sin(a) * 2.95) ])
      }
      return pts
    }
    case Theme.CUT: return [[ -4.9, -0.6 ], [ 4.9, -0.6 ], [ 4.9, 6.4 ], [ -4.9, 6.4 ]]
    case Theme.ANNEX: return [[ -4.6, -0.6 ], [ 4.6, -0.6 ], [ 4.6, 4.6 ], [ -4.6, 4.6 ]]
    case Theme.VIADUCT: return rectArch(4.4, 3.8, 1.8)
    case Theme.STACKS: return [[ -4.4, -0.6 ], [ 4.4, -0.6 ], [ 4.4, 4.5 ], [ -4.4, 4.5 ]]
    case Theme.CHORD: return rectArch(3.3, 1.7, 3.1)
    default: return null
  }
}

// --- the sweep -----------------------------------------------------------------

/**
 * Insert points beside concave corners and darken the corners themselves.
 * Concave, seen from the front, is a left turn: the front is on the left of
 * the walk, so turning toward it folds the surface in on the viewer.
 */
export function refine (profile: Profile): PP[] {
  const src     = profile.points
  const n       = src.length
  const concave = src.map((p, i) => {
    if (!profile.closed && (i === 0 || i === n - 1))
      return false

    const a     = src[(i - 1 + n) % n]
    const b     = src[(i + 1) % n]
    const e1r   = p.r - a.r,
      e1u       = p.u - a.u
    const e2r   = b.r - p.r,
      e2u       = b.u - p.u
    const cross = e1r * e2u - e1u * e2r
    const l1    = Math.hypot(e1r, e1u),
      l2        = Math.hypot(e2r, e2u)
    return !p.smooth && l1 > 1e-6 && l2 > 1e-6 && cross / (l1 * l2) > 0.35
  })

  const out: PP[] = []
  const edges     = profile.closed ? n : n - 1
  for (let i = 0; i < n; i++) {
    const p = src[i]
    out.push({ ...p, ao: (p.ao ?? 1) * (concave[i] ? 0.42 : 1) })
    if (i >= edges)
      continue

    const q    = src[(i + 1) % n]
    const len  = Math.hypot(q.r - p.r, q.u - p.u)
    const lerp = (t: number, ao: number): PP => ({
      r:      p.r + (q.r - p.r) * t,
      u:      p.u + (q.u - p.u) * t,
      s:      p.s,
      ao:     ((p.ao ?? 1) + ((q.ao ?? 1) - (p.ao ?? 1)) * t) * ao,
      smooth: false,
    })
    // Beside a darkened corner, two extra points carry the gradient out into
    // the face; without them the interpolation smears a corner's occlusion
    // across a whole wall.
    if (len > 1.4) {
      if (concave[i]) {
        out.push(lerp(0.22 / len, 0.66))
        out.push(lerp(0.7 / len, 0.88))
      }
      if (concave[(i + 1) % n]) {
        out.push(lerp(1 - 0.7 / len, 0.88))
        out.push(lerp(1 - 0.22 / len, 0.66))
      }
    }
  }
  return out
}
