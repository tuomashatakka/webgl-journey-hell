import type { Route } from '../course'
import { createMesh, createMeshFromArrays, createSweepMesh } from '𐕣/gl/mesh'
import type { Mesh } from '𐕣/gl/mesh'
import { finishSweep, levelFrame, sweepProfile } from '𐕣/geometry/sweep'
import { newFrame } from '𐕣/geometry/curve'
import type { ProfilePoint } from '𐕣/geometry/sweep'
import { SECTION_COUNT, lookAt as lookParamsAt, sectionWeights } from '../course'
import type { LookParams } from '../course'
import { SEA_PATCH, buildFarMesh, buildNearChunks, buildSeaPatch, buildSeaQuad, buildSpineIndex } from '../geometry'
import { buildFalls, buildMaw, buildTube } from '../maw'
import type { Hinged, Jaw } from '../maw'
import { buildProps } from '../props'
import type { PropSet } from '../props'
import { buildCity } from '../city'
import { buildCutting, cutAt } from '../cutting'
import { buildRail } from '../rail'
import { buildViaduct, deckSpan, deckWeight } from '../viaduct'
import { STANDARD_LAYOUT, VERTEX_FLOATS } from '𐕣/geometry/meshBuilder'

import { createTrees } from './trees'
import { PORTAL_LIFT } from './shared'
import type { Drawable } from './shared'

/** Everything the world is made of, built once: road, land, sea, maw, tube, props, city, rail, viaduct. */
export function buildWorld (gl: WebGL2RenderingContext, route: Route) {
  // --- the road --------------------------------------------------------------
  // Swept once over the four road sections with the *level* frame; the vertex
  // shader rolls it. Seven points: verge, shoulder, edge, crown, edge, shoulder,
  // verge — walked left to right so the surface faces up.
  const w                = new Float32Array(SECTION_COUNT)
  const look: LookParams = { exposure: 0, sky: 1, fog: [ 0, 0, 0 ], fogDensity: 0, roadHalf: 3, surface: 0 }
  const deck             = deckSpan(route)
  const profile          = (s: number): ProfilePoint[] => {
    lookParamsAt(route, s, w, look)

    const hw    = look.roadHalf
    // On the viaduct the verge is a hard strip that ends under the parapet.
    const verge = 2.2 - 1.4 * deckWeight(deck, s)
    const strip = Math.min(0.6, verge - 0.4)
    return [
      [ -hw - verge, -verge / 10 ], [ -hw - strip, -0.07 ], [ -hw, 0 ], [ 0, 0.05 ],
      [ hw, 0 ], [ hw + strip, -0.07 ], [ hw + verge, -verge / 10 ],
    ]
  }
  const roadArrays = finishSweep(sweepProfile(route.curve, {
    s0:        route.spans[0].s0,
    s1:        route.spans[3].s1,
    step:      2,
    profile,
    sectionAt: s => {
      sectionWeights(route, s, w)

      let best = 0
      for (let i = 1; i < SECTION_COUNT; i++)
        if (w[i] > w[best])
          best = i
      return best
    },
  }))
  const roadMesh: Mesh = createSweepMesh(gl, roadArrays)

  // --- the land ----------------------------------------------------------------
  // The land follows the road sections, and rises over the cave so the tunnel
  // is under a hill; the hill falls back to road level at the seam, where the
  // tube comes out of the ground as a portal.
  const seam  = route.spans[6].s1
  const spine = buildSpineIndex(route, [ 0, 1, 3, 6 ], 32, (section, s) => {
    if (section !== 6)
      return 0

    const f = Math.min(1, Math.max(0, (s - (seam - 50)) / 44))
    return PORTAL_LIFT * (1 - f * f * (3 - 2 * f))
  }, deck)
  // The land is carved away wherever it would pass through the throat or the
  // cave: the tube's spine lets every terrain vertex know how far inside it is.
  spine.tube = { idx: buildSpineIndex(route, [ 5, 6 ], 32), s0: route.spans[5].s0 }
  // And it rises beside the incline to the top of the cutting and the walls.
  spine.cut = s => cutAt(route, s)

  const chunks: Drawable[] = buildNearChunks(spine).map(c => ({
    mesh: createMesh(gl, c.builder), cx: c.cx, cy: c.cy, cz: c.cz, radius: c.radius,
  }))
  const far     = buildFarMesh(spine)
  const farMesh = createMesh(gl, far.builder)
  // The sea is whole: where the fish surfaces, seaVert drops the surface
  // inside the mouth's footprint and heaps a bow wave around it.
  const seaMesh   = createMesh(gl, buildSeaQuad())
  const patchMesh = createMesh(gl, buildSeaPatch(SEA_PATCH.x, SEA_PATCH.z, SEA_PATCH.halfX, SEA_PATCH.halfZ, SEA_PATCH.cells))

  // --- the maw -------------------------------------------------------------------
  const maw                              = buildMaw(route)
  const mouthF                           = levelFrame(route.curve, maw.s0, newFrame())
  const mouthLen                         = Math.hypot(mouthF.forward.x, mouthF.forward.z) || 1
  const mouthDir                         = [ mouthF.forward.x / mouthLen, mouthF.forward.z / mouthLen ]
  const headMesh                         = createSweepMesh(gl, maw.head)
  const jaws: { jaw: Jaw; mesh: Mesh }[] = [ maw.upper, maw.lower ].map(jaw => ({
    jaw, mesh: createMesh(gl, jaw.builder),
  }))
  const rings: { ring: Hinged; mesh: Mesh }[] = maw.rings.map(ring => ({ ring, mesh: createMesh(gl, ring.builder) }))
  const lureMesh                              = createMesh(gl, maw.lure.builder)
  const strandMesh                            = createMesh(gl, maw.strands)
  const falls                                 = buildFalls(route)
  const fallsMesh                             = createMesh(gl, falls.builder)
  const tube                                  = buildTube(route)
  const tubeFront                             = createSweepMesh(gl, tube.front)
  const tubeBack                              = createSweepMesh(gl, tube.back)
  const waterMesh                             = createSweepMesh(gl, tube.water)

  // --- the props ---------------------------------------------------------------
  const placed                                = buildProps(route, spine)
  const trees                                 = createTrees(gl, placed.trees)
  const props: { set: PropSet; mesh: Mesh }[] = placed.sets.map(set => {
    const mesh = createMesh(gl, set.builder, 2)
    mesh.setInstances(gl, set.instances)
    return { set, mesh }
  })

  // --- downtown ------------------------------------------------------------------
  const city      = buildCity(route, spine)
  const towerMesh = createMeshFromArrays(gl, city.vertices, city.indices, STANDARD_LAYOUT, VERTEX_FLOATS, 4)
  towerMesh.setInstances(gl, city.instances)

  // --- the coast guardrail -----------------------------------------------------
  // A W-beam on posts on the sea side of section IV, swept like the road so
  // the bank LUT rolls it with the surface it guards (rail.ts).
  const railArrays     = buildRail(route)
  const railMesh: Mesh = createSweepMesh(gl, railArrays)

  // --- downtown's viaduct ------------------------------------------------------
  const deckMesh = createSweepMesh(gl, buildViaduct(route, s => {
    lookParamsAt(route, s, w, look)
    return look.roadHalf
  }))

  // --- the incline's cutting and walls ----------------------------------------
  const cutArrays     = buildCutting(route)
  const cutMesh: Mesh = createSweepMesh(gl, cutArrays)

  return { profile, roadMesh, cutMesh, chunks, far, farMesh, seaMesh, patchMesh, maw, mouthDir, headMesh, jaws, rings, lureMesh, strandMesh, falls, fallsMesh, tube, tubeFront, tubeBack, waterMesh, props, trees, city, towerMesh, railMesh, deck, deckMesh }
}
