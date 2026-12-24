// THE SWITCHBACK — six rooms seen from a mine cart that never stops.
//
// Single pass via 𐕣/gl/shaderQuad, driven by createSwitchbackSimulation in
// kinematics.ts. WebGL 1.0 / GLSL ES 1.00: constant loop bounds only, no switch,
// no `tanh` (that is ES 3.00 — there is a two-line one below), and uniform arrays
// may only be indexed by a *constant-index-expression*. That last one is why no
// function here takes a slot index: they take the three vec4s, and the indexing
// happens at the call site under the loop counter. A function parameter is not a
// constant-index-expression, however reliably the compiler inlines it.
//
// ---------------------------------------------------------------------------
// Everything here is straight
// ---------------------------------------------------------------------------
//
// The camera sits at the origin looking down +Z and never moves. The track is
// the +Z axis. The real railway's curve arrives as four floats — see the long
// note at the top of kinematics.ts — and a point is looked up at
// `p.xy - bend(p.z)`. So rails, sleepers, trestle bents and lamps are lattices
// along a straight axis, which is the cheapest geometry there is, and the
// hardest question the other journeys in this repo had to answer (how does a
// point in one room get expressed in another's frame?) does not exist: there is
// one frame and every room is a range of z in it.
//
// Two consequences worth stating, because both were bugs elsewhere:
//
//   * natatorium's `resolveSlot` rule — shading must work out *whose* room it
//     hit, not assume the camera's — still holds, and every lighting term below
//     resolves the room from the point's own depth. But the frame-rotation half
//     of that bug is structurally impossible here, since a point's coordinates
//     never depend on which room owns it.
//   * "nothing added to the SDF may enter the walked tube" is trivial when the
//     walked tube is the +Z axis. CLEAR_* below is a cross-section, subtracted
//     from every prop, and it cannot fail to clear the cart.
//
// SDF discipline is natatorium's, unchanged: rooms are carved by unioning air
// volumes and negating, with `min` and `max` only. `smin` returns up to k/4
// *below* its inputs, so negating a smoothed union over-estimates and a grazing
// ray at a portal punches through the rock.
//
// ---------------------------------------------------------------------------
// Two spaces, and which one everything lives in
// ---------------------------------------------------------------------------
//
// *Track space* is where the world is: rail head at y = 0, track along +Z, the
// cart's eye at (0, eye, 0). `mapTrack` is the scene, it is built from exact
// primitives, and it is genuinely 1-Lipschitz. Shadows, occlusion, normals and
// every lighting term run here, natively, with no correction of any kind.
//
// *Camera space* exists only for the primary march, because that is the one
// place a ray has to be straight. `mapScene(p) = mapTrack(toTrack(p)) / k(z)`,
// where the divisor is the shear's Lipschitz bound: for T(p) = (p.xy - bend(z), z)
// the Jacobian is the identity plus bend'(z) in one column, so |grad(f o T)| is
// at most 1 + |bend'(z)| and dividing by that is provably conservative. It is a
// function of z, so near geometry marches at full speed and only the far end of
// a hard turn pays.
//
// The hit point crosses over once, exactly, via toTrack — which is exact, not an
// approximation — and after that nothing downstream knows the bend exists. Doing
// it the other way round (shading in camera space) means every normal is the
// gradient of the *sheared* field and every light direction is wrong by an angle
// that grows down the hall.
//
// Uniforms (see kinematics.ts `uniforms()`), three slots each:
//   uSecA[i] (z0, z1, type, bore)      section bounds as depth ahead of the cart
//   uSecB[i] (ceilH, floorD, lampPitch, grime)
//   uSecC[i] (sky, id, lit, -)
//   uBend    (ax, bx, ay, by)          bend(z) = (ax*z+bx*z*z, ay*z+by*z*z)
//   uCart    (phase, speed, lapF, eye)
//   uRide    (lookYaw, lookPitch, headRoll, sky)
//   uAtm     (lightFail, decay, grade, bank)
//   uSun     (sun direction in the track's frame, intensity)
//   uUp      (world up in the track's frame, sky of the current room)

import { HASH21 } from '𐕣/glsl/hash'
import { chunk } from '𐕣/glsl/chunk'
import { builds } from '𐕣/glsl/program'
import { foundationGlsl } from './glsl/foundation'
import { roomsGlsl } from './glsl/rooms'
import { sceneGlsl } from './glsl/scene'
import { skyAndRoomsGlsl } from './glsl/skyAndRooms'
import { concourseGlsl } from './glsl/concourse'
import { stationGlsl } from './glsl/station'
import { driftGlsl } from './glsl/drift'
import { voidFrameGlsl, voidGlsl } from './glsl/void'
import { fallFrameGlsl, fallGlsl } from './glsl/fall'
import { surfacesGlsl } from './glsl/surfaces'
import { lightingGlsl } from './glsl/lighting'
import { ATTENDANT_TORN } from '𐕣/glsl/attendant'
import { mainGlsl } from './glsl/main'
import { WJH_EVALS } from '𐕣/glsl/evals'
import { PREMARCH } from '𐕣/glsl/premarch'


/**
 * The builds, heaviest first: the full one, then the light one, which a phone or
 * a GPU fit only for tier 0 starts at and anything that will not link the full
 * one falls to (`LITE`, foundation.ts: 72 march steps, three occlusion taps, no
 * sun shadows, the battens' in six steps, half the volumetric samples, and one
 * copy of the map for the normal).
 */
export const SWITCHBACK_BUILDS = builds({
  dialect: '300',
  stage:   'fragment',
  chunks:  [
    WJH_EVALS,
    PREMARCH,
    chunk('switchback/foundation', foundationGlsl),
    chunk('switchback/voidFrame', voidFrameGlsl),
    chunk('switchback/fallFrame', fallFrameGlsl),
    chunk('switchback/rooms', roomsGlsl),
    chunk('switchback/scene', sceneGlsl),
    chunk('switchback/fall', fallGlsl),
    chunk('switchback/skyAndRooms', skyAndRoomsGlsl),
    chunk('switchback/concourse', concourseGlsl),
    chunk('switchback/station', stationGlsl),
    chunk('switchback/drift', driftGlsl),
    chunk('switchback/void', voidGlsl),
    chunk('switchback/surfaces', surfacesGlsl),
    chunk('switchback/lighting', lightingGlsl),
    ATTENDANT_TORN,
    chunk('switchback/main', mainGlsl),
  ],
}, [[], [[ 'LITE' ]]])
