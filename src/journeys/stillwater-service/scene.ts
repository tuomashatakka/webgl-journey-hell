// The stillwater service's renderer: everything built once, a frame of a few
// dozen draws into the pipeline's HDR target (multisampled, with a depth
// texture), then the occlusion over it. What follows (the lens, the bloom, the
// print, the sensor) is look.ts.
//
//   1. sky        the fog morning, fading to the same haze the sea fades to
//   2. sea        a displaced grid, swell by lap
//   3. world      rooms, props and supports, a draw per material
//   4. flume      shell and flanges, opaque
//   5. clear      glass, standing water, the trough's water, the acrylic tube, spray
//   6. occlusion  the depth pass, SSAO at half size, blurred, multiplied in

import { createMaterialArrays, createSkyTexture } from '𐕣/delta/gl'
import type { DebugParams } from '𐕣/web/debugParams'
import { skyAsset, sunDirection } from '𐕣/delta/manifest'
import { createMeshBuilder } from '𐕣/geometry/meshBuilder'
import { createProgramSet } from '𐕣/gl/program'
import type { GlProgram } from '𐕣/gl/program'
import { createFullscreenQuad, QUAD_VS_300 } from '𐕣/gl/quad'
import { createMesh } from '𐕣/gl/mesh'
import { createRenderTarget } from '𐕣/gl/targets'
import type { ColorFormat, RenderTarget } from '𐕣/gl/targets'
import type { SceneRenderer, SceneTarget } from '𐕣/gl/scene'
import { buildClearance, buildFlume, buildSupports } from './flume'
import { buildBreakwater } from './breakwater'
import { aoApplyFrag, aoBlurFrag, flumeDepthFrag, seaDepthFrag, ssaoFrag, worldDepthFrag } from './depthShaders'
import { rigUniforms } from './rigs'
import { buildAnnex } from './annex'
import { buildLounge, buildPool, buildSpiral } from './rooms'
import { buildSorting } from './sorting'
import { CAROUSEL } from './hall'
import { seaFrag, seaVert } from './seaShaders'
import { flumeFrag, flumeVert, skyFrag, worldFrag, worldVert } from './shaders'
import { createStage, KIND } from './stage'
import type { Batch } from './stage'
import { buildTiledSea } from './tiledSea'
import { createAttendant } from '𐕣/gl/attendant'
import { standingOnTheWall } from './attendant'
import { cameras, rideAt } from './camera'
import { getRoute } from './route'


const SKY     = 'FOG'
const SKY_YAW = 0.27

/** Drawn after the flume, blended, without writing depth. */
const CLEAR_KINDS: readonly number[] = [ KIND.glass, KIND.water, KIND.spray, KIND.mesh ]
const SUN                            = [ 0.62, 0.66, 0.66 ] as const
const SWELL                          = [ 1, 1.55, 2.6 ] as const

type Cue = ReturnType<typeof rideAt>['cue']

function makeSea (gl: WebGL2RenderingContext, segments: number) {
  const mesh   = createMeshBuilder()
  const centre = [ 30, -10 ]
  // Cubic spacing: fine under the route, widening continuously to 6 km.
  const coordinate = (i: number) => {
    const t = i / segments * 2 - 1
    return t * 240 + t * t * t * (6000 - 240)
  }
  for (let iz = 0; iz <= segments; iz++)
    for (let ix = 0; ix <= segments; ix++)
      mesh.vertex(centre[0] + coordinate(ix), 0, centre[1] + coordinate(iz), 0, 1, 0, 0, 0)
  for (let iz = 0; iz < segments; iz++)
    for (let ix = 0; ix < segments; ix++) {
      const a = iz * (segments + 1) + ix
      const b = a + segments + 1
      mesh.face(a, b, b + 1)
      mesh.face(a, b + 1, a + 1)
    }
  return createMesh(gl, mesh)
}

/** A full-float colour format for the depth pass, or null where it cannot be rendered to. */
function floatTarget (gl: WebGL2RenderingContext): ColorFormat | null {
  if (!gl.getExtension('EXT_color_buffer_float'))
    return null
  return { internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT, hdr: true }
}

export function createStillwaterScene (gl: WebGL2RenderingContext, debug: DebugParams): SceneRenderer | null {
  const programs = createProgramSet(gl, {
    world:      [ worldVert, worldFrag, 'stillwater world' ],
    flume:      [ flumeVert, flumeFrag, 'stillwater flume' ],
    sea:        [ seaVert, seaFrag, 'stillwater sea' ],
    sky:        [ QUAD_VS_300, skyFrag, 'stillwater sky' ],
    worldDepth: [ worldVert, worldDepthFrag, 'stillwater world depth' ],
    flumeDepth: [ flumeVert, flumeDepthFrag, 'stillwater flume depth' ],
    seaDepth:   [ seaVert, seaDepthFrag, 'stillwater sea depth' ],
    ssao:       [ QUAD_VS_300, ssaoFrag, 'stillwater ssao' ],
    aoBlur:     [ QUAD_VS_300, aoBlurFrag, 'stillwater ao blur' ],
    aoApply:    [ QUAD_VS_300, aoApplyFrag, 'stillwater ao apply' ],
  })
  if (!programs)
    return null

  const { world, flume, sea, sky, worldDepth, flumeDepth, seaDepth, ssao, aoBlur, aoApply } = programs

  const materials = createMaterialArrays(gl, debug)
  const skyMap    = createSkyTexture(gl, SKY)
  const sun       = sunDirection(skyAsset(SKY), SKY_YAW)
  const rigs      = rigUniforms()
  const quad      = createFullscreenQuad(gl)
  const attendant = createAttendant(gl)

  const stage = createStage()
  for (const build of [ buildPool, buildAnnex, buildSpiral, buildBreakwater, buildLounge, buildSorting, buildTiledSea, buildSupports ])
    build(stage)

  const batches = stage.upload(gl)
  const opaque  = batches.filter(b => !CLEAR_KINDS.includes(b.material.kind))
  // The mesh first: it is seen through the water, never the water through it.
  const clear  = batches.filter(b => !opaque.includes(b)).sort((a, b) => Number(b.material.kind === KIND.mesh) - Number(a.material.kind === KIND.mesh))
  const trough = buildFlume(gl)
  const seas   = [ makeSea(gl, 128), makeSea(gl, 224) ]

  // The flume's volume in plan, so the sea can keep out of it.
  const clearance = buildClearance()
  const keepOut   = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, keepOut)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, clearance.width, clearance.height, 0, gl.RG, gl.FLOAT, clearance.data)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  for (const p of [ sea, seaDepth ]) {
    p.use()
    p.uniform1i('uClear', 4)
    p.uniform4f('uClearMap', clearance.x0, clearance.z0, 1 / clearance.cell, 0)
  }

  // The depth pass and the occlusion read from it, sized to the frame; none
  // where float targets are missing or on the low tier.
  const depthFormat                 = floatTarget(gl)
  const deepTargets: RenderTarget[] = []

  const { proj, view, viewProj, pose } = cameras.now
  let encoded                            = false
  const tile: [number, number, number]   = [ 0, 0, 0 ]
  const ORIGIN: [number, number, number] = [ 0, 0, 0 ]

  for (const p of [ world, flume, sea, sky, worldDepth, flumeDepth, seaDepth ]) {
    p.use()
    p.uniform1i('uMatColor', 0)
    p.uniform1i('uMatNormal', 1)
    p.uniform1i('uMatDetail', 2)
    p.uniform1i('uSky', 3)
    p.uniform4fv('uRoomMin', rigs.min)
    p.uniform4fv('uRoomMax', rigs.max)
    p.uniform4fv('uRoomGrid', rigs.grid)
    p.uniform4fv('uRoomLamp', rigs.lamp)
  }

  function common (p: GlProgram, cue: Cue, time: number): void {
    p.use()
    p.uniform1f('uEncode', encoded ? 1 : 0)
    p.uniformMatrix4fv('uViewProjection', viewProj)
    p.uniform3f('uEye', ...pose.eye)
    p.uniform3f('uForward', ...pose.forward)
    p.uniform1f('uWarp', cue.warp)
    p.uniform1f('uTime', time)
    p.uniform1f('uLap', cue.lap)
    p.uniform1f('uDissolve', cue.dissolve)
    p.uniform1f('uSkyExposure', skyMap.exposure)
    p.uniform1f('uSkyYaw', SKY_YAW)
    p.uniform3f('uSunDir', ...sun)
    p.uniform3f('uSunColor', ...SUN)
    p.uniform1f('uSwell', SWELL[cue.lap])
  }

  function drawBatches (p: GlProgram, list: Batch[], lap: number): void {
    for (const { mesh, style, material } of list) {
      if (lap < (style.firstLap ?? 0) || lap > (style.lastLap ?? 2))
        continue
      if (style.near && Math.hypot(pose.eye[0] - style.near.x, pose.eye[2] - style.near.z) > style.near.range)
        continue
      p.uniform1i('uKind', material.kind)
      p.uniform1f('uLayer', material.layer ?? 0)
      p.uniform3f('uTint', ...material.tint)
      p.uniform1f('uRough', material.rough ?? 0)
      p.uniform3f('uOffset', ...style.carried ? tile : ORIGIN)
      mesh.draw(gl)
    }
  }

  /**
   * The depth targets, allocated at the scene target's allocation (w x h) and
   * drawn into the corner the frame fills, as the pipeline's are: full-size
   * geometry, half-size occlusion twice. The governor never reallocates them.
   */
  function depthTargets (format: ColorFormat, w: number, h: number): RenderTarget[] {
    if (deepTargets[0]?.width !== w || deepTargets[0]?.height !== h) {
      deepTargets.forEach(t => t.dispose())

      const half = halfOf(w, h)
      deepTargets.splice(0, deepTargets.length,
                         createRenderTarget(gl, w, h, format, { depth: true, filter: gl.NEAREST }),
                         createRenderTarget(gl, ...half, format, { filter: gl.NEAREST }),
                         createRenderTarget(gl, ...half, format, { filter: gl.NEAREST }))
    }
    return deepTargets
  }

  /** The half-size occlusion's size for a w x h picture (or allocation). */
  function halfOf (w: number, h: number): readonly [number, number] {
    return [ Math.max(1, w >> 1), Math.max(1, h >> 1) ]
  }

  /** Every opaque surface's view normal and linear depth, drawn as the colour pass will draw it. */
  function depthPass (geom: RenderTarget, cue: Cue, time: number, tier: number, w: number, h: number): void {
    geom.bind(w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    common(seaDepth, cue, time)
    seaDepth.uniformMatrix4fv('uView', view)
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_2D, keepOut)
    seas[tier > 0 ? 1 : 0].draw(gl)
    common(worldDepth, cue, time)
    worldDepth.uniformMatrix4fv('uView', view)
    drawBatches(worldDepth, opaque, cue.lap)
    common(flumeDepth, cue, time)
    flumeDepth.uniformMatrix4fv('uView', view)
    trough.shell.draw(gl)
    trough.flanges.draw(gl)
  }

  /** Occlusion from the depth pass, blurred, multiplied into the scene (every sample of it, where it is multisampled). */
  function occlude (out: SceneTarget, geom: RenderTarget, raw: RenderTarget, soft: RenderTarget): void {
    const [ hw, hh ] = halfOf(out.width, out.height)
    gl.disable(gl.DEPTH_TEST)
    gl.activeTexture(gl.TEXTURE0)
    raw.bind(hw, hh)
    ssao.use()
    gl.bindTexture(gl.TEXTURE_2D, geom.tex)
    ssao.uniform1i('uGeom', 0)
    ssao.uniform2f('uGeomSize', out.width, out.height)
    ssao.uniform2f('uProj', proj[0], proj[5])
    ssao.uniform2f('uOut', 1 / hw, 1 / hh)
    quad.draw()
    soft.bind(hw, hh)
    aoBlur.use()
    gl.bindTexture(gl.TEXTURE_2D, raw.tex)
    aoBlur.uniform1i('uAo', 0)
    aoBlur.uniform2f('uAoSize', hw, hh)
    aoBlur.uniform2f('uTexel', 1 / hw, 1 / hh)
    aoBlur.uniform2f('uOut', 1 / hw, 1 / hh)
    quad.draw()
    out.bind()
    aoApply.use()
    gl.bindTexture(gl.TEXTURE_2D, geom.tex)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, soft.tex)
    aoApply.uniform1i('uGeom', 0)
    aoApply.uniform1i('uAo', 1)
    aoApply.uniform2f('uGeomSize', out.width, out.height)
    aoApply.uniform2f('uAoSize', hw, hh)
    aoApply.uniform2f('uAoTexel', 1 / hw, 1 / hh)
    aoApply.uniform2f('uOut', 1 / out.width, 1 / out.height)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.DST_COLOR, gl.ZERO)
    quad.draw()
    gl.disable(gl.BLEND)
    gl.activeTexture(gl.TEXTURE0)
  }

  return {
    ready:    () => materials.ready && skyMap.ready,
    progress: () => (Number(materials.ready) + Number(skyMap.ready)) / 2,

    draw (frame, out) {
      const { quality } = frame
      const width       = out.width
      const height      = out.height
      const { cue }     = rideAt(frame, out)
      encoded           = out.encoded

      const time        = frame.time - cue.signalAge

      const angle = time * CAROUSEL.speed
      tile[0]     = CAROUSEL.x + Math.sin(angle) * CAROUSEL.radius
      tile[1]     = CAROUSEL.height
      tile[2]     = CAROUSEL.z + Math.cos(angle) * CAROUSEL.radius

      // Allocate first: a new texture is bound to whichever unit is active.
      const deep = depthFormat && quality.tier > 0 ? depthTargets(depthFormat, out.allocWidth, out.allocHeight) : null
      materials.bindSamplers(gl, 0)
      skyMap.bind(gl, 3)
      if (deep)
        depthPass(deep[0], cue, time, quality.tier, width, height)

      out.bind()
      gl.clearColor(0, 0, 0, 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.disable(gl.CULL_FACE)
      gl.disable(gl.BLEND)

      gl.disable(gl.DEPTH_TEST)
      common(sky, cue, time)
      sky.uniformMatrix4fv('uInverse', cameras.now.invViewProj)
      sky.uniform2f('uResolution', width, height)
      quad.draw()

      gl.enable(gl.DEPTH_TEST)
      gl.depthMask(true)
      common(sea, cue, time)
      gl.activeTexture(gl.TEXTURE4)
      gl.bindTexture(gl.TEXTURE_2D, keepOut)
      seas[quality.tier > 0 ? 1 : 0].draw(gl)

      common(world, cue, time)
      drawBatches(world, opaque, cue.lap)

      common(flume, cue, time)
      flume.uniform1f('uBeltRun', getRoute().beltAt(cue.within, cue.lap))
      flume.uniform1i('uPass', 0)
      trough.shell.draw(gl)
      trough.flanges.draw(gl)

      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      gl.depthMask(false)
      flume.uniform1i('uPass', 2)
      trough.water.draw(gl)
      flume.uniform1i('uPass', 1)
      trough.shell.draw(gl)
      common(world, cue, time)
      drawBatches(world, clear, cue.lap)
      gl.depthMask(true)
      gl.disable(gl.BLEND)
      gl.disable(gl.DEPTH_TEST)

      if (deep)
        occlude(out, deep[0], deep[1], deep[2])

      const who = standingOnTheWall(cue.id, cue.local, pose.eye)
      if (who)
        attendant?.draw({ viewProj, eye: pose.eye, time, encoded }, who)
    },

    dispose () {
      for (const { mesh } of batches)
        mesh.dispose(gl)
      trough.shell.dispose(gl)
      trough.flanges.dispose(gl)
      trough.water.dispose(gl)
      seas.forEach(m => m.dispose(gl))
      gl.deleteTexture(keepOut)
      quad.dispose()
      attendant?.dispose()
      deepTargets.forEach(t => t.dispose())
      materials.dispose(gl)
      skyMap.dispose(gl)
      Object.values(programs).forEach(p => p.dispose())
    },
  }
}
