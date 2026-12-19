// THE STAIRWELL — the renderer.
//
// One pass: the scene is raymarched into the pipeline's scene target, half-float
// (or an encoded 8-bit one where float targets are unavailable). The tear, the
// bloom, the grade, the tone and the purgatory's drained colour are the
// pipeline's: look.ts says how.
//
// Each act stands under its own photographed sky from Δ, and its sun comes
// from where that photograph puts it: the sky's sun position plus a per-act
// yaw that turns the map so the light rakes across the stair rather than
// sitting behind the camera. The current act's sky and the next act's are both
// bound, because the next act is visible through the portal at the far seam.

<<<<<<< ours
import type { SceneRenderer } from '𐕣/gl/scene'
import { QUAD_VS_300, createFullscreenQuad } from '𐕣/gl/quad'
import { createGlProgram } from '𐕣/gl/program'
import type { GlProgram } from '𐕣/gl/program'
import { createPremarch } from '𐕣/gl/premarch'
import { createMaterialArrays, createSkyTexture } from '𐕣/delta/gl'
import type { SkyTexture } from '𐕣/delta/gl'
import type { DebugParams } from '𐕣/web/debugParams'
import { skyAsset, sunDirection } from '𐕣/delta/manifest'
=======
import type { SceneRenderer } from '𐕣/gl/scene'
import { QUAD_VS_300, createFullscreenQuad } from '𐕣/gl/quad'
import { createGlProgram } from '𐕣/gl/program'
import { createMaterialArrays, createSkyTexture } from '𐕣/delta/gl'
import type { SkyTexture } from '𐕣/delta/gl'
import type { DebugParams } from '𐕣/web/debugParams'
import { skyAsset, sunDirection } from '𐕣/delta/manifest'
>>>>>>> theirs
import { STAIRWELL_BUILDS } from './shaders'
import { ACTS, actsAt } from './acts'
import type { ActLight } from './acts'
import type { StairwellView } from './kinematics'


/**
 * The light comes from the sun's bearing in the photograph, but never from
 * lower than eighteen degrees. A dawn sun at four degrees is true to the map
 * and lights nothing but the faces turned square to it — every floor and
 * every tread goes flat — so the light is lifted, and the glow on the horizon
 * stays where the photograph put it.
 */
function lightFrom (d: [ number, number, number ]): [ number, number, number ] {
  const minY = Math.sin(18 * Math.PI / 180)
  if (d[1] >= minY)
    return d

  const h = Math.hypot(d[0], d[2]) || 1
  const c = Math.cos(Math.asin(minY))
  return [ d[0] / h * c, minY, d[2] / h * c ]
}

/** One build of the scene (`STAIRWELL_BUILDS`); the pipeline's `firstThatLinks` says which. */
export function createStairwellRenderer (g2: WebGL2RenderingContext, debug: DebugParams, build = STAIRWELL_BUILDS[0], tag = 'stairwell'): SceneRenderer<StairwellView> | null {
  const scene = createGlProgram(g2, QUAD_VS_300, build, tag)
  if (!scene)
    return null

  const materials = createMaterialArrays(g2, debug)
  const skies     = new Map<string, SkyTexture>()
  for (const act of ACTS)
    if (!skies.has(act.sky))
      skies.set(act.sky, createSkyTexture(g2, act.sky))

  // One act's sky, sun and light as uSky<k>, uSun<k> and uSkyInfo<k>, its map
  // on texture unit `unit`.
  const bindAct = (prog: GlProgram, k: string, act: ActLight, unit: number) => {
    const sky = skies.get(act.sky)!
    const sun = lightFrom(sunDirection(skyAsset(act.sky), act.yaw))
    sky.bind(g2, unit)
    prog.uniform1i(`uSky${k}`, unit)
    prog.uniform3f(`uSun${k}`, sun[0], sun[1], sun[2])
    prog.uniform4f(`uSkyInfo${k}`, sky.exposure, act.yaw, act.sun, 0)
  }

  const quad    = createFullscreenQuad(g2)
  const marcher = createPremarch(g2, build, tag)

  return {
    ready () {
      return materials.ready && [ ...skies.values() ].every(s => s.ready)
    },

    progress () {
      const done = [ ...skies.values() ].filter(s => s.ready).length + (materials.ready ? 1 : 0)
      return done / (skies.size + 1)
    },

    draw (frame, out) {
      const { a, b, c } = actsAt(frame.state)

      // What a pass of the program reads besides the frame: the scan materials, and this act's
      // sky, the next, and the one framed in the next one's far bore.
      const inputs = (prog: GlProgram) => {
        materials.bindSamplers(g2, 0, prog)
        bindAct(prog, 'A', a, 3)
        bindAct(prog, 'B', b, 4)
        bindAct(prog, 'C', c, 5)
        prog.uniform1f('uEncode', out.encoded ? 1 : 0)
      }

      g2.disable(g2.BLEND)
      g2.disable(g2.DEPTH_TEST)

      const seeded = frame.premarch ? marcher.seed(frame, out, inputs) : null
      const prog   = seeded ?? scene

      out.bind()
      prog.use()
      prog.frame(frame, out.width, out.height)
      inputs(prog)
      quad.draw()
    },

    dispose () {
      quad.dispose()
      marcher.dispose()
      materials.dispose(g2)
      skies.forEach(s => s.dispose(g2))
      scene.dispose()
    },
  }
}

// perf: one raymarch pass; nothing allocated per frame.
