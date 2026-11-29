// THE LIMINAL JOURNEY — the renderer.
//
// Two passes (GLSL ES 1.00 in the one WebGL 2 context): the corridor is
// raymarched into an 8-bit target the size of the scene, then the post pass
// (fisheye, chromatic split, the loop fades) draws it into the pipeline's scene
// target.
//
// The scene comes in two builds (see LITE at the top of fsScene), chosen by the
// pipeline's build chain (firstThatLinks): a phone gets the light one outright;
// anything else tries the full one and falls back to the light one if its
// compiler will not take it, or if it took the GPU down last time.

import { QUAD_VS_100, createFullscreenQuad } from '𑁦/gl/quad'
import { createGlProgram } from '𑁦/gl/program'
import { createRenderTarget, rgba8 } from '𑁦/gl/targets'
import type { RenderTarget } from '𑁦/gl/targets'
import type { SceneRenderer } from '𑁦/gl/scene'
import type { DebugParams } from '𑁦/web/debugParams'
import { fsPost, fsScene } from './shaders'


/** The builds, heaviest first: the full march, then the light one. */
export const LIMINAL_BUILDS = [ fsScene, `#define LITE\n${fsScene}` ]

/** `build` is one of LIMINAL_BUILDS; the pipeline's chain (𑁦/journey/builds) picks it. */
export function createLiminalRenderer (gl: WebGL2RenderingContext, _debug: DebugParams, build: string, tag?: string): SceneRenderer | null {
  const scene = createGlProgram(gl, QUAD_VS_100, build, `liminal ${tag ?? ''}`.trim())
  const post  = createGlProgram(gl, QUAD_VS_100, fsPost, 'liminal')
  if (!scene || !post) {
    scene?.dispose()
    post?.dispose()
    return null
  }

  const quad = createFullscreenQuad(gl)
  let rt: RenderTarget | null = null

  return {
    draw (frame, target) {
      const w = target.width
      const h = target.height
      if (!rt || rt.width !== w || rt.height !== h) {
        rt?.dispose()
        rt = createRenderTarget(gl, w, h, rgba8(gl))
      }

      rt.bind()
      scene.use()
      scene.frame(frame, w, h)
      quad.draw()

      target.bind()
      post.use()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, rt.tex)
      post.uniform1i('uTexture', 0)
      post.frame(frame, w, h)
      quad.draw()
    },

    dispose () {
      quad.dispose()
      rt?.dispose()
      scene.dispose()
      post.dispose()
    },
  }
}
