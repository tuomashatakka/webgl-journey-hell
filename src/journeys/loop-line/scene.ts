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
// While THE ANNEX is in reach, a reflection pass goes first: the annex, its
// headwalls and the sky drawn at half size from the camera mirrored through
// the water (`aimMirrorCamera`, its near plane the water itself), which the
// flood then looks up by projecting its own fragments.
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

import type { SceneRenderer, SceneTarget } from '𐕣/gl/scene'
import { createFullscreenQuad } from '𐕣/gl/quad'
import { createProgramSet } from '𐕣/gl/program'
import type { GlProgram } from '𐕣/gl/program'
import { aimCamera, aimMirrorCamera, createCamera } from '𐕣/math/camera'
import { createRenderTarget, sceneFormat } from '𐕣/gl/targets'
import type { RenderTarget } from '𐕣/gl/targets'
import { norm3 } from '𐕣/math/vec3'
import { sphereVisible } from '𐕣/geometry/cull'
import type { FrameIn } from '𐕣/gl/uniforms'
import { createMaterialArrays, createSkyTexture } from '𐕣/delta/gl'
import type { SkyTexture } from '𐕣/delta/gl'
import type { DebugParams } from '𐕣/web/debugParams'
import { skyAsset, sunDirection } from '𐕣/delta/manifest'
import { BAYS, CHORD_BAY, Theme, getCircuits, spanIndexAt } from './stations'
import type { Circuits } from './stations'
import type { LoopLineView } from './kinematics'
import { SURF } from './geometry/surfaces'
import { MAX_SCATTER } from './shader/header'
import { loopLineFrag, loopLineVert, skyFrag, skyVert } from './shader/world'

import { createAttendant } from '𐕣/gl/attendant'
import { standingAt } from './attendant'
import { mediumAt, buildBays } from './scene/bays'
import type { BayRender } from './scene/bays'
import { buildCab, buildFlood, buildWalls } from './scene/fixtures'
import { gatherScatter, skyCrossfade } from './scene/lighting'
import { sightLines } from './scene/visible'
import { SKY_YAW, createBayUniforms, setFrame } from './scene/uniforms'
import type { FrameType } from './scene/uniforms'

/** A bay is skipped once its bounding sphere is this far into the fog. */
const CULL_DIST = 420

const FOV = 70 * Math.PI / 180

/** The reflection is drawn at this fraction of the picture's size: the ripples blur it anyway. */
const REFL_SCALE = 0.5

/** How far a ripple displaces the reflection, in uv at the camera (it falls off with distance). */
const REFL_RIPPLE = 0.45

// The fallbacks the frame reads when the simulation sends nothing: shared, never
// written, so a frame without a simulation allocates nothing either.
const NO_POS: number[]  = [ 0, 2, 0 ]
const NO_FWD: number[]  = [ 0, 0, 1 ]
const NO_UP: number[]   = [ 0, 1, 0 ]
const NO_VEC4: number[] = [ 0, 0, 0, 0 ]

/** The colours of THE CUT's sun and of THE TURNBACK's moon. */
const SUNLIGHT  = [ 1, 0.95, 0.86 ]
const MOONLIGHT = [ 0.62, 0.74, 1 ]

/** Where that moon is: high on the left of the cliff and a little before it, so the light rakes the rock. */
const MOON       = norm3([ 0.72, 0.5, -0.48 ])
const MOON_POWER = 0.85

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

export function createLoopLineScene (gl: WebGL2RenderingContext, debug: DebugParams): SceneRenderer<LoopLineView> | null {
  const programs = createPrograms(gl)
  if (!programs)
    return null

  const { surfProg, wallProg, waterProg, skyProg } = programs
  const attendant                                  = createAttendant(gl)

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
  const camera  = createCamera()
  const mirror  = createCamera()
  const reflFmt = sceneFormat(gl)
  const meye    = [ 0, 0, 0 ]
  let refl: RenderTarget | null = null
  let reflW                     = 1
  let reflH                     = 1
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
  const sight     = sightLines(BAYS)
  const wallSlot  = walls.map(w => bays.indexOf(w.bay))
  const annexSlot = bays.indexOf(annex)

  // What the flood can reflect: the annex and the bays seen through its two
  // mouths, the cut behind and the viaduct ahead.
  const reflSlots = bays.flatMap((br, i) => {
    const n = annex.spans.length
    const k = (br.index - annex.index + n) % n
    return br.spans === annex.spans && (k === 0 || k === 1 || k === n - 1) ? [ i ] : []
  })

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
    sunTint:   SUNLIGHT,
    scatCount: 0,
    scatter:   0,
    flood:     0,
  }

  const { setBay, setSurface } = createBayUniforms()
  const shared                 = { viewProj: camera.viewProj, camMed, scatPos, scatCol, encode: 0 }
  const bind                   = (prog: GlProgram, frame: FrameType) => {
    setFrame(prog, frame, shared)
  }

  /**
   * THE ANNEX as its water shows it: the bay and its neighbours in reach, their headwalls and the sky drawn
   * from the camera mirrored through the water, at REFL_SCALE of the picture,
   * into the corner of `refl`. The lamps, the medium and the headlight are the
   * real ones; only the eye moves, so the air is the reflected ray's.
   */
  const reflect = (out: SceneTarget, waterY: number, skyA: SkyTexture, skyB: SkyTexture, aspect: number) => {
    const aw = Math.max(1, Math.ceil(out.allocWidth * REFL_SCALE))
    const ah = Math.max(1, Math.ceil(out.allocHeight * REFL_SCALE))
    if (!refl || refl.width !== aw || refl.height !== ah) {
      refl?.dispose()
      refl = createRenderTarget(gl, aw, ah, reflFmt, { depth: true })
    }
    reflW = Math.min(aw, Math.max(1, Math.round(out.width * REFL_SCALE)))
    reflH = Math.min(ah, Math.max(1, Math.round(out.height * REFL_SCALE)))

    aimMirrorCamera(mirror, eye, target, upv, waterY, FOV, aspect, 0.1, 900)
    meye[0] = eye[0]
    meye[1] = 2 * waterY - eye[1]
    meye[2] = eye[2]

    refl.bind(reflW, reflH)
    gl.clearColor(camMed[0], camMed[1], camMed[2], 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    materials.bindSamplers(gl, 0)
    skyA.bind(gl, 3)
    skyB.bind(gl, 4)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.BACK)

    const realPos   = frame.camPos
    shared.viewProj = mirror.viewProj
    shared.encode   = reflFmt.hdr ? 0 : 1
    frame.camPos    = meye

    bind(surfProg!, frame)
    for (const i of reflSlots) {
      if (!seen[i])
        continue

      const br = bays[i]
      for (const d of br.draws) {
        if (d.fine)
          continue
        setBay(surfProg!, br, realPos, look, frame.decay, frame.time, d.shell, d.lampMask ?? null)
        setSurface(surfProg!, d, false)
        d.mesh.drawInstanced(gl, d.count)
      }
    }

    bind(wallProg!, frame)
    for (let i = 0; i < walls.length; i++) {
      const wr = walls[i]
      if (!seen[wallSlot[i]] || !reflSlots.includes(wallSlot[i]))
        continue
      setBay(wallProg!, wr.bay, realPos, look, frame.decay, frame.time, false, null)
      setSurface(wallProg!, { mesh: wr.mesh, surface: SURF[wr.wall.surface], count: 1, mapping: 0, shell: false }, false)
      gl.uniform2fv(wallProg!.loc('uHoleA'), wr.holeA)
      gl.uniform2fv(wallProg!.loc('uHoleB'), wr.holeB)
      gl.uniform2i(wallProg!.loc('uHoleN'), wr.nA, wr.nB)
      wr.mesh.drawInstanced(gl, 1)
    }

    gl.depthMask(false)
    gl.disable(gl.CULL_FACE)
    bind(skyProg!, frame)
    skyProg!.uniformMatrix4fv('uInvViewProj', mirror.invViewProj)
    skyProg!.uniform1f('uSkyFog', 140)
    drawQuad()
    gl.depthMask(true)

    shared.viewProj = camera.viewProj
    frame.camPos    = realPos
  }

  return {
    ready () {
      return materials.ready && [ ...skies.values() ].every(s => s.ready)
    },

    progress () {
      const done = [ ...skies.values() ].filter(s => s.ready).length + (materials.ready ? 1 : 0)
      return done / (skies.size + 1)
    },

    draw ({ time, pointer, state, heavy, quality }: FrameIn<LoopLineView>, out: SceneTarget) {
      const w = out.width
      const h = out.height

      const { camPos, camFwd, camUp, trainFwd, trainUp, ride, decay, onAlt, s } = state
      const hv                                                                  = heavy

      const curve = onAlt ? circuits.alt : circuits.main
      const spans = onAlt ? circuits.altBays : circuits.mainBays
      const L     = curve.length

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
      aimCamera(camera, eye, target, upv, FOV, w / Math.max(1, h), 0.1, 900)

      // --- the camera's medium, its sky, its exposure ---
      mediumAt(spans, s, L, decay, camMed)

      const flood = waterBase + 0.25 + state.lapF * 0.45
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
        const dir     = sunDirection(assetA, SKY_YAW)
        sun[0]        = dir[0]
        sun[1]        = dir[1]
        sun[2]        = dir[2]
        sun[3]        = 2.6 * (1 - state.rot * 0.5)
        frame.sunTint = SUNLIGHT
      }
      else if (skyB === 'DEEP') {
        // The turnback's moon comes up with its sky, across the crossfade.
        sun[0]        = MOON[0]
        sun[1]        = MOON[1]
        sun[2]        = MOON[2]
        sun[3]        = MOON_POWER * (skyHere === skyB ? 1 : skyMix) * (1 - state.rot * 0.5)
        frame.sunTint = MOONLIGHT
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
      frame.flood     = flood

      // Which bays can be seen from this one and are in reach, nearest first.
      const insight = sight[spans[spanIndexAt(spans, s, L)].bay.id]
      for (let i = 0; i < bays.length; i++) {
        const br      = bays[i]
        const inReach = insight.has(br.bay.id) && sphereVisible(br, eye, look, CULL_DIST, -0.5)
        seen[i]       = inReach ? 1 : 0
        order[i]      = i
        keyDist[i]    = inReach ? Math.hypot(br.cx - eye[0], br.cy - eye[1], br.cz - eye[2]) : Infinity
      }
      order.sort((a, b) => keyDist[a] < keyDist[b] ? -1 : keyDist[a] > keyDist[b] ? 1 : 0)

      // --- the reflection ---
      const mirrored = seen[annexSlot] === 1 && !under
      if (mirrored)
        reflect(out, flood, skyA, skyTexB, w / Math.max(1, h))

      // --- geometry ---
      out.bind()
      shared.encode = out.encoded ? 1 : 0
      gl.clearColor(camMed[0], camMed[1], camMed[2], 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

      materials.bindSamplers(gl, 0)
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
      skyProg!.uniformMatrix4fv('uInvViewProj', camera.invViewProj)
      skyProg!.uniform1f('uSkyFog', 140)
      drawQuad()
      gl.depthMask(true)

      const who = standingAt(curve, spans, s, camMed)
      if (who)
        attendant?.draw({ viewProj: camera.viewProj, eye, time, encoded: out.encoded }, who)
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
        waterProg!.uniform4f('uRefl', mirrored ? reflFmt.hdr ? 1 : 2 : 0, reflW / (refl?.width ?? 1), reflH / (refl?.height ?? 1), REFL_RIPPLE * 0.05)
        waterProg!.uniformMatrix4fv('uReflViewProj', mirror.viewProj)
        waterProg!.uniform1i('uReflTex', 5)
        gl.activeTexture(gl.TEXTURE5)
        gl.bindTexture(gl.TEXTURE_2D, mirrored ? refl!.tex : null)
        gl.activeTexture(gl.TEXTURE0)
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
      attendant?.dispose()
      for (const br of bays)
        for (const d of br.draws)
          d.mesh.dispose(gl)
      for (const wr of walls)
        wr.mesh.dispose(gl)
      waterMesh.dispose(gl)
      refl?.dispose()
      cabDraws.forEach(d => d.mesh.dispose(gl))
      materials.dispose(gl)
      skies.forEach(sky => sky.dispose(gl))
      Object.values(programs).forEach(p => p.dispose())
    },
  }
}
