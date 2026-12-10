// Compiling a journey ahead of the engine that will show it.
//
// The broadcast fetches the next programme while its offer is up. Its shaders
// are the other long part of the swap, and they can only be compiled in a GL
// context. This builds the programme's whole pipeline in a throwaway 16-pixel
// canvas, draws one frame (which is what makes a driver link lazily linked
// programs), and drops it, so the real engine's compile, a moment later in
// another context, finds them already in the driver's program cache. It is a
// hint and never an error: a phone (`lite`) is not asked to hold a second
// context, and anything that goes wrong is left to the real compile.

import { createContext } from '𐕣/gl/context'
import { qualityForTier } from '𐕣/quality/tiers'
import { detectDevice } from '𐕣/quality/device'
import { NO_DEBUG } from '𐕣/web/debugParams'
import type { JourneyDefinition } from './definition'
import { buildFrame } from './frame'
import { createPipeline } from './pipeline'
import { createRun } from './run'


const SIDE = 16

export function warmCompile (definition: JourneyDefinition): void {
  if (typeof document === 'undefined' || detectDevice().lite)
    return

  let pipeline: ReturnType<typeof createPipeline> = null
  let gl: WebGL2RenderingContext | null           = null
  try {
    const canvas  = document.createElement('canvas')
    canvas.width  = SIDE
    canvas.height = SIDE

    gl = createContext(canvas, { preserveDrawingBuffer: false })
    if (!gl)
      return

    pipeline = createPipeline(gl, definition.render, NO_DEBUG)
    if (!pipeline)
      return

    const frame = buildFrame(createRun(definition), 0, { pointer: { x: 0, y: 0 }, heavy: 1, lod: 1, quality: qualityForTier(detectDevice().tier), checkerboard: false, pinned: false })
    pipeline.draw(frame, { scene: { w: SIDE, h: SIDE }, crt: null })
    gl.finish()
  }
  catch (e) {
    console.warn(`${definition.meta.slug}: compile ahead failed`, e)
  }
  finally {
    pipeline?.dispose()
    // The canvas is thrown away with it, so the context can go now rather than
    // when it is collected: a page holds only so many.
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
