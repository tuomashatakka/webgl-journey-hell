// The one frame every journey is drawn through. Framework-free.
//
//   renderer.draw(frame, sceneTarget)    the journey's own picture, at the scene
//                                        target's size: colour (half-float where
//                                        the device has it, else 8-bit), a depth
//                                        buffer if it asked, multisampled if it
//                                        asked and the tier allows
//   MSAA resolve                         colour and depth into the target the
//                                        passes below sample
//   scene effects                        the journey's full-screen ES 3.00
//                                        passes, ping-ponged, on the HDR scene
//   film                                 bloom, exposure, tone, vignette, grade,
//                                        grain, as the journey's `look` says
//                                        (skipped when the look is the identity)
//   display effects                      the same, on the film's 8-bit result
//   output                               to the canvas at display resolution:
//                                        a copy, a sharp upscale, or the CRT
//
// The scene target's size is the governor's to move; the canvas is the display.
// Nothing here or in a renderer reads the default framebuffer.

import { createFilmPass } from '𑁦/gl/filmPass'
import type { FilmPass } from '𑁦/gl/filmPass'
import { resolveLook, lookIsIdentity } from '𑁦/gl/look'
import { createOutputPass } from '𑁦/gl/outputPass'
import type { CrtDrawOptions, OutputPass } from '𑁦/gl/outputPass'
import { createGlProgram, noteGlFailure } from '𑁦/gl/program'
import type { GlProgram } from '𑁦/gl/program'
import { QUAD_UV_VS_300, createFullscreenQuad } from '𑁦/gl/quad'
import type { SceneRenderer, SceneTarget } from '𑁦/gl/scene'
import { createMsaaTarget, createRenderTarget, maxSamples, rgba8, sceneFormat } from '𑁦/gl/targets'
import type { ColorFormat, MsaaTarget, RenderTarget } from '𑁦/gl/targets'
import type { FrameUniforms } from '𑁦/gl/uniforms'
import { CONFIG } from '𑁦/config/config'
import type { DebugParams } from '𑁦/web/debugParams'
import { firstThatLinks, probeBuilds } from './builds'
import type { EffectSpec, RenderSpec } from './render'


interface PipelineSize {
  w: number;
  h: number;
}

/** What a frame is drawn at and finished with. */
interface PipelineView {

  /** The scene target's size. The canvas's own size is the display's. */
  scene: PipelineSize;

  /** The tube's treatment for this frame, or null for a plain copy or upscale. */
  crt: CrtDrawOptions | null;

  /**
   * The renderer's own output, as it left the scene target: no effects, no
   * film, no display effects. For a measurement that is not a picture
   * (`wjh probe --evals` reads scene evaluations out of the colour).
   */
  raw?: boolean;
}

export interface Pipeline {
  draw(frame: FrameUniforms, view: PipelineView): void;
  setOverlay(source: HTMLCanvasElement | null): void;

  /** The renderer waits on assets of its own (it has a `ready`). */
  readonly loads: boolean;
  ready(): boolean;
  progress(): number | undefined;
  dispose(): void;
}

interface Effect {
  spec: EffectSpec;
  prog: GlProgram;
}

interface Targets {
  w:     number;
  h:     number;
  msaa:  MsaaTarget | null;
  scene: RenderTarget;
  ping:  RenderTarget[];
  film:  RenderTarget | null;
  dping: RenderTarget[];
}

/** The renderer, or null with the failure noted (𑁦/gl/program's takeGlFailure). */
function buildRenderer (gl: WebGL2RenderingContext, spec: RenderSpec, debug: DebugParams): SceneRenderer | null {
  if (spec.probe && debug.diag) {
    probeBuilds(gl, spec.probe, (source, tag) => spec.create(gl, debug, source, tag))
    return null
  }
  if (!spec.builds)
    return spec.create(gl, debug)
  return firstThatLinks(gl, spec.builds, (source, tag) => spec.create(gl, debug, source, tag), spec.mobileFrom ?? 0, debug)
}

function buildEffects (gl: WebGL2RenderingContext, specs: readonly EffectSpec[]): Effect[] | null {
  const built: Effect[] = []
  for (const spec of specs) {
    const prog = createGlProgram(gl, QUAD_UV_VS_300, spec.fragment, `effect ${spec.name}`)
    if (!prog) {
      built.forEach(e => e.prog.dispose())
      return null
    }
    built.push({ spec, prog })
  }
  return built
}

/** A 1×1 white texture, bound as `uSceneDepth` where a journey has no depth. */
function whiteTexture (gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([ 255, 255, 255, 255 ]))
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  return tex
}

/**
 * The pipeline for a journey's render spec on `gl`, or null when a program of
 * it will not build (the failure is noted for the loading bar).
 */
/** `debug` is the query's debug parameters: the caller reads them, the pipeline does not. */
export function createPipeline (gl: WebGL2RenderingContext, spec: RenderSpec, debug: DebugParams): Pipeline | null {
  const renderer = buildRenderer(gl, spec, debug)
  if (!renderer)
    return null

  const format: ColorFormat = spec.hdr === false ? rgba8(gl) : sceneFormat(gl)
  const encoded             = spec.hdr !== false && !format.hdr
  const effects             = buildEffects(gl, spec.effects ?? [])
  const output              = createOutputPass(gl)
  const film                = createFilmPass(gl, format)
  if (!effects || !output || !film) {
    noteGlFailure(`pipeline: ${[ !effects && 'effects', !output && 'output', !film && 'film' ].filter(Boolean).join(', ')} failed to build`)
    renderer.dispose()
    effects?.forEach(e => e.prog.dispose())
    output?.dispose()
    film?.dispose()
    return null
  }

  const quad      = createFullscreenQuad(gl)
  const sceneFx   = effects.filter(e => e.spec.stage === 'scene')
  const displayFx = effects.filter(e => e.spec.stage === 'display')
  const white     = whiteTexture(gl)
  const eight     = rgba8(gl)
  let targets: Targets | null = null
  let samples                 = 0

  const sceneTarget: SceneTarget = {
    get width () {
      return targets!.w
    },
    get height () {
      return targets!.h
    },
    hdr: format.hdr,
    encoded,
    bind () {
      (targets!.msaa ?? targets!.scene).bind()
    },
  }

  const release = () => {
    if (!targets)
      return
    targets.msaa?.dispose()
    targets.scene.dispose()
    targets.ping.forEach(t => t.dispose())
    targets.film?.dispose()
    targets.dping.forEach(t => t.dispose())
    targets = null
  }

  /** Allocate (again) when the size or the tier's sample count has moved. */
  const ensure = (view: PipelineSize, wanted: number) => {
    const want = spec.msaa ? Math.min(Math.max(0, wanted), maxSamples(gl, format)) : 0
    if (targets && targets.w === view.w && targets.h === view.h && samples === want)
      return

    release()
    samples = want
    targets = {
      w:     view.w,
      h:     view.h,
      msaa:  want > 1 ? createMsaaTarget(gl, view.w, view.h, format, want, spec.depth !== false) : null,
      scene: createRenderTarget(gl, view.w, view.h, format, { depthTexture: !!spec.depth }),
      ping:  [],
      film:  null,
      dping: [],
    }
    gl.activeTexture(gl.TEXTURE0)
  }

  const pingOf = (list: RenderTarget[], fmt: ColorFormat, i: number): RenderTarget => {
    while (list.length < 2)
      list.push(createRenderTarget(gl, targets!.w, targets!.h, fmt))
    return list[i % 2]
  }

  /** Run `passes` over `tex`, each into the other of two targets; the texture left at the end. */
  const runEffects = (passes: Effect[], from: WebGLTexture, list: RenderTarget[], fmt: ColorFormat, frame: FrameUniforms): WebGLTexture => {
    let tex = from
    let n   = 0
    for (const { spec: fx, prog } of passes) {
      if (fx.enabled && !fx.enabled(frame))
        continue

      const out = pingOf(list, fmt, n++)
      out.bind()
      prog.use()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, targets!.scene.depthTex ?? white)
      gl.activeTexture(gl.TEXTURE0)
      prog.uniform1i('uScene', 0)
      prog.uniform1i('uSceneDepth', 1)
      prog.frame(fx.uniforms ? { ...frame, custom: { ...frame.custom, ...fx.uniforms(frame, out.width, out.height) }} : frame, out.width, out.height)
      quad.draw()
      tex = out.tex
    }
    return tex
  }

  const resetState = () => {
    gl.disable(gl.BLEND)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    gl.colorMask(true, true, true, true)
    gl.depthMask(true)
    gl.activeTexture(gl.TEXTURE0)
  }

  return {
    draw (frame, view) {
      ensure(view.scene, frame.quality.msaa)

      const t = targets!

      resetState()
      renderer.draw(frame, sceneTarget)
      t.msaa?.resolveTo(t.scene)

      gl.disable(gl.DEPTH_TEST)
      resetState()

      if (view.raw) {
        output.draw({ tex: t.scene.tex, width: t.w, height: t.h }, view.crt)
        return
      }

      let tex = runEffects(sceneFx, t.scene.tex, t.ping, format, frame)

      const look = resolveLook(spec.look, frame)
      if (!lookIsIdentity(look) || encoded) {
        t.film ??= createRenderTarget(gl, t.w, t.h, eight)
        film.draw({
          tex,
          width:  t.w,
          height: t.h,
          encoded,
          time:   frame.time,
          levels: Math.max(CONFIG.pipeline.minBloomLevels, frame.quality.bloomLevels),
        }, t.film, look)
        tex = t.film.tex
      }

      tex = runEffects(displayFx, tex, t.dping, eight, frame)
      output.draw({ tex, width: t.w, height: t.h }, view.crt)
    },

    setOverlay: source => output.setOverlay(source),
    loads:      renderer.ready !== undefined,
    ready:      () => renderer.ready?.() ?? true,
    progress:   () => renderer.progress?.(),

    dispose () {
      renderer.dispose()
      release()
      effects.forEach(e => e.prog.dispose())
      output.dispose()
      film.dispose()
      quad.dispose()
      gl.deleteTexture(white)
    },
  }
}
