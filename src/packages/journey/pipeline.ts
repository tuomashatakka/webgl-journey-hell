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
//   glass effects                        over the canvas at its own size,
//                                        blended: what is on the glass
//
// The targets are allocated once, at the largest size the display can ask for,
// and a frame is drawn into the rectangle (0, 0, w, h) of them: the governor
// moves w and h as often as it likes and nothing is reallocated (𐕣/gl/viewRect
// is how every pass that samples the picture knows the rectangle). The canvas
// is the display. Nothing here or in a renderer reads the default framebuffer.

import { createFilmPass } from '𐕣/gl/filmPass'
import type { FilmPass } from '𐕣/gl/filmPass'
import { resolveLook, lookIsIdentity } from '𐕣/gl/look'
import { createOutputPass } from '𐕣/gl/outputPass'
import type { CrtDrawOptions, OutputPass, Upscale } from '𐕣/gl/outputPass'
import { createGlProgram, noteGlFailure } from '𐕣/gl/program'
import type { GlProgram } from '𐕣/gl/program'
import { QUAD_UV_VS_300, createFullscreenQuad } from '𐕣/gl/quad'
import type { SceneRenderer, SceneTarget } from '𐕣/gl/scene'
import { createMsaaTarget, createRenderTarget, maxSamples, rgba8, sceneFormat } from '𐕣/gl/targets'
import type { ColorFormat, MsaaTarget, RenderTarget } from '𐕣/gl/targets'
import type { FrameUniforms } from '𐕣/gl/uniforms'
import { VIEW_UV, viewRect } from '𐕣/gl/viewRect'
import { CONFIG } from '𐕣/config/config'
import type { DebugParams } from '𐕣/web/debugParams'
import { firstThatLinks, probeBuilds } from './builds'
import type { EffectSpec, RenderSpec } from './render'


/**
 * What an effect's `texture(uScene, uv)` becomes: `uv` is over the picture, and
 * the picture is the corner of the texture (`uSceneView`, 𐕣/gl/viewRect). An effect
 * samples the scene and its depth and nothing else, both of them through
 * this, so a journey writes its passes as though the texture were the frame.
 */
const EFFECT_PRELUDE = `
precision highp float;
precision highp sampler2D;
uniform vec4 uSceneView;
${VIEW_UV}
vec4 wjhSample (sampler2D s, vec2 uv) {
  return texture(s, viewUv(uv, uSceneView));
}
#define texture(s, uv) wjhSample(s, uv)
`

interface PipelineSize {
  w: number;
  h: number;
}

/** What a frame is drawn at and finished with. */
interface PipelineView {

  /** The picture's size: the rectangle of the targets this frame fills. The canvas's own size is the display's. */
  scene: PipelineSize;

  /**
   * What the targets are allocated at (the picture's size at the largest scale
   * the display can ask for): they are reallocated when this moves, not when
   * `scene` does. Defaults to `scene`, which reallocates with it.
   */
  max?: PipelineSize;

  /** The tube's treatment for this frame, or null for a plain copy or upscale. */
  crt: CrtDrawOptions | null;

  /** How the output pass fills the canvas from a smaller picture. Defaults to the tier's (`CONFIG.pipeline`). */
  upscale?: Upscale;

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

  /** The allocation. */
  w:     number;
  h:     number;
  msaa:  MsaaTarget | null;
  scene: RenderTarget;
  ping:  RenderTarget[];
  film:  RenderTarget | null;
  dping: RenderTarget[];
}

/** The renderer, or null with the failure noted (𐕣/gl/program's takeGlFailure). */
function buildRenderer (gl: WebGL2RenderingContext, spec: RenderSpec, debug: DebugParams): SceneRenderer | null {
  if (spec.probe && debug.diag) {
    probeBuilds(gl, spec.probe, (source, tag) => spec.create(gl, debug, source, tag))
    return null
  }
  if (!spec.builds)
    return spec.create(gl, debug)
  return firstThatLinks(gl, spec.builds, (source, tag) => spec.create(gl, debug, source, tag), spec.mobileFrom ?? 0, debug)
}

/** How a device tier fills the canvas: EASU from `edgeAdaptiveFromTier`, with the softer sharpen it wants, else Catmull-Rom. */
function tierUpscale (tier: number): Upscale {
  const edgeAdaptive = tier >= CONFIG.pipeline.edgeAdaptiveFromTier
  return { edgeAdaptive, sharpenStops: edgeAdaptive ? CONFIG.pipeline.easuSharpenStops : CONFIG.pipeline.sharpenStops }
}

/** An effect's `source` (ES 3.00) as it is compiled: `EFFECT_PRELUDE` after its `#version` line (tools/glslang.ts validates it so). */
export function withEffectPrelude (source: string): string {
  const at = (/^\s*#version[^\n]*\n/).exec(source)?.[0].length ?? 0
  return source.slice(0, at) + EFFECT_PRELUDE + source.slice(at)
}

function buildEffects (gl: WebGL2RenderingContext, specs: readonly EffectSpec[]): Effect[] | null {
  const built: Effect[] = []
  for (const spec of specs) {
    const prog = createGlProgram(gl, QUAD_UV_VS_300, withEffectPrelude(spec.fragment), `effect ${spec.name}`)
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
  const glassFx   = effects.filter(e => e.spec.stage === 'glass')
  const white     = whiteTexture(gl)
  const eight     = rgba8(gl)
  let targets: Targets | null = null
  let samples                 = 0

  // The rectangle of the targets this frame fills.
  const rect = { w: 0, h: 0 }

  const sceneTarget: SceneTarget = {
    get width () {
      return rect.w
    },
    get height () {
      return rect.h
    },
    get allocWidth () {
      return targets!.w
    },
    get allocHeight () {
      return targets!.h
    },
    hdr: format.hdr,
    encoded,
    bind () {
      (targets!.msaa ?? targets!.scene).bind(rect.w, rect.h)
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

  /** Allocate (again) when the display's size or the tier's sample count has moved, not for the picture's. */
  const ensure = (alloc: PipelineSize, wanted: number) => {
    const want = spec.msaa ? Math.min(Math.max(0, wanted), maxSamples(gl, format)) : 0
    if (targets && targets.w === alloc.w && targets.h === alloc.h && samples === want)
      return

    release()
    samples = want
    targets = {
      w:     alloc.w,
      h:     alloc.h,
      msaa:  want > 1 ? createMsaaTarget(gl, alloc.w, alloc.h, format, want, spec.depth !== false) : null,
      scene: createRenderTarget(gl, alloc.w, alloc.h, format, { depthTexture: !!spec.depth }),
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
      out.bind(rect.w, rect.h)
      prog.use()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, targets!.scene.depthTex ?? white)
      gl.activeTexture(gl.TEXTURE0)
      prog.uniform1i('uScene', 0)
      prog.uniform1i('uSceneDepth', 1)
      prog.uniform4f('uSceneView', ...viewRect(rect.w, rect.h, out.width, out.height))
      prog.frame(fx.uniforms ? { ...frame, custom: { ...frame.custom, ...fx.uniforms(frame, rect.w, rect.h) }} : frame, rect.w, rect.h)
      quad.draw()
      tex = out.tex
    }
    return tex
  }

  /**
   * What is on the glass, over the canvas the output has just drawn (still
   * bound): each pass at the canvas's own size, premultiplied and blended, with
   * the finished picture `tex` as its `uScene`.
   */
  const drawGlass = (tex: WebGLTexture, frame: FrameUniforms) => {
    const canvas = gl.canvas as HTMLCanvasElement
    let blending = false
    for (const { spec: fx, prog } of glassFx) {
      if (fx.enabled && !fx.enabled(frame))
        continue

      if (!blending) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        blending = true
      }
      prog.use()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      prog.uniform1i('uScene', 0)
      prog.uniform4f('uSceneView', ...viewRect(rect.w, rect.h, targets!.w, targets!.h))
      prog.frame(fx.uniforms ? { ...frame, custom: { ...frame.custom, ...fx.uniforms(frame, canvas.width, canvas.height) }} : frame, canvas.width, canvas.height)
      quad.draw()
    }
    if (blending)
      gl.disable(gl.BLEND)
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
      rect.w = view.scene.w
      rect.h = view.scene.h
      ensure({ w: Math.max(view.max?.w ?? 0, rect.w), h: Math.max(view.max?.h ?? 0, rect.h) }, frame.quality.msaa)

      const t = targets!

      resetState()
      renderer.draw(frame, sceneTarget)
      t.msaa?.resolveTo(t.scene, rect.w, rect.h)

      gl.disable(gl.DEPTH_TEST)
      resetState()

      const up    = view.upscale ?? tierUpscale(frame.quality.tier)
      const shown = (tex: WebGLTexture) => ({ tex, width: rect.w, height: rect.h, allocWidth: t.w, allocHeight: t.h })

      if (view.raw) {
        output.draw(shown(t.scene.tex), view.crt, up)
        return
      }

      let tex = runEffects(sceneFx, t.scene.tex, t.ping, format, frame)

      const look = resolveLook(spec.look, frame)
      if (!lookIsIdentity(look) || encoded) {
        t.film ??= createRenderTarget(gl, t.w, t.h, eight)
        film.draw({
          ...shown(tex),
          encoded,
          time:   frame.time,
          levels: Math.max(CONFIG.pipeline.minBloomLevels, frame.quality.bloomLevels),
        }, t.film, look)
        tex = t.film.tex
      }

      tex = runEffects(displayFx, tex, t.dping, eight, frame)
      output.draw(shown(tex), view.crt, up)
      if (glassFx.length > 0)
        drawGlass(tex, frame)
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
