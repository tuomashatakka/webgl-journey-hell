// The pre-march of a raymarch: a coarse march whose distances seed the full one
// (docs/pipeline.md).
//
// Most of a primary ray's steps are spent walking through air to the place where
// the surface starts to matter. A coarse pass finds that place for a whole cell
// of pixels at once: the shader (built with WJH_PREMARCH, 𑁦/glsl/premarch)
// marches the centre ray of each `cell` x `cell` square of pixels, in a target
// `cell` times smaller on each axis, and writes the distance at which it can no
// longer promise that every ray of the square's cone is as clear as it is (the
// march kit's `seed`, 𑁦/glsl/march, has the argument). The full pass (the
// shader built with WJH_SEED) starts each ray at the least of the four coarse
// texels around its pixel: one of them is its own cell, and the rest are a
// margin for a field that is not as tame as the argument says. The picture it
// draws is the one it would have drawn, from a start it would have reached.
//
// Both programs are built when a frame first asks, in the background where the
// driver compiles in parallel, and until they have linked the frames are the
// caller's, whole. The seeds are RG32F (R the distance, G the coarse pass's own
// scene evaluations where the shader counts them), in a target sized by the
// scene target's allocation, so a governor move reallocates nothing.

import { CONFIG } from '𑁦/config/config'
import { withDefines } from '𑁦/glsl/program'
import { startGlProgram, takeGlFailure } from './program'
import type { GlProgram, GlProgramJob } from './program'
import { QUAD_VS_300, createFullscreenQuad } from './quad'
import { createRenderTarget } from './targets'
import type { ColorFormat, RenderTarget } from './targets'
import type { SceneTarget } from './scene'
import type { FrameUniforms } from './uniforms'


/** The texture unit the seeds are bound on: the last of the sixteen every device has, out of the way of a journey's own. */
const SEED_UNIT = 15

/** A measuring tool's tap: the mean scene evaluations per coarse texel, for each coarse pass drawn. Only the harness sets it. */
export const premarchTap: Tap = {}

interface Tap {
  evals?: (perTexel: number, texels: number) => void;
}

export interface Premarch {

  /**
   * Draw this frame's coarse pass and give the program that draws the frame
   * from its seeds, or null while the programs are linking (or for good, if
   * they will not link, or the device has no float targets): the caller then
   * draws the frame whole. `bind` readies what the quad keeps in its own draw
   * (its textures, `uEnvLoaded`, `uEncode`) for the coarse program.
   */
  seed(frame: FrameUniforms, target: SceneTarget, bind: (program: GlProgram) => void): GlProgram | null;
  dispose(): void;
}

/** The pre-march of `source`, a build of a shader that has the hooks of 𑁦/glsl/premarch. */
export function createPremarch (gl: WebGL2RenderingContext, source: string, tag: string): Premarch {
  const { cell, safety, step } = CONFIG.pipeline.premarch

  const quad               = createFullscreenQuad(gl)
  const seeds: ColorFormat = { internal: gl.RG32F, format: gl.RG, type: gl.FLOAT, hdr: true }
  const jobs               = new Map<string, GlProgramJob>()
  const built              = new Map<string, GlProgram>()
  let failed                      = !gl.getExtension('EXT_color_buffer_float')
  let target: RenderTarget | null = null
  let size                        = ''

  /** The program of `source` under `define`, once the driver has it; null while it is linking, or for good if it will not. */
  const program = (define: string): GlProgram | null => {
    const known = built.get(define)
    if (known || failed)
      return known ?? null

    let job = jobs.get(define)
    if (!job) {
      job = startGlProgram(gl, QUAD_VS_300, withDefines(source, [[ define ]]), `${tag} ${define.toLowerCase()}`) ?? undefined
      if (!job) {
        failed = true
        return null
      }
      jobs.set(define, job)
    }
    if (!job.ready())
      return null

    jobs.delete(define)

    const linked = job.finish()
    if (!linked) {
      failed = true
      takeGlFailure()
      return null
    }
    built.set(define, linked)
    return linked
  }

  /** The seed target for a scene target allocated `w` x `h`. */
  const fit = (w: number, h: number): RenderTarget => {
    const key = `${w}x${h}`
    if (target && size === key)
      return target

    target?.dispose()
    size = key
    return target = createRenderTarget(gl, Math.ceil(w / cell), Math.ceil(h / cell), seeds, { filter: gl.NEAREST })
  }

  /** What the coarse pass counted, to the tap. */
  const count = (from: RenderTarget, gw: number, gh: number): void => {
    const px = new Float32Array(gw * gh * 4)
    from.bind(gw, gh)
    gl.readPixels(0, 0, gw, gh, gl.RGBA, gl.FLOAT, px)

    let sum = 0
    for (let i = 1; i < px.length; i += 4)
      sum += px[i]
    premarchTap.evals?.(sum / (gw * gh), gw * gh)
  }

  return {
    seed (frame, scene, bind) {
      const coarse = program('WJH_PREMARCH')
      const full   = program('WJH_SEED')
      if (!coarse || !full)
        return null

      const { width: w, height: h } = scene

      const gw = Math.ceil(w / cell)
      const gh = Math.ceil(h / cell)
      const to = fit(scene.allocWidth, scene.allocHeight)

      to.bind(gw, gh)
      coarse.use()
      bind(coarse)
      coarse.frame(frame, w, h)
      coarse.uniform4f('uSeedCell', cell, safety, step, 0)
      quad.draw()
      if (premarchTap.evals)
        count(to, gw, gh)

      full.use()
      gl.activeTexture(gl.TEXTURE0 + SEED_UNIT)
      gl.bindTexture(gl.TEXTURE_2D, to.tex)
      gl.activeTexture(gl.TEXTURE0)
      full.uniform1i('uSeed', SEED_UNIT)
      full.uniform2f('uSeedGrid', gw, gh)
      full.uniform4f('uSeedCell', cell, safety, step, 0)
      return full
    },

    dispose () {
      jobs.forEach(j => j.cancel())
      built.forEach(p => p.dispose())
      target?.dispose()
      quad.dispose()
    },
  }
}
