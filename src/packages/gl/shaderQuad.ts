// A journey that is one fragment shader: the full-screen quad runner.
//
// Shared by the landing page's hover previews (one program per journey, all in
// one context) and by the single-pass journeys. Fragment shaders may read:
//   uniform vec2      iResolution;  // scene target size
//   uniform float     iTime;        // seconds
//   uniform vec2      uPointer;     // normalized pointer, -1..1 (y up)
//   uniform float     uHeavy;       // 1.0 when heavyEffects is on, else 0.0
//   uniform sampler2D uEnv;         // optional equirect environment map (unit 0)
//   uniform float     uEnvLoaded;   // 1.0 once uEnv's image has uploaded
//   uniform float     uEncode;      // 1.0 when the scene target is the encoded 8-bit fallback (postEncode)
// plus anything in the frame's custom uniform map.
//
// The env map is opt-in; it loads asynchronously and uEnvLoaded gates its use,
// so the first frames fall back to a procedural environment. `ready()` says
// whether it has arrived, so a frozen `?t=` frame is never of the fallback.

import { createCheckerboard } from './checkerboard'
import { createPremarch } from './premarch'
import type { Premarch } from './premarch'
import { createGlProgram, startGlProgram, takeGlFailure } from './program'
import type { GlProgram, GlProgramJob } from './program'
import { QUAD_VS_100, QUAD_VS_300, createFullscreenQuad } from './quad'
import { loadImageTexture } from './texture'
import type { SceneRenderer } from './scene'
import type { FrameUniforms } from './uniforms'


/** The linked variants kept at once; the least recently drawn goes first. */
const KEPT_VARIANTS = 4

/**
 * One shader as several programs, a frame drawing with one of them (hollow-orchard:
 * a program for each pair of stages it crossfades). The programs are the same
 * source under different defines, picked by what the frame says.
 */
export interface QuadVariants {

  /** The key of the variant `create` links first, to know the build links at all. */
  first: string;

  /**
   * The variant this frame draws with, and the ones the picture is about to
   * need: they are handed to the driver at once, so they have linked by the time
   * they are wanted (and where the driver compiles in parallel, while the
   * current one plays).
   */
  pick(frame: FrameUniforms): { now: string; ahead: readonly string[] };

  /** The fragment source of a variant of the build in hand. */
  source(build: string, key: string): string;
}

export interface ShaderQuadOptions {

  /** Optional equirectangular environment map URL, bound to `uEnv` on unit 0. */
  envUrl?: string;

  /** Names the program in logs and on the failure screen. */
  tag?: string;

  /** Draw with a program picked each frame; `fragmentSource` is then the variant `first` of this build. */
  variants?: { build: string } & QuadVariants;

  /**
   * The shader has the hooks of 𐕣/glsl/checker, and a live frame that asks for
   * it (`FrameUniforms.checkerboard`) marks half the pixels (𐕣/gl/checkerboard).
   * Not with `variants`.
   */
  checkerboard?: boolean;

  /**
   * The shader has the hooks of 𐕣/glsl/premarch, and a frame that asks for it
   * (`FrameUniforms.premarch`) draws from a coarse pass's seeds (𐕣/gl/premarch).
   * With `variants`, a pre-march for each variant drawn (four kept, as the
   * programs are); a frame whose variant has not linked is drawn whole.
   */
  premarch?: boolean;
}

/** A scene renderer that is one quad; `ready()` is false while the env map loads. */
export type ShaderQuad = SceneRenderer & { ready(): boolean }

/** What a quad draws with: the one program, or the variant this frame picks. */
interface QuadPrograms {
  pick(frame: FrameUniforms): GlProgram;
  dispose(): void;
}

/**
 * The variants of a build, one drawn per frame. A frame that is not pinned
 * draws with the variant it wants if that has linked and otherwise with the
 * last one it drew (never an unlinked program), and hands the driver the
 * variants it is about to want. A pinned frame (`?t=`, the harness) waits for
 * its own, so it is the picture of its time and nothing else.
 */
function variantPrograms (gl: WebGL2RenderingContext, vertex: string, tag: string, options: NonNullable<ShaderQuadOptions['variants']>, first: GlProgram): QuadPrograms {
  const { build, first: key0, pick, source } = options
  const linked                               = new Map([[ key0, first ]])
  const jobs                                 = new Map<string, GlProgramJob>()
  const failed                               = new Set<string>()
  let held                                   = first

  const start = (key: string): void => {
    if (linked.has(key) || jobs.has(key) || failed.has(key))
      return

    const job = startGlProgram(gl, vertex, source(build, key), `${tag} ${key}`)
    if (job)
      jobs.set(key, job)
    else
      failed.add(key)
  }

  const settle = (key: string, job: GlProgramJob): void => {
    jobs.delete(key)

    const program = job.finish()
    if (program)
      linked.set(key, program)
    else {
      failed.add(key)
      takeGlFailure()
    }
  }

  return {
    pick (frame) {
      const { now, ahead } = pick(frame)
      start(now)
      if (!frame.pinned)
        ahead.forEach(start)
      for (const [ key, job ] of jobs)
        if (job.ready() || frame.pinned && key === now)
          settle(key, job)

      held = linked.get(now) ?? held
      if (linked.has(now)) {
        linked.delete(now)
        linked.set(now, held)
      }
      for (const [ key, program ] of linked) {
        if (linked.size <= KEPT_VARIANTS)
          break
        if (program !== held) {
          program.dispose()
          linked.delete(key)
        }
      }
      return held
    },
    dispose () {
      linked.forEach(p => p.dispose())
      jobs.forEach(j => j.cancel())
    },
  }
}

/**
 * Build a renderable quad from a fragment shader. Null when it does not
 * compile or link; callers fall back to a static poster.
 */
export function createShaderQuad (gl: WebGL2RenderingContext, fragmentSource: string, options: ShaderQuadOptions = {}): ShaderQuad | null {
  const vertex = fragmentSource.trimStart().startsWith('#version 300 es') ? QUAD_VS_300 : QUAD_VS_100
  const tag    = options.tag ?? 'shaderQuad'
  const prog   = createGlProgram(gl, vertex, fragmentSource, tag)
  if (!prog)
    return null

  const programs: QuadPrograms = options.variants
    ? variantPrograms(gl, vertex, tag, options.variants, prog)
    : { pick: () => prog, dispose: () => prog.dispose() }
  const quad    = createFullscreenQuad(gl)
  const env     = options.envUrl ? loadImageTexture(gl, options.envUrl) : null
  const checker = options.checkerboard && !options.variants ? createCheckerboard(gl, fragmentSource, tag) : null

  // The pre-march of the program a frame draws, built when a frame first asks for it.
  const marchers  = new Map<string, Premarch>()
  const marcherOf = (frame: FrameUniforms): Premarch | null => {
    if (!options.premarch)
      return null

    const key   = options.variants ? options.variants.pick(frame).now : ''
    const known = marchers.get(key)
    const made  = known ?? createPremarch(gl, options.variants ? options.variants.source(options.variants.build, key) : fragmentSource, `${tag} ${key}`.trim())
    marchers.delete(key)
    marchers.set(key, made)
    for (const [ k, old ] of marchers) {
      if (marchers.size <= KEPT_VARIANTS)
        break
      old.dispose()
      marchers.delete(k)
    }
    return made
  }

  return {
    draw (frame, target) {
      // What a program of this quad reads besides the frame.
      const inputs = (program: GlProgram) => {
        if (env) {
          gl.activeTexture(gl.TEXTURE0)
          gl.bindTexture(gl.TEXTURE_2D, env.tex)
          program.uniform1i('uEnv', 0)
        }
        program.uniform1f('uEnvLoaded', env?.loaded() ? 1 : 0)
        program.uniform1f('uEncode', target.encoded ? 1 : 0)
      }
      if (checker?.draw(frame, target, inputs))
        return

      const seeded = frame.premarch ? marcherOf(frame)?.seed(frame, target, inputs) : null

      target.bind()

      const program = seeded ?? programs.pick(frame)
      program.use()
      inputs(program)
      program.frame(frame, target.width, target.height)
      quad.draw()
    },

    ready: () => !env || env.loaded(),

    dispose () {
      quad.dispose()
      checker?.dispose()
      marchers.forEach(m => m.dispose())
      programs.dispose()
      env?.dispose()
    },
  }
}
