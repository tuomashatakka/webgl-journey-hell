// THE LOOP LINE — the renderer.
//
// The whole circuit is built at construction — two kilometres of station,
// tube, hall, cutting, flood, viaduct and city, machine hall, yard and trestle,
// every sleeper and window and server — and never rebuilt. A frame is a
// handful of uniforms and the draws for whatever is within the fog:
//
//   the bays in reach, nearest first, one draw per material and per prop
//   family → the headwalls, their portals cut per pixel → the sky (one quad at
//   the far plane, behind the depth test) → the flood → the cab → MSAA resolve
//   → five-level bloom → composite into the pipeline's scene target.
//
// ---------------------------------------------------------------------------
// Resolving the owning bay — the repo's most repeated bug
// ---------------------------------------------------------------------------
//
// natatorium's `resolveSlot` and switchback's `roomAt` exist because surfaces
// were shaded with the *camera's* section instead of their own. A rasterizer
// makes the right answer natural: bay parameters are per-draw uniforms, and a
// bay's geometry is only submitted with its own. What changed in this version
// is that "its own" is no longer a constant across the bay: the medium is
// blended by arc length per vertex (see shader.ts), with each draw supplying
// its neighbours, so that a doorway between two rooms is a gradient and never
// a seam. The camera's medium is computed here by the same function.
//
// ---------------------------------------------------------------------------
// Which sky
// ---------------------------------------------------------------------------
//
// Open bays have skies and the skies disagree (noon, dusk, night, the void),
// so the sky is only ever changed where it cannot be seen: an enclosed bay
// shows the sky of the next open bay ahead — through its far portal — except
// for its first twenty-five metres, where the portal you came in by is still
// behind your shoulder. The one open-to-open boundary, depot to trestle,
// crossfades two night skies across sixty metres.

import type { SceneRenderer, SceneTarget } from '𑁦/gl/scene'
import { createFullscreenQuad } from '𑁦/gl/quad'
import { createProgramSet } from '𑁦/gl/program'
import type { GlProgram } from '𑁦/gl/program'
import { invert, lookAt, multiply, perspective } from '𑁦/math/mat4'
import type { Mat4 } from '𑁦/math/mat4'
import type { FrameUniforms } from '𑁦/gl/uniforms'
import { createMaterialArrays, createSkyTexture } from '𑁦/delta/gl'
import type { SkyTexture } from '𑁦/delta/gl'
import type { DebugParams } from '𑁦/web/debugParams'
import { skyAsset, sunDirection } from '𑁦/delta/manifest'
import { BAYS, CHORD_BAY, Theme, getCircuits, spanIndexAt } from './stations'
import type { Circuits } from './stations'
import { SURF } from './geometry/surfaces'
import { MAX_SCATTER } from './shader/header'
import { loopLineFrag, loopLineVert, skyFrag, skyVert } from './shader/world'

import { mediumAt, buildBays } from './scene/bays'
import type { BayRender } from './scene/bays'
import { buildCab, buildFlood, buildWalls } from './scene/fixtures'
import { gatherScatter, skyCrossfade } from './scene/lighting'
import { SKY_YAW, createBayUniforms, setFrame } from './scene/uniforms'
import type { FrameType } from './scene/uniforms'

/** A bay is skipped once its bounding sphere is this far into the fog. */
const CULL_DIST = 420

const FOV = 70 * Math.PI / 180

// The fallbacks the frame reads when the simulation sends nothing: shared, never
// written, so a frame without a simulation allocates nothing either.
const NO_POS: number[]  = [ 0, 2, 0 ]
const NO_FWD: number[]  = [ 0, 0, 1 ]
const NO_UP: number[]   = [ 0, 1, 0 ]
const NO_VEC4: number[] = [ 0, 0, 0, 0 ]

interface Programs {
  surfProg:  GlProgram;
  wallProg:  GlProgram;
  waterProg: GlProgram;
  skyProg:   GlProgram;
}

/**
 * Every program the scene draws with, or null (all disposed) if any failed to
 * compile. All go to the driver before any is waited on.
 */
function createPrograms (gl: WebGL2RenderingContext): Programs | null {
  return createProgramSet(gl, {
    surfProg:  [ loopLineVert, loopLineFrag('surface') ],
    wallProg:  [ loopLineVert, loopLineFrag('headwall') ],
    waterProg: [ loopLineVert, loopLineFrag('water') ],
    skyProg:   [ skyVert, skyFrag ],
  })
}

export function createLoopLineScene (gl: WebGL2RenderingContext, debug: DebugParams): SceneRenderer | null {
  const programs = createPrograms(gl)
  if (!programs)
    return null

  const { surfProg, wallProg, waterProg, skyProg } = programs

  const materials = createMaterialArrays(gl, debug)
  const skyIds    = [ ...new Set([ ...BAYS, CHORD_BAY ].map(b => b.sky).filter(Boolean) as string[]) ]
  const skies     = new Map<string, SkyTexture>(skyIds.map(id => [ id, createSkyTexture(gl, id) ]))

  const circuits: Circuits = getCircuits()

  const bays        = buildBays(gl, circuits)
  const walls       = buildWalls(gl, circuits, bays)
  const flood       = buildFlood(gl, circuits, bays)
  const annex       = flood.annex
  const waterMesh   = flood.mesh
  const waterBase   = flood.base
  const cab         = buildCab(gl)
  const cabInstance = cab.instance
  const cabDraws    = cab.draws

  // The scene target is the pipeline's: multisampled at the quality tier's
  // samples (geometry edges are the only aliased thing in the frame), half-float,
  // resolved before the effect and the film (look.ts) take it from there.
  const quad     = createFullscreenQuad(gl)
  const drawQuad = () => quad.draw()

  // --- per-frame scratch -----------------------------------------------------------
  const proj: Mat4                         = new Float32Array(16)
  const view: Mat4                         = new Float32Array(16)
  const viewProj: Mat4                     = new Float32Array(16)
  const invVP: Mat4                        = new Float32Array(16)
  const scatPos                            = new Float32Array(MAX_SCATTER * 4)
  const scatCol                            = new Float32Array(MAX_SCATTER * 4)
  const camMed                             = new Float32Array(8)
  const eye: [ number, number, number ]    = [ 0, 0, 0 ]
  const target: [ number, number, number ] = [ 0, 0, 1 ]
  const upv: [ number, number, number ]    = [ 0, 1, 0 ]

  // Which bays are in reach this frame, their order, and their distances: one
  // array each, written every frame, with the walls' and the flood's bays
  // resolved to their slot once.
  const seen      = new Uint8Array(bays.length)
  const order     = new Int32Array(bays.length)
  const keyDist   = new Float64Array(bays.length)
  const wallSlot  = walls.map(w => bays.indexOf(w.bay))
  const annexSlot = bays.indexOf(annex)

  // The frame's own state, written every frame and never reallocated: the
  // sun, the head, the look, the cab's pose and the frame object all live here.
  const look: [ number, number, number ] = [ 0, 0, 0 ]
  const sun                              = [ 0, 0, 0, 0 ]
  const headPos                          = [ 0, 0, 0 ]
  const frame: FrameType                 = {
    camPos:    NO_POS,
    time:      0,
    heavy:     0,
    decay:     NO_VEC4,
    ride:      NO_VEC4,
    headPos,
    headDir:   NO_FWD,
    skyMix:    0,
    expA:      0,
    expB:      0,
    sun,
    scatCount: 0,
    scatter:   0,
  }

  const { setBay, setSurface } = createBayUniforms()
  const shared                 = { viewProj, camMed, scatPos, scatCol, encode: 0 }
  const bind                   = (prog: GlProgram, frame: FrameType) => {
    setFrame(prog, frame, shared)
  }

  return {
    ready () {
      return materials.ready && [ ...skies.values() ].every(s => s.ready)
    },

    progress () {
      const done = [ ...skies.values() ].filter(s => s.ready).length + (materials.ready ? 1 : 0)
      return done / (skies.size + 1)
    },

    draw ({ time, pointer, custom, heavy, quality }: FrameUniforms, out: SceneTarget) {
      const w = out.width
      const h = out.height

      const camPos   = (custom?.uCamPos as number[]) ?? NO_POS
      const camFwd   = (custom?.uCamFwd as number[]) ?? NO_FWD
      const camUp    = (custom?.uCamUp as number[]) ?? NO_UP
      const trainFwd = (custom?.uTrainFwd as number[]) ?? camFwd
      const trainUp  = (custom?.uTrainUp as number[]) ?? camUp
      const ride     = (custom?.uRide as number[]) ?? NO_VEC4
      const decay    = (custom?.uDecay as number[]) ?? NO_VEC4
      const loop     = (custom?.uLoop as number[]) ?? NO_VEC4
      const hv       = heavy

      const onAlt = ride[3] > 0.5
      const curve = onAlt ? circuits.alt : circuits.main
      const spans = onAlt ? circuits.altBays : circuits.mainBays
      const L     = curve.length
      const s     = loop[0]

      // Look: the pointer yaws about world up and pitches about the camera's
      // right, applied here so where the rider looks never moves the train.
      const yaw = -(pointer?.x ?? 0) * 0.6
      const cy  = Math.cos(yaw),
        sy      = Math.sin(yaw)
      let fx = camFwd[0] * cy + camFwd[2] * sy
      let fy = camFwd[1] + (pointer?.y ?? 0) * 0.42
      let fz = -camFwd[0] * sy + camFwd[2] * cy
      const fl = Math.hypot(fx, fy, fz) || 1
      fx /= fl
      fy /= fl
      fz /= fl

      look[0] = fx
      look[1] = fy
      look[2] = fz

      eye[0]    = camPos[0]
      eye[1]    = camPos[1]
      eye[2]    = camPos[2]
      target[0] = camPos[0] + fx
      target[1] = camPos[1] + fy
      target[2] = camPos[2] + fz
      upv[0]    = camUp[0]
      upv[1]    = camUp[1]
      upv[2]    = camUp[2]
      perspective(proj, FOV, w / Math.max(1, h), 0.1, 900)
      lookAt(view, eye, target, upv)
      multiply(viewProj, proj, view)
      invert(invVP, viewProj)

      // --- the camera's medium, its sky, its exposure ---
      mediumAt(spans, s, L, decay, camMed)

      const flood = waterBase + 0.25 + ride[1] * 0.45
      const under = camPos[1] < flood &&
        spans[spanIndexAt(spans, s, L)].bay.theme === Theme.ANNEX
      if (under) {
        camMed[0] = 0.005
        camMed[1] = 0.03
        camMed[2] = 0.026
        camMed[3] = 0.22
      }

      const { skyHere, skyB, skyMix } = skyCrossfade(spans, s, L)

      const skyA    = skies.get(skyHere)!
      const skyTexB = skies.get(skyB)!
      const assetA  = skyAsset(skyHere)
      if (assetA.sun && skyHere === 'DAY') {
        const dir = sunDirection(assetA, SKY_YAW)
        sun[0]    = dir[0]
        sun[1]    = dir[1]
        sun[2]    = dir[2]
        sun[3]    = 2.6 * (1 - decay[2] * 0.5)
      }
      else {
        sun[0] = 0
        sun[1] = 1
        sun[2] = 0
        sun[3] = 0
      }

      const sc = gatherScatter(bays, eye, time, decay, scatPos, scatCol)

      headPos[0]      = eye[0] + trainFwd[0] * 1.4 - trainUp[0] * 1.3
      headPos[1]      = eye[1] + trainFwd[1] * 1.4 - trainUp[1] * 1.3
      headPos[2]      = eye[2] + trainFwd[2] * 1.4 - trainUp[2] * 1.3
      frame.camPos    = camPos
      frame.time      = time
      frame.heavy     = hv
      frame.decay     = decay
      frame.ride      = ride
      frame.headDir   = trainFwd
      frame.skyMix    = skyMix
      frame.expA      = assetA.exposure
      frame.expB      = skyAsset(skyB).exposure
      frame.scatCount = sc
      frame.scatter   = camMed[3] * 0.16

      // --- geometry ---
      out.bind()
      shared.encode = out.encoded ? 1 : 0
      gl.clearColor(camMed[0], camMed[1], camMed[2], 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

      materials.bind(gl, 0)
      skyA.bind(gl, 3)
      skyTexB.bind(gl, 4)

      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LEQUAL)
      gl.enable(gl.CULL_FACE)
      gl.cullFace(gl.BACK)
      bind(surfProg!, frame)

      // The bays in reach, nearest first: the depth test then rejects what lies
      // behind what is already drawn, and the arrays are the scratch the frame
      // reuses (no allocation per frame).
      for (let i = 0; i < bays.length; i++) {
        const br      = bays[i]
        const dx      = br.cx - eye[0],
          dy          = br.cy - eye[1],
          dz          = br.cz - eye[2]
        const dist    = Math.hypot(dx, dy, dz)
        const inReach = !(dist - br.radius > CULL_DIST) &&
          !(dist > br.radius && (dx * fx + dy * fy + dz * fz) / dist < -0.5)
        seen[i]    = inReach ? 1 : 0
        order[i]   = i
        keyDist[i] = inReach ? dist : Infinity
      }
      order.sort((a, b) => keyDist[a] < keyDist[b] ? -1 : keyDist[a] > keyDist[b] ? 1 : 0)
      for (let k = 0; k < bays.length && seen[order[k]]; k++) {
        const br = bays[order[k]]
        for (const d of br.draws) {
          setBay(surfProg!, br, camPos, look, decay, time, d.shell, d.lampMask ?? null)
          setSurface(surfProg!, d, quality.parallax)
          d.mesh.drawInstanced(gl, d.count)
        }
      }

      // Headwalls: one quad each, the portals cut per pixel and antialiased
      // through alpha-to-coverage.
      bind(wallProg!, frame)
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
      for (let w = 0; w < walls.length; w++) {
        const wr = walls[w]
        if (!seen[wallSlot[w]])
          continue
        setBay(wallProg!, wr.bay, camPos, look, decay, time, false, null)
        setSurface(wallProg!, { mesh: wr.mesh, surface: SURF[wr.wall.surface], count: 1, mapping: 0, shell: false }, quality.parallax)
        wallProg!.uniform1f('uPom', 0)
        gl.uniform2fv(wallProg!.loc('uHoleA'), wr.holeA)
        gl.uniform2fv(wallProg!.loc('uHoleB'), wr.holeB)
        gl.uniform2i(wallProg!.loc('uHoleN'), wr.nA, wr.nB)
        wr.mesh.drawInstanced(gl, 1)
      }
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)

      // The sky last, at the far plane: the depth test leaves it only where no
      // opaque geometry was drawn, and it writes no depth of its own.
      gl.depthMask(false)
      gl.disable(gl.CULL_FACE)
      bind(skyProg!, frame)
      skyProg!.uniformMatrix4fv('uInvViewProj', invVP)
      skyProg!.uniform1f('uSkyFog', 140)
      drawQuad()
      gl.depthMask(true)
      gl.enable(gl.CULL_FACE)
      gl.cullFace(gl.BACK)

      // The flood.
      if (seen[annexSlot]) {
        bind(waterProg!, frame)
        // The water's vertices carry their own arc length in uv.x, like a
        // shell's: fogged by where each part of the flood is, not by s = 0.
        setBay(waterProg!, annex, camPos, look, decay, time, true, null)
        setSurface(waterProg!, { mesh: waterMesh, surface: SURF.black, count: 1, mapping: 0, shell: false }, quality.parallax)
        waterProg!.uniform1f('uLift', flood - waterBase)
        waterProg!.uniform4f('uWater', 0.82, 0.6, 0, 0)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        gl.depthMask(false)
        gl.disable(gl.CULL_FACE)
        waterMesh.drawInstanced(gl, 1)
        gl.depthMask(true)
        gl.enable(gl.CULL_FACE)
        gl.disable(gl.BLEND)
      }

      // The cab, last and on top, lit by whatever the car is passing.
      {
        const pose = cabInstance
        pose.set(eye, 0)
        pose[3]  = 1
        pose.set(trainFwd, 4)
        pose[7]  = 1
        pose.set(trainUp, 8)
        pose[11] = 1
        pose[12] = s
        pose[13] = 0
        pose[14] = 0.99
        pose[15] = 0

        const here = bays.find(b => b.spans === spans && b.index === spanIndexAt(spans, s, L)) ??
          bays.find(b => b.bay.id === spans[spanIndexAt(spans, s, L)].bay.id) ?? bays[0]
        gl.clear(gl.DEPTH_BUFFER_BIT)
        surfProg!.use()
        for (const d of cabDraws) {
          d.mesh.setInstances(gl, cabInstance)
          setBay(surfProg!, here, camPos, look, decay, time, false, null)
          surfProg!.uniform4f('uRupture', 0, 0, -1, 0)
          setSurface(surfProg!, d, quality.parallax)
          d.mesh.drawInstanced(gl, 1)
        }
      }
    },

    dispose () {
      quad.dispose()
      for (const br of bays)
        for (const d of br.draws)
          d.mesh.dispose(gl)
      for (const wr of walls)
        wr.mesh.dispose(gl)
      waterMesh.dispose(gl)
      cabDraws.forEach(d => d.mesh.dispose(gl))
      materials.dispose(gl)
      skies.forEach(sky => sky.dispose(gl))
      Object.values(programs).forEach(p => p.dispose())
    },
  }
}
