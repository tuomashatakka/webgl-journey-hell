// THE FOUNDRY — the renderer.
//
// One pass: the halls are raymarched straight into the pipeline's scene target, and
// every surface in them is a Δ scan, so the three material arrays are bound
// before the draw.

import type { SceneRenderer } from '𐕣/gl/scene'
import { QUAD_VS_300, createFullscreenQuad } from '𐕣/gl/quad'
import { createGlProgram } from '𐕣/gl/program'
import type { GlProgram } from '𐕣/gl/program'
import { createPremarch } from '𐕣/gl/premarch'
import { createMaterialArrays } from '𐕣/delta/gl'
import type { DebugParams } from '𐕣/web/debugParams'
import { FOUNDRY_BUILDS } from './shader'


export function createFoundryRenderer (g2: WebGL2RenderingContext, debug: DebugParams, build: string = FOUNDRY_BUILDS[0], tag = 'foundry'): SceneRenderer | null {
  const prog = createGlProgram(g2, QUAD_VS_300, build, tag)
  if (!prog)
    return null

  const materials = createMaterialArrays(g2, debug)
  const quad      = createFullscreenQuad(g2)
  const marcher   = createPremarch(g2, build, tag)

  return {
    ready:    () => materials.ready,
    progress: () => materials.ready ? 1 : 0,

    draw (frame, target) {
      const inputs = (p: GlProgram) => materials.bindSamplers(g2, 0, p)
      const seeded = frame.premarch ? marcher.seed(frame, target, inputs) : null
      const used   = seeded ?? prog

      target.bind()
      used.use()
      used.frame(frame, target.width, target.height)
      inputs(used)
      quad.draw()
    },

    dispose () {
      quad.dispose()
      marcher.dispose()
      materials.dispose(g2)
      prog.dispose()
    },
  }
}

// perf: one raymarch pass into the scene target; nothing allocated per frame.
