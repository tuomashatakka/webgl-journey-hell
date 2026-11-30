// THE FOUNDRY — the renderer.
//
// One pass: the halls are raymarched straight into the pipeline's scene target, and
// every surface in them is a Δ scan, so the three material arrays are bound
// before the draw.

import type { SceneRenderer } from '𑁦/gl/scene'
import { QUAD_VS_300, createFullscreenQuad } from '𑁦/gl/quad'
import { createGlProgram } from '𑁦/gl/program'
import { createMaterialArrays } from '𑁦/delta/gl'
import type { DebugParams } from '𑁦/web/debugParams'
import { foundryFrag } from './shader'


export function createFoundryRenderer (g2: WebGL2RenderingContext, debug: DebugParams): SceneRenderer | null {
  const prog = createGlProgram(g2, QUAD_VS_300, foundryFrag, 'foundry')
  if (!prog)
    return null

  const materials = createMaterialArrays(g2, debug)
  const quad      = createFullscreenQuad(g2)

  return {
    ready:    () => materials.ready,
    progress: () => materials.ready ? 1 : 0,

    draw (frame, target) {
      target.bind()
      prog.use()
      prog.frame(frame, target.width, target.height)
      materials.bind(g2, 0)
      prog.uniform1i('uMatColor', 0)
      prog.uniform1i('uMatNormal', 1)
      prog.uniform1i('uMatDetail', 2)
      quad.draw()
    },

    dispose () {
      quad.dispose()
      materials.dispose(g2)
      prog.dispose()
    },
  }
}

// perf: one raymarch pass into the scene target; nothing allocated per frame.
