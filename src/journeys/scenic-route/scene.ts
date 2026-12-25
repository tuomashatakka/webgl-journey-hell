// THE SCENIC ROUTE — the renderer.
//
// A WebGL2 rasterizer behind its scene() renderer (𐕣/journey/render), following
// loop-line's shape: everything built once at construction, a frame that is a
// few dozen draws and a post chain, nothing uploaded per frame but uniforms
// and the list of trees in sight.
//
// ---------------------------------------------------------------------------
// The frame
// ---------------------------------------------------------------------------
//
//   1. sky LUT      — 128×65 lat-long, full single scattering, into a texture.
//   2. shadow       — the sun's depth map, an orthographic box fitted ahead of
//                     the camera; skipped where the section has no sky.
//   3. world        — into a multisampled target: the swept road (rolled live by
//                     the bank LUT), the terrain chunks in range, the far field,
//                     the sea; the city, maw and tube as the phases land.
//   4. sky dome     — a fullscreen triangle at far depth, filling what is left.
//   5. the cockpit, over a fresh depth buffer, into the same target.
//
// The target is the pipeline's: multisampled at the tier's samples, half-float,
// with a depth texture. What happens to it next (the lens, the bloom, exposure,
// ACES, the grade) is look.ts; the renderer never knows.
//
// ---------------------------------------------------------------------------
// Where the camera comes from
// ---------------------------------------------------------------------------
//
// The simulation hands over a pose — position, forward, up — and the car's own
// frame beside it, never a matrix. Three vec3s can be sanity-checked by eye in
// the ?debug=1 panel; sixteen floats cannot. scene/camera.ts turns the pose into
// the view (the projection, the pointer look).

import { createMaterialArrays } from '𐕣/delta/gl'
import type { DebugParams } from '𐕣/web/debugParams'
import type { SceneRenderer, SceneTarget } from '𐕣/gl/scene'
import { createFullscreenQuad } from '𐕣/gl/quad'
import type { GlProgram } from '𐕣/gl/program'
import { lookAt, multiply } from '𐕣/math/mat4'
import { aimCamera, createCamera } from '𐕣/math/camera'
import type { Mat4 } from '𐕣/math/mat4'
import type { FrameIn } from '𐕣/gl/uniforms'
import type { ScenicView } from './kinematics'
import { BANK_STEP, bankGainAt, getRoute } from './course'
import { SEA_PATCH } from './geometry'
import { FLESH_END, ROCK_START, jawAngleAt } from './maw'
import { bendGainAt } from './city'
import { wallStart } from './cutting'
import { DECK_HALF } from './viaduct'


const SHADOW_DEPTH = 900


import { aimView, createView } from './scene/camera'
import { createPrograms } from './scene/programs'
import { createCockpitRig } from './scene/rig'
import { createTargets, sizeShadowMap } from './scene/textures'
import { buildWorld } from './scene/world'
import { sphereVisible } from '𐕣/geometry/cull'
import { createAttendant } from '𐕣/gl/attendant'
import { standingBehind } from './attendant'
import { MIRROR_W, MIRROR_H, SHADOW_HALF, mirrorDue } from './scene/shared'

/** Beyond this the fog has closed and a terrain chunk contributes nothing. */
const CULL_DIST = 1700

/** How far the fish's head and lips sit under the sea before it surfaces. */
const HEAD_DROP = 95

/** Jaw angle (rad, lower jaw's share) that shuts the mouth before the car is off the lip. */
const JAW_SHUT = 1
import { cockpitPass } from './scene/post'

/** The mirror is 96 rows tall: this share of the leaves is all it can show. */
const MIRROR_FOLIAGE = 0.35

/** The sun's texels are a hand wide: a shadow needs fewer, larger leaves than the tree. */
const SHADOW_FOLIAGE = 0.6

/** Which of the frame's tree passes is which, in the order they are picked. */
const TREES = { VIEW: 0, SUN: 1, MIRROR: 2 } as const

/** The [-1,1] -> [0,1] remap the shadow lookup wants, as a matrix. */
const BIAS: Mat4 = new Float32Array([
  0.5, 0, 0, 0,
  0, 0.5, 0, 0,
  0, 0, 0.5, 0,
  0.5, 0.5, 0.5, 1,
])

/** Column-major orthographic projection into [-1,1]^3, right-handed. */
function ortho (out: Mat4, half: number, near: number, far: number): Mat4 {
  out.fill(0)
  out[0]  = 1 / half
  out[5]  = 1 / half
  out[10] = -2 / (far - near)
  out[14] = -(far + near) / (far - near)
  out[15] = 1
  return out
}

export function createScenicRouteScene (gl: WebGL2RenderingContext, debug: DebugParams): SceneRenderer<ScenicView> | null {
  const programs = createPrograms(gl)
  if (!programs)
    return null

  const { skyLutP, skyDomeP, roadP, roadDepthP, terrainP, meshDepthP, seaP, mawP, jawP, jawDepthP, strandP, fallsP, tubeP, waterP, cockpitP, propP, propDepthP, leafP, barkP, leafDepthP, barkDepthP, railP, cutP, cutDepthP, deckP, towerP, towerDepthP } = programs

  const route     = getRoute()
  const materials = createMaterialArrays(gl, debug)
  const attendant = createAttendant(gl)

  const { bankTex, skyTarget, skyTex, shadowTex, shadowFbo } = createTargets(gl, route)

  // Sized by the frame's tier on the first draw, and again if the tier changes.
  let shadowSize = 0

  // Live frames counted for the rear view's cadence (scene/shared mirrorDue).
  let mirrorTick = 0

  const { roadMesh, cutMesh, chunks, farMesh, seaMesh, patchMesh, maw, mouthDir, headMesh, jaws, rings, lureMesh, strandMesh, falls, fallsMesh, tube, tubeFront, tubeBack, waterMesh, props, trees, city, towerMesh, railMesh, deck, deckMesh } = buildWorld(gl, route)

  // Where the incline's rock gives way to its retaining walls.
  const wallFrom = wallStart(route)

  const rig                                                              = createCockpitRig(gl)
  const { cabinMesh, wheelMesh, speedoMesh, tachoMesh, mirror, dialTex } = rig

  const quad = createFullscreenQuad(gl)

  // --- per-frame scratch -----------------------------------------------------
  const rider                             = createView()
  const mirrorCam                         = createCamera()
  const mEye: [number, number, number]    = [ 0, 0, 0 ]
  const mTarget: [number, number, number] = [ 0, 0, 1 ]
  const mUp: [number, number, number]     = [ 0, 1, 0 ]
  const lightProj: Mat4                   = new Float32Array(16)
  const lightView: Mat4                   = new Float32Array(16)
  const lightVP: Mat4                     = new Float32Array(16)
  const shadowMat: Mat4                   = new Float32Array(16)
  const eye: [number, number, number]     = [ 0, 0, 0 ]
  const target: [number, number, number]  = [ 0, 0, 1 ]
  const upv: [number, number, number]     = [ 0, 1, 0 ]

  const drawQuad = () => quad.draw()

  /** The bank LUT on unit 0 for any program that sweeps. */
  const bindBank = (prog: GlProgram, gain: number) => {
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, bankTex)
    prog.uniform1i('uBankLut', 0)
    gl.uniform2i(prog.loc('uBankInfo'), route.bankTable.length, 0)
    prog.uniform1f('uBankStep', BANK_STEP)
    prog.uniform1f('uBankGain', gain)
  }

  /** Everything a lit world program shares: sky, shadow, camera, sun, fog, the car's lamps. */
  let carPos: number[]   = [ 0, 0, 0 ]
  let carFwd: number[]   = [ 0, 0, 1 ]
  let carRight: number[] = [ 1, 0, 0 ]
  let lights             = 0
  let lapF               = 0
  const bindLit = (
    prog: GlProgram, camPos: number[], sun: number[], env: number[], fogCol: number[],
    time: number, shadowOn: number,
  ) => {
    prog.uniform3f('uCarPos', carPos[0], carPos[1], carPos[2])
    prog.uniform3f('uCarFwd', carFwd[0], carFwd[1], carFwd[2])
    prog.uniform3f('uCarRight', carRight[0], carRight[1], carRight[2])
    prog.uniform1f('uLights', lights)
    prog.uniform1f('uLapF', lapF)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, skyTex)
    prog.uniform1i('uSky', 1)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, shadowTex)
    prog.uniform1i('uShadowMap', 2)
    prog.uniformMatrix4fv('uShadowMat', shadowMat)
    prog.uniform1f('uShadowOn', shadowOn)
    prog.uniform2f('uShadowTexel', 1 / shadowSize, 1 / shadowSize)
    prog.uniform3f('uCamPos', camPos[0], camPos[1], camPos[2])
    prog.uniform3f('uSunDir', sun[0], sun[1], sun[2])
    prog.uniform4f('uEnv', env[0], env[1], env[2], env[3])
    prog.uniform3f('uFogCol', fogCol[0], fogCol[1], fogCol[2])
    prog.uniform1f('uTime', time)
    // Δ's scans on units 5–7, for the programs that sample them.
    materials.bindSamplers(gl, 5, prog)
  }

  return {
    ready:    () => materials.ready,
    progress: () => materials.ready ? 1 : 0,

    draw ({ time, pointer, heavy, state, quality, pinned }: FrameIn<ScenicView>, out: SceneTarget) {
      if (shadowSize !== quality.shadowMap) {
        shadowSize = quality.shadowMap
        sizeShadowMap(gl, shadowTex, shadowSize)
      }

      const { camPos, camFwd, ride, sun, env, fogCol, car, loop, carUp, fall } = state
      const flt                                                                = state.float
      lapF                                                                     = state.lapF

      // (fall weight, fish risen, jaws open, shake)
      const isHeavy                                                            = heavy > 0.5
      carPos                                                                   = state.carPos
      carFwd                                                                   = state.carFwd
      carRight                                                                 = state.carRight
      lights                                                                   = car[3]

      const { viewProj, invViewProj, forward } = aimView(rider, state, pointer, out.width / Math.max(1, out.height))
      const [ fx, fy, fz ]                     = forward

      const bankGain = bankGainAt(lapF)
      const bendGain = bendGainAt(lapF)
      // Shut until the car is off the edge, then open by lap; the whole head
      // sits under the sea until the car comes along the headland. It is not
      // patient about it: once risen it snaps at the air while it waits, the
      // jaw trembles all the time, and in the last of the fall it lunges wider.
      const waiting  = fall[1] * (1 - fall[2])
      const snap     = Math.pow(Math.max(0, Math.sin(time * 2.6)), 6) * 0.32 * waiting
      const tremor   = Math.sin(time * 11.3) * 0.012 + Math.sin(time * 2.1) * 0.025
      const lunge    = 0.16 * fall[2] * fall[2]
      const jawAngle = jawAngleAt(lapF) * fall[2] - JAW_SHUT * (1 - fall[2]) + snap + tremor + lunge
      // Through the fall the head heaves up out of the sea to meet the car and
      // settles back as the car reaches it, so the throat is where the arc
      // lands when it matters: zero at both ends of the fall, metres between.
      const surge    = 9 * Math.sin(Math.PI * fall[2]) * (1 - fall[2])
      const headDrop = -HEAD_DROP * (1 - fall[1]) + surge
      const seaRise  = Math.min(lapF, 3) * 0.45
      const shadowOn = env[1] > 0.05 && sun[1] > 0.005 ? 1 : 0

      gl.disable(gl.BLEND)

      // The trees each pass will draw. The rear view's cadence is decided here:
      // on a tier that cuts it, it is drawn on every third live frame and the
      // last picture kept between; a pinned frame always draws it.
      const mirrored = mirrorDue(mirrorTick++, quality.mirrorEvery, pinned)
      const sunBox   = [ camPos[0] + fx * 70, camPos[1] + fy * 70, camPos[2] + fz * 70 ]
      const behind   = [ -carFwd[0], -carFwd[1], -carFwd[2] ]
      trees.pick([
        { eye: camPos, detail: quality.foliage, fwd: forward, box: null },
        shadowOn ? { eye: camPos, detail: quality.foliage * SHADOW_FOLIAGE, fwd: null, box: sunBox } : null,
        mirrored ? { eye: camPos, detail: quality.foliage * MIRROR_FOLIAGE, fwd: behind, box: null } : null,
      ])

      // --- 1. the sky LUT ---
      skyTarget.bind()
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      skyLutP.use()
      skyLutP.uniform3f('uSunDir', sun[0], sun[1], sun[2])
      skyLutP.uniform1f('uCamAlt', Math.max(camPos[1] + 60, 2))
      gl.uniform2i(skyLutP.loc('uSteps'), isHeavy ? 10 : 5, isHeavy ? 4 : 2)
      drawQuad()

      // --- 2. the shadow map ---
      // An orthographic box centred ahead of the camera and looking down the
      // sun. The box follows the camera, so the map is always spent where the
      // picture is.
      if (shadowOn) {
        const [ cxs, cys, czs ] = sunBox
        eye[0]                  = cxs + sun[0] * SHADOW_DEPTH * 0.5
        eye[1]                  = cys + sun[1] * SHADOW_DEPTH * 0.5
        eye[2]                  = czs + sun[2] * SHADOW_DEPTH * 0.5
        target[0]               = cxs
        target[1]               = cys
        target[2]               = czs
        upv[0]                  = 0
        upv[1]                  = 1
        upv[2]                  = 0
        lookAt(lightView, eye, target, upv)
        ortho(lightProj, SHADOW_HALF, 1, SHADOW_DEPTH)
        multiply(lightVP, lightProj, lightView)
        multiply(shadowMat, BIAS, lightVP)

        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo)
        gl.viewport(0, 0, shadowSize, shadowSize)
        gl.enable(gl.DEPTH_TEST)
        gl.depthFunc(gl.LEQUAL)
        gl.depthMask(true)
        gl.colorMask(false, false, false, false)
        gl.clear(gl.DEPTH_BUFFER_BIT)

        roadDepthP.use()
        roadDepthP.uniformMatrix4fv('uViewProj', lightVP)
        bindBank(roadDepthP, bankGain)
        roadMesh.draw(gl)

        meshDepthP.use()
        meshDepthP.uniformMatrix4fv('uViewProj', lightVP)
        for (const c of chunks) {
          const d = Math.hypot(c.cx - cxs, c.cy - cys, c.cz - czs)
          if (d - c.radius < SHADOW_HALF * 1.5)
            c.mesh.draw(gl)
        }

        towerDepthP.use()
        towerDepthP.uniformMatrix4fv('uViewProj', lightVP)
        towerDepthP.uniform1f('uBendGain', bendGain)
        towerMesh.drawInstanced(gl, city.count)

        propDepthP.use()
        propDepthP.uniformMatrix4fv('uViewProj', lightVP)
        propDepthP.uniform1f('uTime', time)
        for (const { set, mesh } of props) {
          propDepthP.uniform1i('uMaterial', set.material)
          propDepthP.uniform1f('uSpin', set.spin)
          mesh.drawInstanced(gl, set.count)
        }

        const sunPass = { viewProj: lightVP, time, lapF }
        barkDepthP.use()
        trees.drawWood(barkDepthP, TREES.SUN, sunPass)
        leafDepthP.use()
        trees.drawLeaves(leafDepthP, TREES.SUN, sunPass)

        cutDepthP.use()
        cutDepthP.uniformMatrix4fv('uViewProj', lightVP)
        cutDepthP.uniform1f('uWallFrom', wallFrom)
        bindBank(cutDepthP, bankGain)
        cutMesh.draw(gl)

        // The rail and the viaduct cast too; same vertex shader as the road, uniforms retained.
        // The head too, unrolled: its profile is round, its eyes are not.
        roadDepthP.use()
        railMesh.draw(gl)
        deckMesh.draw(gl)
        roadDepthP.uniform1f('uBankGain', 0)
        roadDepthP.uniform3f('uOffset', 0, headDrop, 0)
        headMesh.draw(gl)
        roadDepthP.uniform3f('uOffset', 0, 0, 0)
        roadDepthP.uniform1f('uBankGain', bankGain)

        jawDepthP.use()
        jawDepthP.uniformMatrix4fv('uViewProj', lightVP)
        jawDepthP.uniform3f('uOffset', 0, headDrop, 0)
        for (const { jaw, mesh } of jaws) {
          jawDepthP.uniform3f('uHinge', jaw.hinge.x, jaw.hinge.y, jaw.hinge.z)
          jawDepthP.uniform3f('uAxis', jaw.axis.x, jaw.axis.y, jaw.axis.z)
          jawDepthP.uniform1f('uJaw', jawAngle * jaw.share)
          mesh.draw(gl)
        }
        gl.colorMask(true, true, true, true)
      }

      // The world, from any camera: the mirror's rear pass and the main pass
      // share every draw, uniform and cull, only the matrices differ.
      const drawWorld = (vp: Mat4, cp: typeof camPos, fwd: number[], invVP: Mat4, treesOf: number) => {
      // The land.
        gl.enable(gl.CULL_FACE)
        gl.cullFace(gl.BACK)
        terrainP.use()
        terrainP.uniformMatrix4fv('uViewProj', vp)
        bindLit(terrainP, cp, sun, env, fogCol, time, shadowOn)
        terrainP.uniform4f('uRide', ride[0], ride[1], ride[2], ride[3])
        for (const c of chunks)
          if (sphereVisible(c, cp, fwd, CULL_DIST, -0.35))
            c.mesh.draw(gl)
        farMesh.draw(gl)

        // Downtown.
        towerP.use()
        towerP.uniformMatrix4fv('uViewProj', vp)
        towerP.uniform1f('uBendGain', bendGain)
        bindLit(towerP, cp, sun, env, fogCol, time, shadowOn)
        towerMesh.drawInstanced(gl, city.count)

        // The maw: head unrolled, jaws by hinge.
        gl.disable(gl.CULL_FACE)
        mawP.use()
        mawP.uniformMatrix4fv('uViewProj', vp)
        mawP.uniform3f('uOffset', 0, headDrop, 0)
        bindBank(mawP, 0)
        bindLit(mawP, cp, sun, env, fogCol, time, shadowOn)
        mawP.uniform1f('uMouthS', maw.s0)
        headMesh.draw(gl)

        jawP.use()
        jawP.uniformMatrix4fv('uViewProj', vp)
        jawP.uniform3f('uOffset', 0, headDrop, 0)
        bindLit(jawP, cp, sun, env, fogCol, time, shadowOn)
        for (const { jaw, mesh } of jaws) {
          jawP.uniform3f('uHinge', jaw.hinge.x, jaw.hinge.y, jaw.hinge.z)
          jawP.uniform3f('uAxis', jaw.axis.x, jaw.axis.y, jaw.axis.z)
          jawP.uniform1f('uJaw', jawAngle * jaw.share)
          mesh.draw(gl)
        }
        // The throat's rings of teeth grind round, alternate rings against each other.
        rings.forEach(({ ring, mesh }, i) => {
          jawP.uniform3f('uHinge', ring.hinge.x, ring.hinge.y, ring.hinge.z)
          jawP.uniform3f('uAxis', ring.axis.x, ring.axis.y, ring.axis.z)
          jawP.uniform1f('uJaw', (i % 2 === 0 ? 1 : -1) * (time * 0.35 + Math.sin(time * 1.9 + i) * 0.08))
          mesh.draw(gl)
        })
        // The lure sways on its stalk.
        jawP.uniform3f('uHinge', maw.lure.hinge.x, maw.lure.hinge.y, maw.lure.hinge.z)
        jawP.uniform3f('uAxis', maw.lure.axis.x, maw.lure.axis.y, maw.lure.axis.z)
        jawP.uniform1f('uJaw', Math.sin(time * 0.8) * 0.2 + Math.sin(time * 2.1) * 0.05)
        lureMesh.draw(gl)

        // Slime strung between the jaws, stretching as they part.
        strandP.use()
        strandP.uniformMatrix4fv('uViewProj', vp)
        strandP.uniform3f('uOffset', 0, headDrop, 0)
        bindLit(strandP, cp, sun, env, fogCol, time, shadowOn)
        strandP.uniform3f('uHingeU', maw.upper.hinge.x, maw.upper.hinge.y, maw.upper.hinge.z)
        strandP.uniform3f('uHingeL', maw.lower.hinge.x, maw.lower.hinge.y, maw.lower.hinge.z)
        strandP.uniform3f('uAxis', maw.upper.axis.x, maw.upper.axis.y, maw.upper.axis.z)
        strandP.uniform1f('uJawU', jawAngle * maw.upper.share)
        strandP.uniform1f('uJawL', jawAngle * maw.lower.share)
        strandMesh.draw(gl)

        // The tube and its water.
        tubeP.use()
        tubeP.uniformMatrix4fv('uViewProj', vp)
        bindBank(tubeP, 0)
        bindLit(tubeP, cp, sun, env, fogCol, time, shadowOn)
        tubeP.uniform1f('uMouthS', tube.s0)
        tubeP.uniform2f('uFleshRock', FLESH_END, ROCK_START)
        tubeP.uniform4f('uPulse', 1.4, time, tube.s0, FLESH_END)
        tubeP.uniform3f('uOffset', 0, headDrop, 0)
        tubeFront.draw(gl)
        tubeP.uniform3f('uOffset', 0, 0, 0)
        tubeBack.draw(gl)

        waterP.use()
        waterP.uniformMatrix4fv('uViewProj', vp)
        bindBank(waterP, 0)
        bindLit(waterP, cp, sun, env, fogCol, time, shadowOn)
        waterP.uniform1f('uFallsS', falls.s)
        waterMesh.draw(gl)

        // The waterfall, poured across the tunnel; seen from either side.
        gl.disable(gl.CULL_FACE)
        fallsP.use()
        fallsP.uniformMatrix4fv('uViewProj', vp)
        bindLit(fallsP, cp, sun, env, fogCol, time, shadowOn)
        fallsMesh.draw(gl)

        // The sea: waves on the fine patch, flat beyond it; both rise by lap.
        seaP.use()
        seaP.uniformMatrix4fv('uViewProj', vp)
        bindLit(seaP, cp, sun, env, fogCol, time, shadowOn)
        seaP.uniform1f('uSeaRise', seaRise)
        seaP.uniform3f('uMouth', maw.mouth.x, maw.mouth.y, maw.mouth.z)
        seaP.uniform2f('uMouthDir', mouthDir[0], mouthDir[1])
        seaP.uniform1f('uRise', fall[1])
        seaP.uniform4f('uPatch', SEA_PATCH.x, SEA_PATCH.z, SEA_PATCH.halfX, SEA_PATCH.halfZ)
        seaP.uniform1f('uWaveScale', 1)
        patchMesh.draw(gl)
        seaP.uniform1f('uWaveScale', 0)
        seaMesh.draw(gl)

        // The road is two-sided: a corkscrew shows its underside from across the
        // helix, and a missing ribbon there reads as a hole in the world.
        gl.disable(gl.CULL_FACE)
        roadP.use()
        roadP.uniformMatrix4fv('uViewProj', vp)
        bindBank(roadP, bankGain)
        bindLit(roadP, cp, sun, env, fogCol, time, shadowOn)
        roadP.uniform4f('uRide', ride[0], ride[1], ride[2], ride[3])
        roadP.uniform1f('uRoadHalf', flt[3])
        roadP.uniform2f('uDeck', deck.s0, deck.s1)
        roadMesh.draw(gl)

        railP.use()
        railP.uniformMatrix4fv('uViewProj', vp)
        railP.uniform4f('uRide', ride[0], ride[1], ride[2], ride[3])
        bindBank(railP, bankGain)
        bindLit(railP, cp, sun, env, fogCol, time, shadowOn)
        railMesh.draw(gl)

        deckP.use()
        deckP.uniformMatrix4fv('uViewProj', vp)
        deckP.uniform1f('uRoadHalf', DECK_HALF)
        bindBank(deckP, bankGain)
        bindLit(deckP, cp, sun, env, fogCol, time, shadowOn)
        deckMesh.draw(gl)

        // The incline's rock cutting and retaining walls, two-sided like the road.
        cutP.use()
        cutP.uniformMatrix4fv('uViewProj', vp)
        cutP.uniform4f('uRide', ride[0], ride[1], ride[2], ride[3])
        cutP.uniform1f('uWallFrom', wallFrom)
        bindBank(cutP, bankGain)
        bindLit(cutP, cp, sun, env, fogCol, time, shadowOn)
        cutMesh.draw(gl)

        // The props, a draw per set.
        propP.use()
        propP.uniformMatrix4fv('uViewProj', vp)
        propP.uniform1f('uTime', time)
        bindLit(propP, cp, sun, env, fogCol, time, shadowOn)
        for (const { set, mesh } of props) {
          if (set.twoSided)
            gl.disable(gl.CULL_FACE)
          else {
            gl.enable(gl.CULL_FACE)
            gl.cullFace(gl.BACK)
          }
          propP.uniform1i('uMaterial', set.material)
          propP.uniform1f('uSpin', set.spin)
          mesh.drawInstanced(gl, set.count)
        }
        gl.disable(gl.CULL_FACE)

        // The trees: the wood, then the leaves, whose cut edge is spread over the
        // samples of a multisampled target. Their alpha is that coverage and stays
        // out of the picture's.
        const treePass = { viewProj: vp, time, lapF }
        barkP.use()
        bindLit(barkP, cp, sun, env, fogCol, time, shadowOn)
        trees.drawWood(barkP, treesOf, treePass)
        leafP.use()
        bindLit(leafP, cp, sun, env, fogCol, time, shadowOn)
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
        gl.colorMask(true, true, true, false)
        trees.drawLeaves(leafP, treesOf, treePass)
        gl.colorMask(true, true, true, true)
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)

        // --- 4. the sky dome ---
        gl.depthMask(false)
        skyDomeP.use()
        skyDomeP.uniformMatrix4fv('uInvViewProj', invVP)
        skyDomeP.uniform3f('uCamPos', cp[0], cp[1], cp[2])
        skyDomeP.uniform3f('uSunDir', sun[0], sun[1], sun[2])
        skyDomeP.uniform1f('uTime', time)
        skyDomeP.uniform1f('uSkyMix', env[1])
        skyDomeP.uniform3f('uFogCol', fogCol[0], fogCol[1], fogCol[2])
        gl.activeTexture(gl.TEXTURE1)
        gl.bindTexture(gl.TEXTURE_2D, skyTex)
        skyDomeP.uniform1i('uSky', 1)
        drawQuad()
        gl.depthMask(true)
      }

      // --- 2b. the rear view ---
      // Looking back along the car, wide, into the mirror's texture.
      if (mirrored) {
        mirror.bind()
        gl.enable(gl.DEPTH_TEST)
        gl.depthFunc(gl.LEQUAL)
        gl.depthMask(true)
        gl.clearColor(fogCol[0], fogCol[1], fogCol[2], 1)
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        mEye[0]    = camPos[0]
        mEye[1]    = camPos[1]
        mEye[2]    = camPos[2]
        mTarget[0] = camPos[0] - carFwd[0]
        mTarget[1] = camPos[1] - carFwd[1] + 0.05
        mTarget[2] = camPos[2] - carFwd[2]
        mUp[0]     = carUp[0]
        mUp[1]     = carUp[1]
        mUp[2]     = carUp[2]
        aimCamera(mirrorCam, mEye, mTarget, mUp, 80 * Math.PI / 180, MIRROR_W / MIRROR_H, 0.3, 4000)
        drawWorld(mirrorCam.viewProj, camPos, behind, mirrorCam.invViewProj, TREES.MIRROR)

        const who = standingBehind(state)
        if (who)
          attendant?.draw({ viewProj: mirrorCam.viewProj, eye: camPos, time, encoded: false }, who)
      }

      // --- 3. the world ---
      out.bind()
      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LEQUAL)
      gl.depthMask(true)
      gl.clearColor(fogCol[0], fogCol[1], fogCol[2], 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

      drawWorld(viewProj, camPos, forward, invViewProj, TREES.VIEW)

      cockpitPass(gl, rig, { viewProj, camPos, sun, env, fogCol, time, shadowOn, ride, loop, car, fall, carPos, carFwd, carRight, carUp, cockpitP, bindLit })
    },

    dispose () {
      materials.dispose(gl)
      attendant?.dispose()
      quad.dispose()
      gl.deleteTexture(bankTex)
      skyTarget.dispose()
      gl.deleteTexture(shadowTex)
      gl.deleteFramebuffer(shadowFbo)
      roadMesh.dispose(gl)
      railMesh.dispose(gl)
      deckMesh.dispose(gl)
      cutMesh.dispose(gl)
      for (const c of chunks)
        c.mesh.dispose(gl)
      farMesh.dispose(gl)
      seaMesh.dispose(gl)
      patchMesh.dispose(gl)
      headMesh.dispose(gl)
      cabinMesh.dispose(gl)
      wheelMesh.dispose(gl)
      speedoMesh.dispose(gl)
      tachoMesh.dispose(gl)
      gl.deleteTexture(dialTex)
      mirror.dispose()
      tubeFront.dispose(gl)
      tubeBack.dispose(gl)
      waterMesh.dispose(gl)
      for (const { mesh } of jaws)
        mesh.dispose(gl)
      for (const { mesh } of rings)
        mesh.dispose(gl)
      lureMesh.dispose(gl)
      strandMesh.dispose(gl)
      fallsMesh.dispose(gl)
      for (const { mesh } of props)
        mesh.dispose(gl)
      trees.dispose()
      towerMesh.dispose(gl)
      for (const p of [
        skyLutP, skyDomeP, roadP, roadDepthP, terrainP, meshDepthP, seaP,
        propP, propDepthP, leafP, barkP, leafDepthP, barkDepthP, railP, cutP, cutDepthP, deckP, towerP, towerDepthP,
        mawP, jawP, jawDepthP, strandP, fallsP, tubeP, waterP, cockpitP,
      ])
        p.dispose()
    },
  }
}
