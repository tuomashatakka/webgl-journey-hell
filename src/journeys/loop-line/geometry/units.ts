import { createMeshBuilder, fracture } from '𐕣/geometry/meshBuilder'
import type { MeshBuilder } from '𐕣/geometry/meshBuilder'
import { mulberry32 } from '𐕣/math/rng'
import { SurfaceKey } from './surfaces'
import { ANNEX, CUT, HALL, cutFace } from './profiles'
import { CAR_HALF, carBody, cylX } from './rolling'

/** Sleeper pitch, metres. */
export const TIE_PITCH = 0.744

/** An overbridge's girders: half their span across the cut, and their offset along the track. */
const BRIDGE_SPAN   = 9.6
const BRIDGE_GIRDER = 3.9

/** A parked car's bogie centres off its middle, and its wheels on the rail head. */
const BOGIE_PITCH = 6.1
const WHEEL_R     = 0.42
const RAIL_TOP    = 0.144

/** Half the depth of the running shed, metres. */
const SHED_HALF = 13

export const UNITS: Record<string, UnitSpec> = {
  sleeperConcrete: { surface: 'concreteDim', cell: 0.9, build: b => b.box(0, -0.1, 0, 1.3, 0.09, 0.13) },
  sleeperWood:     { surface: 'wood', cell: 0.9, build: b => b.box(0, -0.1, 0, 1.32, 0.08, 0.13) },
  rail:            {
    surface: 'rail',
    cell:    0,
    build:   b => {
      for (const side of [ -1, 1 ]) {
        b.box(side * 0.7175, 0.076, 0, 0.034, 0.068, 0.372) // head and web
        b.box(side * 0.7175, 0.004, 0, 0.072, 0.012, 0.372) // foot
        b.box(side * 0.7175, -0.018, 0, 0.11, 0.012, 0.09) // baseplate
      }
    },
  },
  conductor: {
    // The third rail, on its insulators: what a people-mover actually runs on.
    surface: 'steel',
    cell:    0,
    fine:    true,
    build:   b => {
      b.box(1.36, 0.14, 0, 0.045, 0.04, 0.372)
      b.box(1.36, 0.05, 0, 0.05, 0.06, 0.06)
    },
  },

  column:     { surface: 'tile', cell: 1.2, build: b => b.box(0, 2.7, 0, 0.42, 2.7, 0.42) },
  columnCap:  { surface: 'darkGrey', cell: 0, build: b => b.box(0, 5.25, 0, 0.5, 0.12, 0.5) },
  // Benches face +x (local left), so one on the right of the track faces it.
  benchSlats: {
    surface: 'wood',
    cell:    0.5,
    build:   b => {
      for (let i = 0; i < 3; i++)
        b.box(0.16 - i * 0.16, 0.46, 0, 0.06, 0.025, 0.95)
      b.box(-0.24, 0.78, 0, 0.025, 0.12, 0.95)
    },
  },
  benchLegs: {
    surface: 'darkGrey',
    cell:    0,
    fine:    true,
    build:   b => {
      for (const z of [ -0.8, 0.8 ]) {
        b.box(0, 0.23, z, 0.22, 0.23, 0.03)
        b.box(-0.24, 0.62, z, 0.02, 0.2, 0.03)
      }
    },
  },
  roundelRing: { surface: 'red', cell: 0, build: b => disc(b, 0.62, 0.92, 0, 28) },
  roundelDisc: { surface: 'white', cell: 0, build: b => disc(b, 0, 0.62, 0, 28) },
  roundelBar:  { surface: 'blue', cell: 0, build: b => b.box(0, 0, 0.012, 1.15, 0.16, 0.012) },
  poster:      { surface: 'poster', cell: 0, build: b => b.box(0, 0, 0, 0.012, 0.75, 1.05) },
  posterFrame: { surface: 'darkGrey', cell: 0, fine: true, build: b => b.box(0, 0, 0, 0.008, 0.82, 1.12) },

  fluoroBody:   { surface: 'greyPaint', cell: 0.6, build: b => b.box(0, 0.05, 0, 0.12, 0.05, 1.3) },
  fluoroTube:   { surface: 'fluoro', cell: 0, build: b => b.box(0, -0.02, 0, 0.06, 0.025, 1.22) },
  bulkBody:     { surface: 'darkGrey', cell: 0.3, build: b => b.box(0, 0, 0, 0.06, 0.16, 0.24) },
  bulkGlass:    { surface: 'bulb', cell: 0, build: b => b.box(-0.07, 0, 0, 0.025, 0.11, 0.17) },
  pendantRod:   { surface: 'black', cell: 0, build: b => cylY(b, 0, 0.3, 4.2, 0, 0.02, 6) },
  pendantShade: { surface: 'greyPaint', cell: 0, build: b => cylY(b, 0, 0.18, 0.42, 0, 0.55, 14) },
  pendantGlobe: { surface: 'bulb', cell: 0, build: b => sphere(b, 0, 0.05, 0, 0.36, 7) },
  lampPost:     { surface: 'darkGrey',
    cell:    0.8,
    build:   b => {
      cylY(b, 0, 0, 5.2, 0, 0.07, 8)
      b.box(0.55, 5.2, 0, 0.6, 0.04, 0.04)
    } },
  lampHead: { surface: 'sodium', cell: 0, build: b => b.box(1.05, 5.1, 0, 0.2, 0.05, 0.12) },

  rib: { surface: 'lining', cell: 0.9, build: b => ribRing(b, 1.55, 2.9, 0.14, 0.09, 36, -0.72, Math.PI + 0.72) },

  shutter:      { surface: 'corrugRust', cell: 1, build: b => b.box(0, 1.85, 0, 0.06, 1.85, 2.6) },
  shopSign:     { surface: 'poster', cell: 0, build: b => b.box(0, 4.35, 0, 0.18, 0.35, 2.6) },
  railPost:     { surface: 'greyPaint', cell: 0, build: b => b.box(0, 0.55, 0, 0.03, 0.55, 0.03) },
  railTop:      { surface: 'greyPaint', cell: 0, build: b => b.box(0, 1.1, 0, 0.04, 0.03, 1.05) },
  pointMachine: { surface: 'green', cell: 0.5, build: b => b.box(0, 0.25, 0, 0.35, 0.28, 0.7) },

  // THE CUT. Each piece is built outward along local +x (left) from the
  // centre line, so the left wall's is placed as it is and the right's turned
  // round; heights are the section's, so they stand at u = 0.
  //
  // A counterfort every 6.5 m: brick standing proud of the face and battered
  // with it, down into the drain, under a sloped stone cap.
  buttress: {
    surface: 'brickCut',
    cell:    1.6,
    build:   b => {
      for (const poly of buttressSections())
        prism(b, poly, -0.5, 0.5)
    },
  },
  buttressCap: {
    surface: 'coping',
    cell:    0,
    build:   b => {
      const [ , , crown, knee ] = buttressSections()[1]
      prism(b, [ knee, crown, [ crown[0], crown[1] + 0.12 ], [ knee[0] - 0.06, knee[1] + 0.12 ]], -0.56, 0.56)
    },
  },
  // The pipe end of a weep hole, a little proud of the face, 2.2 m up.
  weepPipe: { surface: 'black', cell: 0, fine: true, build: b => b.box(cutFace(2.2) - 0.03, 2.2, 0, 0.07, 0.05, 0.05) },
  // Concrete cable troughing along the cess, a lid every two metres.
  trough:   { surface: 'concreteDim', cell: 0, fine: true, build: b => b.box(0, CUT.cess + 0.12, 0, 0.22, 0.12, 0.97) },
  // A location case: the grey cabinet the signalling lives in, on its plinth.
  locCase:  {
    surface: 'steel',
    cell:    0,
    build:   b => {
      b.box(0, CUT.cess + 0.95, 0, 0.32, 0.7, 0.55)
      b.box(0, CUT.cess + 1.7, 0, 0.36, 0.05, 0.6)
      b.box(0, CUT.cess + 0.12, 0, 0.26, 0.12, 0.48)
    },
  },
  // An overbridge: two plate girders across the cut, resting on bed stones
  // on the face, with cross girders under the deck between them. From the
  // train it is a deep steel fascia with its stiffeners, and from under it a
  // ribbed soffit.
  overbridgeGirder: {
    surface: 'girderRust',
    cell:    3,
    build:   b => {
      for (const z of [ -BRIDGE_GIRDER, BRIDGE_GIRDER ]) {
        b.box(0, 10.1, z, BRIDGE_SPAN, 0.75, 0.03) // web
        b.box(0, 9.38, z, BRIDGE_SPAN, 0.03, 0.22) // flanges
        b.box(0, 10.82, z, BRIDGE_SPAN, 0.03, 0.22)
        for (let x = -7.2; x <= 7.21; x += 1.2)
          b.box(x, 10.1, z, 0.012, 0.72, 0.2) // stiffeners, both faces
      }
      for (let x = -6.4; x <= 6.41; x += 1.6) {
        b.box(x, 9.62, 0, 0.012, 0.25, BRIDGE_GIRDER - 0.03)
        b.box(x, 9.38, 0, 0.11, 0.02, BRIDGE_GIRDER - 0.03)
      }
    },
  },
  overbridgeDeck:    { surface: 'concreteDim', cell: 3.5, build: b => b.box(0, 9.95, 0, BRIDGE_SPAN, 0.08, BRIDGE_GIRDER - 0.03) },
  overbridgeRailing: {
    surface: 'darkGrey',
    cell:    0,
    build:   b => {
      for (const z of [ -BRIDGE_GIRDER, BRIDGE_GIRDER ]) {
        for (let x = -8.4; x <= 8.41; x += 1.2)
          b.box(x, 11.3, z, 0.03, 0.45, 0.03)
        b.box(0, 11.76, z, 8.45, 0.025, 0.04)
        b.box(0, 11.3, z, 8.45, 0.015, 0.015)
      }
    },
  },
  overbridgeBearing: {
    surface: 'coping',
    cell:    0,
    build:   b => {
      for (const x of [ -7.45, 7.45 ])
        for (const z of [ -BRIDGE_GIRDER, BRIDGE_GIRDER ])
          b.box(x, 9.2, z, 0.3, 0.16, 0.42)
    },
  },
  // The annex mouth in the cut's end wall: stone jambs, a lintel, and a
  // coping along the parapet the wall carries above the fields. Built just in
  // front of the wall's plane, which is local z = 0.
  portalStone: {
    surface: 'coping',
    cell:    0,
    build:   b => {
      for (const x of [ -4.9, 4.9 ])
        b.box(x, 2.11, -0.15, 0.3, 2.49, 0.15)
      b.box(0, 5.05, -0.18, 5.4, 0.45, 0.18)
      b.box(0, 11.82, -0.2, 8.9, 0.12, 0.3)
    },
  },

  fencePost: { surface: 'darkGrey',
    cell:    0,
    fine:    true,
    build:   b => {
      b.box(0, 11.3, 0, 0.04, 0.95, 0.04)
      b.box(0, 12.15, 0.75, 0.025, 0.025, 0.78)
      b.box(0, 10.9, 0.75, 0.025, 0.025, 0.78)
    } },
  signalPost: { surface: 'darkGrey',
    cell:    0.6,
    build:   b => {
      cylY(b, 0, 0, 3.4, 0, 0.07, 8)
      b.box(0, 3.75, 0, 0.22, 0.42, 0.14)
    } },
  signalLens: { surface: 'signal',
    cell:    0,
    build:   b => {
      b.box(0, 3.95, -0.15, 0.08, 0.08, 0.012)
      b.box(0, 3.62, -0.15, 0.08, 0.08, 0.012)
    } },

  // A tiled shaft with its corners cut, under a concrete head (annexHead).
  annexColumn: { surface: 'tideTile', cell: 1.4, build: b => octagon(b, [[ -0.4, 0.36 ], [ 3.55, 0.36 ]], 0.1) },
  beam:        {
    surface: 'tideSoffit',
    cell:    2.5,
    build:   b => b.box(0, (ANNEX.beam + ANNEX.ceiling) / 2, 0, (ANNEX.right - ANNEX.left) / 2, (ANNEX.ceiling - ANNEX.beam) / 2, 0.24),
  },
  tubeLight: { surface: 'greenTube', cell: 0, build: b => b.box(0, 4.1, 0, 0.05, 0.03, 0.75) },

  pier: { surface: 'brick', cell: 3, build: b => b.box(0, -9.5, 0, 4.1, 6.7, 1.1) },
  arch: {
    surface: 'brickSoot',
    cell:    3,
    build:   b => {
      // A barrel vault spanning between two piers 12 m apart (local z), its
      // crown under the deck soffit. Seen from below it is the viaduct.
      const span = 4.9,
        rise     = 3.6,
        crownY   = -3.2
      const seg  = 12
      for (let i = 0; i < seg; i++) {
        const a0 = Math.PI * i / seg,
          a1     = Math.PI * (i + 1) / seg
        const z0 = Math.cos(a0) * span,
          z1     = Math.cos(a1) * span
        const y0 = crownY - rise + Math.sin(a0) * rise,
          y1     = crownY - rise + Math.sin(a1) * rise
        b.quad([ 4.05, y0, z0 ], [ 4.05, y1, z1 ], [ -4.05, y1, z1 ], [ -4.05, y0, z0 ])
      }
    },
  },
  building:      { surface: 'windows', cell: 0, build: b => b.box(0, 0.5, 0, 0.5, 0.5, 0.5) },
  buildingBrick: { surface: 'windowsBrick', cell: 0, build: b => b.box(0, 0.5, 0, 0.5, 0.5, 0.5) },
  streetLamp:    { surface: 'sodium', cell: 0, build: b => sphere(b, 0, 0, 0, 0.35, 4) },

  // A 45 U cabinet, 600 by 1100 by 2200: the shader draws its face from these
  // dimensions, so they change together.
  rack:      { surface: 'rack', cell: 0.6, build: b => b.box(0, 1.1, 0, 0.55, 1.1, 0.3) },
  // A batten on drop rods: a tube under a reflector, with a gap to the next.
  coldStrip: { surface: 'cold', cell: 0, build: b => b.box(0, 4.3, 0, 0.06, 0.035, 0.75) },
  coldBody:  {
    surface: 'darkGrey',
    cell:    0,
    build:   b => {
      b.box(0, 4.36, 0, 0.14, 0.025, 0.82)
      for (const z of [ -0.6, 0.6 ])
        b.box(0, 4.49, z, 0.012, 0.11, 0.012)
    },
  },
  // A roof beam across the hall, with the flange the battens hang beside.
  stackBeam: {
    surface: 'steel',
    cell:    0,
    build:   b => {
      b.box(0, 4.47, 0, 7.2, 0.13, 0.035)
      b.box(0, 4.33, 0, 7.2, 0.012, 0.09)
    },
  },

  // THE DEPOT's parked sets. A car is a body shell 17.2 m long with
  // tumblehome sides and a curved roof (the shader draws its windows, doors,
  // livery and the lit saloon behind the glass), an underframe and two
  // bogies; consecutive cars stand 18.4 m apart, so their bellows meet.
  carriage: {
    surface: 'carriage',
    cell:    1.8,
    build:   b => carBody(b),
  },
  carriageFrame: {
    surface: 'darkGrey',
    cell:    0,
    build:   b => {
      // Solebars under the skirt, equipment cases between the bogies, the
      // gangway bellows at both ends and a coupler under each.
      for (const x of [ -1.12, 1.12 ])
        b.box(x, 0.98, 0, 0.06, 0.08, CAR_HALF - 0.1)
      for (const [ z, hz, hx, hy ] of [[ -3.1, 1.15, 0.9, 0.26 ], [ -0.6, 0.7, 0.75, 0.2 ], [ 1.2, 0.55, 0.95, 0.3 ], [ 3.3, 1, 0.8, 0.24 ]])
        b.box(0, 1.05 - hy, z, hx, hy, hz)
      for (const side of [ -1, 1 ]) {
        b.box(0, 2.15, side * (CAR_HALF + 0.3), 0.62, 1.02, 0.3)
        b.box(0, 0.86, side * (CAR_HALF + 0.25), 0.12, 0.09, 0.35)
      }
    },
  },
  bogie: { surface: 'black',
    cell:    0,
    build:   b => {
      for (const zc of [ -BOGIE_PITCH, BOGIE_PITCH ]) {
        for (const x of [ -1.02, 1.02 ]) {
          // Side frame, with its spring nests over the axleboxes.
          b.box(x, 0.66, zc, 0.07, 0.1, 1.55)
          for (const za of [ -1.25, 1.25 ]) {
            b.box(x, 0.57, zc + za, 0.11, 0.13, 0.16)
            b.box(x, 0.84, zc + za, 0.09, 0.08, 0.12)
          }
        }
        // Transom and bolster.
        b.box(0, 0.68, zc, 1.02, 0.09, 0.2)
        b.box(0, 0.88, zc, 0.85, 0.08, 0.32)
        for (const za of [ -1.25, 1.25 ]) {
          b.box(0, WHEEL_R + RAIL_TOP, zc + za, 0.82, 0.05, 0.05)
          for (const x of [ -0.7175, 0.7175 ])
            cylX(b, x - 0.06, x + 0.06, WHEEL_R + RAIL_TOP, zc + za, WHEEL_R, 14)
        }
      }
    } },
  // A siding's own ballast bed, a 6 m length: placed every 5.6 m, so they lap.
  sidingBed: {
    surface: 'ballastDark',
    cell:    0,
    build:   b => prism(b, [[ -2.35, -0.42 ], [ 2.35, -0.42 ], [ 1.6, -0.17 ], [ -1.6, -0.17 ]], -3, 3),
  },
  mast: { surface: 'steel',
    cell:    2,
    build:   b => {
      cylY(b, 0, 0, 22, 0, 0.22, 8)
      b.box(0, 22.2, 0, 1.6, 0.12, 0.35)
    } },
  floodHead: { surface: 'sodium',
    cell:    0,
    build:   b => {
      for (const x of [ -1.1, -0.37, 0.37, 1.1 ])
        b.box(x, 21.8, 0, 0.3, 0.22, 0.2)
    } },
  // The running shed, one 20.4 m bay of it: brick-plinthed corrugated walls
  // 26 m deep, a gabled roof whose ridge runs with the track, a stanchion at
  // each bay line, an eaves gutter, and a band of works glazing along the
  // side that faces the yard (local +x), lit from inside.
  shed: {
    surface: 'corrugRust',
    cell:    0,
    build:   b => b.box(0, 5.2, 0, SHED_HALF, 4.4, 10.2),
  },
  shedPlinth: { surface: 'brickSoot', cell: 0, build: b => b.box(0, 0.4, 0, SHED_HALF + 0.08, 0.4, 10.2) },
  shedRoof:   {
    surface: 'corrugDark',
    cell:    0,
    build:   b => prism(b, [[ -SHED_HALF - 0.5, 9.45 ], [ SHED_HALF + 0.5, 9.45 ], [ 0, 13.6 ]], -10.2, 10.2),
  },
  shedFrame: {
    surface: 'girderRust',
    cell:    0,
    build:   b => {
      b.box(SHED_HALF + 0.12, 4.8, 10.2, 0.12, 4.8, 0.16)
      b.box(SHED_HALF + 0.42, 9.5, 0, 0.14, 0.12, 10.2)
      b.box(SHED_HALF + 0.3, 4.8, 9.6, 0.05, 4.7, 0.05)
    },
  },
  shedGlass: {
    surface: 'shedGlass',
    cell:    0,
    build:   b => {
      for (const z of [ -6.4, 0, 6.4 ])
        b.box(SHED_HALF + 0.02, 6.1, z, 0.03, 1.2, 2.6)
    },
  },

  bent: {
    surface: 'steel',
    cell:    2.5,
    build:   b => {
      for (const x of [ -2.2, 2.2 ]) {
        b.box(x, -20.8, 0, 0.16, 20, 0.16)
        b.box(x * 1.55, -38, 0, 0.14, 4, 0.14)
      }
      for (const y of [ -4, -11, -18, -25, -32 ]) {
        b.box(0, y, 0, 2.3, 0.08, 0.08)
        // Diagonal: approximated as a stepped pair, which reads as bracing
        // from a moving train and costs nothing.
        b.box(-1.1, y - 1.8, 0, 1.1, 0.06, 0.06)
        b.box(1.1, y - 3.6, 0, 1.1, 0.06, 0.06)
      }
    },
  },
  trestleRailPost: { surface: 'steel', cell: 0, build: b => b.box(0, 0.5, 0, 0.035, 0.5, 0.035) },
  trestleRail:     { surface: 'steel', cell: 0, build: b => b.box(0, 1, 0, 0.03, 0.03, 1.5) },
  redLamp:         { surface: 'redLamp', cell: 0, build: b => sphere(b, 0, 2.6, 0, 0.13, 6) },
  redPost:         { surface: 'darkGrey', cell: 0, build: b => cylY(b, 0, -0.3, 2.5, 0, 0.05, 6) },

  // THE CONCOURSE, placed on the centre line. A brick rib under the vault
  // every bay, carried down the wall to the gallery on a pilaster; local x is
  // left, so the hall's centre (right of the track) is at negative x.
  vaultRib: {
    surface: 'brick',
    cell:    2.2,
    build:   b => {
      const cx = -(HALL.left + HALL.right) / 2
      ellipseRib(b, cx, HALL.spring, (HALL.right - HALL.left) / 2 + 0.05, HALL.rise + 0.05, 0.5, 0.3, 28)
      for (const x of [ -HALL.right + 0.18, -HALL.left - 0.18 ])
        b.box(x, (HALL.deck + HALL.spring) / 2, 0, 0.22, (HALL.spring - HALL.deck) / 2, 0.36)
    },
  },
  // A cast-iron column under each gallery's front: a base, a shaft, a capital
  // under the soffit.
  hallColumn: {
    surface: 'girder',
    cell:    0,
    build:   b => {
      b.box(0, HALL.floor + 0.12, 0, 0.3, 0.12, 0.3)
      cylY(b, 0, HALL.floor + 0.24, HALL.gallery - 0.3, 0, 0.16, 12)
      b.box(0, HALL.gallery - 0.2, 0, 0.26, 0.1, 0.26)
      b.box(0, HALL.gallery - 0.05, 0, 0.34, 0.05, 0.34)
    },
  },

  // THE VIADUCT's city, on its roofs: plant rooms and lift overruns, and a
  // timber water tank on legs. Unit sized, standing on y = 0, scaled per
  // instance. Last in the table, so no other prop's fracture seed moves.
  roofPlant: { surface: 'corrugDark', cell: 0, build: b => b.box(0, 0.5, 0, 0.5, 0.5, 0.5) },
  waterTank: {
    surface: 'planks',
    cell:    0,
    build:   b => {
      for (const x of [ -0.32, 0.32 ])
        for (const z of [ -0.32, 0.32 ])
          b.box(x, 0.15, z, 0.035, 0.15, 0.035)
      cylY(b, 0, 0.3, 1, 0, 0.5, 14)
      lid(b, 1, 0.5, 14)
    },
  },

  // An obstruction lamp's arm out of the turnback's cliff. New units go last:
  // a unit's fracture seed is its place in this table.
  cliffArm: { surface: 'darkGrey', cell: 0, build: b => b.box(0, 2.45, 1.7, 0.05, 0.05, 1.8) },

  // THE ANNEX. The head a column carries its beam on: a collar, a flare, a slab.
  annexHead: {
    surface: 'tideConcrete',
    cell:    0,
    build:   b => octagon(b, [[ 3.5, 0.41 ], [ 3.62, 0.41 ], [ 4.08, 0.78 ], [ 4.21, 0.78 ]], 0.12),
  },
  // The platform's end: a ramp down to the track, and what is under it.
  annexRamp: {
    surface: 'tideConcrete',
    cell:    1.4,
    build:   b => {
      const w = (ANNEX.edge - ANNEX.left) / 2
      const y = ANNEX.deck
      b.quad([ -w, y, 0 ], [ -w, -0.4, 6.5 ], [ w, -0.4, 6.5 ], [ w, y, 0 ])
      for (const x of [ -w, w ])
        b.tri(x, y, 0, x, -0.4, x < 0 ? 0 : 6.5, x, -0.4, x < 0 ? 6.5 : 0)
    },
  },
  // The trough a tube hangs in: a folded reflector on two rods.
  tubeTrough: {
    surface: 'greyPaint',
    cell:    0,
    fine:    true,
    build:   b => {
      b.box(0, 4.17, 0, 0.05, 0.035, 0.8)
      b.box(0.1, 4.15, 0, 0.06, 0.008, 0.8)
      b.box(-0.1, 4.15, 0, 0.06, 0.008, 0.8)
      for (const z of [ -0.6, 0.6 ])
        b.box(0, 4.37, z, 0.012, 0.18, 0.012)
    },
  },
  // Straps the pipes hang by, one set under each beam; local x is left.
  pipeStrap: {
    surface: 'steel',
    cell:    0,
    fine:    true,
    build:   b => {
      b.box(-3.48, 3.97, 0, 0.24, 0.012, 0.03)
      for (const x of [ -3.24, -3.72 ])
        b.box(x, 4.08, 0, 0.01, 0.14, 0.03)
    },
  },
  wayBoard: { surface: 'wayBoard', cell: 0, build: b => b.box(0, 3.62, 0, 1.05, 0.15, 0.05) },
  wayFrame: {
    surface: 'darkGrey',
    cell:    0,
    fine:    true,
    build:   b => {
      b.box(0, 3.785, 0, 1.08, 0.015, 0.07)
      b.box(0, 3.455, 0, 1.08, 0.015, 0.07)
      for (const x of [ -0.8, 0.8 ])
        b.box(x, 4.34, 0, 0.015, 0.56, 0.015)
    },
  },
}

/**
 * One prop family: a unit mesh, the surface it is drawn with, and how coarsely
 * it shatters (0 = never). Multi-material props are several families placed
 * with the same instance data.
 */
export interface UnitSpec {
  surface: SurfaceKey;
  cell:    number;

  /** Too small to be made out in THE ANNEX's water: left out of its reflection. */
  fine?: boolean;
  build: (b: MeshBuilder) => void;
}

// --- unit props -----------------------------------------------------------------

/** A flat disc or ring in the local xy plane, facing +z, both sides. */
function disc (b: MeshBuilder, r0: number, r1: number, z: number, seg: number): void {
  for (const side of [ 1, -1 ]) {
    const base = b.vertexCount
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2
      const c = Math.cos(a),
        s     = Math.sin(a)
      b.vertex(c * r0, s * r0, z + side * 0.004, 0, 0, side, 0, 0)
      b.vertex(c * r1, s * r1, z + side * 0.004, 0, 0, side, 0, 0)
    }
    for (let i = 0; i < seg; i++) {
      const a0 = base + i * 2,
        a1     = a0 + 2
      if (side > 0) {
        b.face(a0, a0 + 1, a1 + 1)
        b.face(a0, a1 + 1, a1)
      }
      else {
        b.face(a0, a1 + 1, a0 + 1)
        b.face(a0, a1, a1 + 1)
      }
    }
  }
}

/**
 * A counterfort's section in (out, up), as two convex polygons wound
 * anticlockwise: the block in the drain, and the battered pier above it, whose
 * last two corners are the top of its slope (at the wall, then at the front).
 */
function buttressSections (): [ number, number ][][] {
  const front = CUT.drainLip + 0.25
  const back  = CUT.foot + 0.3
  const knee  = cutFace(9.45) - 0.35
  const crown = cutFace(9.9) + 0.2
  return [
    [[ front, CUT.drain ], [ back, CUT.drain ], [ back, CUT.plinth ], [ front, CUT.plinth ]],
    [[ front, CUT.plinth ], [ back, CUT.plinth ], [ crown, 9.9 ], [ knee, 9.45 ]],
  ]
}

/**
 * A square shaft with its corners cut back by `cut`, up local y through
 * `levels` of (height, half width): a column, or the flare of its head.
 */
function octagon (b: MeshBuilder, levels: [ number, number ][], cut: number): void {
  const ring = (h: number): [ number, number ][] => {
    const w = h - cut
    return [[ -w, h ], [ w, h ], [ h, w ], [ h, -w ], [ w, -h ], [ -w, -h ], [ -h, -w ], [ -h, w ]]
  }
  for (let l = 0; l + 1 < levels.length; l++) {
    const [ y0, h0 ] = levels[l]
    const [ y1, h1 ] = levels[l + 1]
    const lower      = ring(h0)
    const upper      = ring(h1)
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      b.quad([ lower[i][0], y0, lower[i][1] ], [ lower[j][0], y0, lower[j][1] ],
             [ upper[j][0], y1, upper[j][1] ], [ upper[i][0], y1, upper[i][1] ])
    }
  }
}

/** A convex polygon in local (x, y), wound anticlockwise, extruded from z0 to z1 and capped. */
function prism (b: MeshBuilder, poly: [ number, number ][], z0: number, z1: number): void {
  const n = poly.length
  for (let i = 0; i < n; i++) {
    const [ px, py ] = poly[i]
    const [ qx, qy ] = poly[(i + 1) % n]
    b.quad([ px, py, z0 ], [ qx, qy, z0 ], [ qx, qy, z1 ], [ px, py, z1 ])
  }
  for (let i = 1; i < n - 1; i++) {
    const [ ax, ay ] = poly[0]
    const [ bx, by ] = poly[i]
    const [ cx, cy ] = poly[i + 1]
    b.tri(ax, ay, z1, bx, by, z1, cx, cy, z1)
    b.tri(ax, ay, z0, cx, cy, z0, bx, by, z0)
  }
}

/** A cylinder along local y, capped, for posts, masts and pendants. */
/** A flat disc facing up at height y: the lid on a vertical cylinder. */
function lid (b: MeshBuilder, y: number, r: number, seg: number): void {
  const centre = b.vertexCount
  b.vertex(0, y, 0, 0, 1, 0, 0, 0)
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2
    b.vertex(Math.cos(a) * r, y, Math.sin(a) * r, 0, 1, 0, 0, 0)
  }
  for (let i = 0; i < seg; i++)
    b.face(centre, centre + i + 2, centre + i + 1)
}

function cylY (b: MeshBuilder, x: number, y0: number, y1: number, z: number, r: number, seg = 10): void {
  const base = b.vertexCount
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2
    const c = Math.cos(a),
      s     = Math.sin(a)
    b.vertex(x + c * r, y0, z + s * r, c, 0, s, 0, 0)
    b.vertex(x + c * r, y1, z + s * r, c, 0, s, 0, 0)
  }
  for (let i = 0; i < seg; i++) {
    const a = base + i * 2
    b.face(a, a + 1, a + 3)
    b.face(a, a + 3, a + 2)
  }
}

/** A low-poly sphere, for globes and lamp bulbs. */
function sphere (b: MeshBuilder, x: number, y: number, z: number, r: number, seg = 8): void {
  const base = b.vertexCount
  const rows = seg,
    cols     = seg * 2
  for (let j = 0; j <= rows; j++) {
    const v = j / rows * Math.PI
    for (let i = 0; i <= cols; i++) {
      const u  = i / cols * Math.PI * 2
      const nx = Math.sin(v) * Math.cos(u),
        ny     = Math.cos(v),
        nz     = Math.sin(v) * Math.sin(u)
      b.vertex(x + nx * r, y + ny * r, z + nz * r, nx, ny, nz, 0, 0)
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = base + j * (cols + 1) + i
      const c = a + cols + 1
      b.face(a, a + 1, c + 1)
      b.face(a, c + 1, c)
    }
}

/** A ring around the local z axis (a tunnel rib), as a swept box section. */
function ribRing (b: MeshBuilder, cu: number, r: number, depth: number, width: number, seg: number, a0: number, a1: number): void {
  const pts: [ number, number ][] = [[ r - depth, -width ], [ r, -width ], [ r, width ], [ r - depth, width ]]
  for (let k = 0; k < 4; k++) {
    const [ ra, za ] = pts[k]
    const [ rb, zb ] = pts[(k + 1) % 4]
    const base       = b.vertexCount
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (a1 - a0) * (i / seg)
      const c = Math.cos(a),
        s     = Math.sin(a)
      // Face normal of this side of the section, rotated with the ring.
      const nr = zb - za,
        nz     = -(rb - ra)
      const l  = Math.hypot(nr, nz) || 1
      b.vertex(c * ra, cu + s * ra, za, c * nr / l, s * nr / l, nz / l, 0, 0)
      b.vertex(c * rb, cu + s * rb, zb, c * nr / l, s * nr / l, nz / l, 0, 0)
    }
    for (let i = 0; i < seg; i++) {
      const p = base + i * 2
      b.face(p, p + 2, p + 3)
      b.face(p, p + 3, p + 1)
    }
  }
}

/**
 * An elliptical rib round the local z axis, centred at (cx, cy), its back on
 * the ellipse (rx, ry) and `depth` deep toward the centre, from angle 0 to pi:
 * the underside and both faces, the back being buried in the vault.
 */
function ellipseRib (b: MeshBuilder, cx: number, cy: number, rx: number, ry: number,
  depth: number, width: number, seg: number): void {
  const at = (a: number, d: number): [ number, number, number, number ] => {
    const c = Math.cos(a),
      s     = Math.sin(a)
    // The ellipse's inward normal, and the point `d` in along it.
    const nx = -c * ry,
      ny     = -s * rx
    const l  = Math.hypot(nx, ny)
    return [ cx + c * rx + nx / l * d, cy + s * ry + ny / l * d, nx / l, ny / l ]
  }
  const base = b.vertexCount
  for (let i = 0; i <= seg; i++) {
    const [ x, y, nx, ny ] = at(Math.PI * i / seg, depth)
    b.vertex(x, y, -width, nx, ny, 0, 0, 0)
    b.vertex(x, y, width, nx, ny, 0, 0, 0)
  }
  for (let i = 0; i < seg; i++) {
    const p = base + i * 2
    b.face(p, p + 3, p + 2)
    b.face(p, p + 1, p + 3)
  }
  for (const side of [ -1, 1 ]) {
    const start = b.vertexCount
    for (let i = 0; i <= seg; i++) {
      const a          = Math.PI * i / seg
      const [ ix, iy ] = at(a, depth)
      const [ ox, oy ] = at(a, 0)
      b.vertex(ix, iy, side * width, 0, 0, side, 0, 0)
      b.vertex(ox, oy, side * width, 0, 0, side, 0, 0)
    }
    for (let i = 0; i < seg; i++) {
      const p = start + i * 2
      if (side > 0) {
        b.face(p, p + 2, p + 3)
        b.face(p, p + 3, p + 1)
      }
      else {
        b.face(p, p + 3, p + 2)
        b.face(p, p + 1, p + 3)
      }
    }
  }
}

/** Build one unit, fractured if its spec asks. */
export function buildUnit (spec: UnitSpec, seed: number): MeshBuilder {
  const b = createMeshBuilder()
  spec.build(b)
  if (spec.cell > 0)
    fracture(b, spec.cell, mulberry32(seed))
  return b
}
