// The stillwater service's renderer: everything built once, a frame of a few
// dozen draws into an HDR target, then bloom and the film.
//
//   1. sky        the fog morning, fading to the same haze the sea fades to
//   2. sea        a displaced grid, swell by lap
//   3. world      rooms, props and supports, a draw per material
//   4. flume      shell and flanges, opaque
//   5. clear      glass, standing water, the trough's water, the acrylic tube, spray
//   6. post       bloom pyramid, exposure, ACES, the warp's image effects

import { createMaterialArrays, createSkyTexture } from '@wjh/delta/gl'
import { skyAsset, sunDirection } from '@wjh/delta/manifest'
import { createMeshBuilder } from '@wjh/geometry/meshBuilder'
import { createGlProgram } from '@wjh/gl/program'
import type { GlProgram } from '@wjh/gl/program'
import { createFullscreenQuad, QUAD_VS_300 } from '@wjh/gl/quad'
import { createMesh } from '@wjh/gl/mesh'
import { createPostChain, createRenderTarget } from '@wjh/gl/targets'
import type { ColorFormat, RenderTarget } from '@wjh/gl/targets'
import type { JourneyRenderer } from '@wjh/journey/types'
import { invert, lookAt, multiply, perspective } from '@wjh/math/mat4'
import { mix, smoothstep } from '@wjh/math/scalar'
import { buildClearance, buildFlume, buildSupports } from './flume'
import { buildBreakwater } from './breakwater'
import { aoApplyFrag, aoBlurFrag, CLIP, flumeDepthFrag, seaDepthFrag, ssaoFrag, worldDepthFrag } from './depthShaders'
import { buildAnnex, buildLounge, buildPool, buildSorting, buildSpiral, insideness, rigUniforms } from './rooms'
import { createPose, getRoute, SECTION, setPose } from './route'
import type { Pose } from './route'
import { seaFrag, seaVert } from './seaShaders'
import { compositeFrag, downFrag, upFrag } from './filmShaders'
import { flumeFrag, flumeVert, skyFrag, worldFrag, worldVert } from './shaders'
import { createStage, KIND } from './stage'
import type { Batch } from './stage'
import { buildTiledSea } from './tiledSea'
import { momentAt } from './timeline'


const SKY     = 'FOG'
const SKY_YAW = 0.27
const FOV     = 1.12

/** The camera's shutter: open half of a 60 fps frame. */
const SHUTTER = 1 / 120

/** Drawn after the flume, blended, without writing depth. */
const CLEAR_KINDS: readonly number[] = [ KIND.glass, KIND.water, KIND.spray ]
const SUN                            = [ 0.62, 0.66, 0.66 ] as const
const SWELL                          = [ 1, 1.55, 2.6 ] as const

/** Plates of the carousel the wet tile rides, metres and radians per second. */
const CAROUSEL = { radius: 3.05, height: 1.37, speed: 0.21 } as const

interface Camera {
  pose: Pose;
  proj: Float32Array;
  view: Float32Array;
  vp:   Float32Array;
}

interface Pointer {
  x: number;
  y: number;
}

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

/** A camera: the rider's pose and the projection and view it gives. */
function createCamera (): Camera {
  return { pose: createPose(), proj: new Float32Array(16), view: new Float32Array(16), vp: new Float32Array(16) }
}

/** The camera at journey time `at`, where the rider is and how the lens is set then. */
function aim (camera: Camera, at: number, aspect: number, pointer?: Pointer): void {
  const cue                      = momentAt(Math.max(0, at))
  const time                     = Math.max(0, at) - cue.signalAge
  const { pose, proj, view, vp } = camera
  setPose(pose, cue.within, cue.lap, time, cue.warp, pointer?.x ?? 0, pointer?.y ?? 0)

  const look: [number, number, number] = [ pose.eye[0] + pose.forward[0], pose.eye[1] + pose.forward[1], pose.eye[2] + pose.forward[2] ]
  perspective(proj, FOV * (1 - cue.warp * 0.16 * Math.sin(time * 0.19)), aspect, CLIP.near, CLIP.far)
  lookAt(view, pose.eye, look, pose.up)
  multiply(vp, proj, view)
}

export function createStillwaterScene (gl: WebGL2RenderingContext): JourneyRenderer | null {
  const programs = {
    world:      createGlProgram(gl, worldVert, worldFrag, 'stillwater world'),
    flume:      createGlProgram(gl, flumeVert, flumeFrag, 'stillwater flume'),
    sea:        createGlProgram(gl, seaVert, seaFrag, 'stillwater sea'),
    sky:        createGlProgram(gl, QUAD_VS_300, skyFrag, 'stillwater sky'),
    down:       createGlProgram(gl, QUAD_VS_300, downFrag, 'stillwater bloom down'),
    up:         createGlProgram(gl, QUAD_VS_300, upFrag, 'stillwater bloom up'),
    composite:  createGlProgram(gl, QUAD_VS_300, compositeFrag, 'stillwater composite'),
    worldDepth: createGlProgram(gl, worldVert, worldDepthFrag, 'stillwater world depth'),
    flumeDepth: createGlProgram(gl, flumeVert, flumeDepthFrag, 'stillwater flume depth'),
    seaDepth:   createGlProgram(gl, seaVert, seaDepthFrag, 'stillwater sea depth'),
    ssao:       createGlProgram(gl, QUAD_VS_300, ssaoFrag, 'stillwater ssao'),
    aoBlur:     createGlProgram(gl, QUAD_VS_300, aoBlurFrag, 'stillwater ao blur'),
    aoApply:    createGlProgram(gl, QUAD_VS_300, aoApplyFrag, 'stillwater ao apply'),
  }
  const all = Object.values(programs)
  if (all.some(p => !p)) {
    all.forEach(p => p?.dispose())
    return null
  }

  const { world, flume, sea, sky, down, up, composite, worldDepth, flumeDepth, seaDepth, ssao, aoBlur, aoApply } = programs as Record<keyof typeof programs, GlProgram>

  const materials = createMaterialArrays(gl)
  const skyMap    = createSkyTexture(gl, SKY)
  const sun       = sunDirection(skyAsset(SKY), SKY_YAW)
  const rigs      = rigUniforms()
  const quad      = createFullscreenQuad(gl)
  const chain     = createPostChain(gl, { hdr: true, msaa: 4, bloomLevels: 5 })

  const stage = createStage()
  for (const build of [ buildPool, buildAnnex, buildSpiral, buildBreakwater, buildLounge, buildSorting, buildTiledSea, buildSupports ])
    build(stage)

  const batches = stage.upload(gl)
  const opaque  = batches.filter(b => !CLEAR_KINDS.includes(b.material.kind))
  const clear   = batches.filter(b => !opaque.includes(b))
  const trough  = buildFlume(gl)
  const seas    = [ makeSea(gl, 128), makeSea(gl, 224) ]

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

  // Where the tube runs, so the exposure opens up gently on the way down.
  const tubeLegs = getRoute().legs.filter(leg => leg.section === SECTION.acrylic)
  const tubeFrom = tubeLegs[0].s0
  const tubeTo   = tubeLegs[tubeLegs.length - 1].s1

  const now                              = createCamera()
  const before                           = createCamera()
  const { proj, view, vp, pose }         = now
  const inverse                          = new Float32Array(16)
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

  function common (p: GlProgram, cue: ReturnType<typeof momentAt>, time: number): void {
    p.use()
    p.uniformMatrix4fv('uViewProjection', vp)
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
      p.uniform1i('uKind', material.kind)
      p.uniform1f('uLayer', material.layer ?? 0)
      p.uniform3f('uTint', ...material.tint)
      p.uniform1f('uRough', material.rough ?? 0)
      p.uniform3f('uOffset', ...style.carried ? tile : ORIGIN)
      mesh.draw(gl)
    }
  }

  /** The depth targets for a w x h frame: full-size geometry, half-size occlusion twice. */
  function depthTargets (format: ColorFormat, w: number, h: number): RenderTarget[] {
    if (deepTargets[0]?.width !== w || deepTargets[0]?.height !== h) {
      deepTargets.forEach(t => t.dispose())

      const half = [ Math.max(1, w >> 1), Math.max(1, h >> 1) ] as const
      deepTargets.splice(0, deepTargets.length,
                         createRenderTarget(gl, w, h, format, { depth: true, filter: gl.NEAREST }),
                         createRenderTarget(gl, ...half, format, { filter: gl.NEAREST }),
                         createRenderTarget(gl, ...half, format, { filter: gl.NEAREST }))
    }
    return deepTargets
  }

  /** Every opaque surface's view normal and linear depth, drawn as the colour pass will draw it. */
  function depthPass (geom: RenderTarget, cue: ReturnType<typeof momentAt>, time: number, tier: number): void {
    geom.bind()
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

  /** Occlusion from the depth pass, blurred, multiplied into the resolved scene. */
  function occlude (geom: RenderTarget, raw: RenderTarget, soft: RenderTarget): void {
    gl.disable(gl.DEPTH_TEST)
    gl.activeTexture(gl.TEXTURE0)
    raw.bind()
    ssao.use()
    gl.bindTexture(gl.TEXTURE_2D, geom.tex)
    ssao.uniform1i('uGeom', 0)
    ssao.uniform2f('uProj', proj[0], proj[5])
    ssao.uniform2f('uOut', 1 / raw.width, 1 / raw.height)
    quad.draw()
    soft.bind()
    aoBlur.use()
    gl.bindTexture(gl.TEXTURE_2D, raw.tex)
    aoBlur.uniform1i('uAo', 0)
    aoBlur.uniform2f('uTexel', 1 / raw.width, 1 / raw.height)
    aoBlur.uniform2f('uOut', 1 / soft.width, 1 / soft.height)
    quad.draw()
    chain.scene.bind()
    aoApply.use()
    gl.bindTexture(gl.TEXTURE_2D, geom.tex)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, soft.tex)
    aoApply.uniform1i('uGeom', 0)
    aoApply.uniform1i('uAo', 1)
    aoApply.uniform2f('uAoTexel', 1 / soft.width, 1 / soft.height)
    aoApply.uniform2f('uOut', 1 / chain.scene.width, 1 / chain.scene.height)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.DST_COLOR, gl.ZERO)
    quad.draw()
    gl.disable(gl.BLEND)
    gl.activeTexture(gl.TEXTURE0)
  }

  function bloom (levels: readonly RenderTarget[]): void {
    let source = chain.scene
    down.use()
    down.uniform1i('uSource', 0)
    gl.activeTexture(gl.TEXTURE0)
    for (const [ i, target ] of levels.entries()) {
      target.bind()
      gl.bindTexture(gl.TEXTURE_2D, source.tex)
      down.uniform2f('uTexel', 1 / source.width, 1 / source.height)
      down.uniform2f('uOut', 1 / target.width, 1 / target.height)
      down.uniform1f('uKnee', i === 0 ? 1.1 : 0)
      quad.draw()
      source = target
    }
    up.use()
    up.uniform1i('uSource', 0)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    for (let i = levels.length - 2; i >= 0; i--) {
      levels[i].bind()
      gl.bindTexture(gl.TEXTURE_2D, levels[i + 1].tex)
      up.uniform2f('uTexel', 1 / levels[i + 1].width, 1 / levels[i + 1].height)
      up.uniform2f('uOut', 1 / levels[i].width, 1 / levels[i].height)
      quad.draw()
    }
    gl.disable(gl.BLEND)
  }

  return {
    ready:    () => materials.ready && skyMap.ready,
    progress: () => (Number(materials.ready) + Number(skyMap.ready)) / 2,

    draw (frame) {
      const cue     = momentAt(frame.time)
      const time    = frame.time - cue.signalAge
      const quality = frame.quality ?? { tier: 2, msaa: 4, bloomLevels: 5 }
      const width   = gl.drawingBufferWidth
      const height  = gl.drawingBufferHeight
      chain.resize(width, height, { msaa: quality.msaa, bloomLevels: Math.max(2, quality.bloomLevels) })

      aim(now, frame.time, width / height, frame.pointer)
      aim(before, frame.time - SHUTTER, width / height, frame.pointer)
      invert(inverse, vp)

      const tube = smoothstep(tubeFrom - 10, tubeFrom, pose.s) * (1 - smoothstep(tubeTo, tubeTo + 10, pose.s))

      const angle = time * CAROUSEL.speed
      tile[0]     = -6 + Math.sin(angle) * CAROUSEL.radius
      tile[1]     = CAROUSEL.height
      tile[2]     = -50.5 + Math.cos(angle) * CAROUSEL.radius

      // Allocate first: a new texture is bound to whichever unit is active.
      const deep = depthFormat && quality.tier > 0 ? depthTargets(depthFormat, width, height) : null
      materials.bind(gl, 0)
      skyMap.bind(gl, 3)
      if (deep)
        depthPass(deep[0], cue, time, quality.tier)

      chain.bindScene()
      gl.clearColor(0, 0, 0, 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.disable(gl.CULL_FACE)
      gl.disable(gl.BLEND)

      gl.disable(gl.DEPTH_TEST)
      common(sky, cue, time)
      sky.uniformMatrix4fv('uInverse', inverse)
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
      flume.uniform1f('uBelt', 2.7)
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

      chain.resolve()
      if (deep)
        occlude(deep[0], deep[1], deep[2])
      bloom(chain.bloom)

      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, width, height)
      composite.use()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, chain.scene.tex)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, chain.bloom[0].tex)
      composite.uniform1i('uScene', 0)
      composite.uniform1i('uBloom', 1)
      composite.uniform2f('uResolution', width, height)
      composite.uniform1f('uExposure', 0.85 * mix(1, 1.45, insideness(pose.eye)) * mix(1, 1.7, tube))
      composite.uniform1f('uWarp', cue.warp)
      composite.uniform1f('uTime', time)
      composite.uniform1f('uShutter', deep ? 1 : 0)
      composite.uniformMatrix4fv('uInverse', inverse)
      composite.uniformMatrix4fv('uPrevious', before.vp)
      composite.uniform3f('uEye', ...pose.eye)

      const fl = Math.hypot(...pose.forward) || 1
      composite.uniform3f('uCamForward', pose.forward[0] / fl, pose.forward[1] / fl, pose.forward[2] / fl)
      if (deep) {
        gl.activeTexture(gl.TEXTURE2)
        gl.bindTexture(gl.TEXTURE_2D, deep[0].tex)
        composite.uniform1i('uGeom', 2)
      }
      quad.draw()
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
      chain.dispose()
      deepTargets.forEach(t => t.dispose())
      materials.dispose(gl)
      skyMap.dispose(gl)
      all.forEach(p => p?.dispose())
    },
  }
}
