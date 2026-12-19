// How a journey is drawn: one contract for all eleven.
//
// A journey's `render` declares what it needs of the engine's frame and gives a
// `create` that builds a SceneRenderer; the pipeline (./pipeline) owns the rest:
// the scene target the renderer draws into, the journey's effects, the shared
// film (bloom, tone, grade, vignette, grain) steered by its `look`, and the
// output pass that puts the result on the canvas. A renderer never touches the
// default framebuffer.

import { createShaderQuad } from '𐕣/gl/shaderQuad'
import type { QuadVariants } from '𐕣/gl/shaderQuad'
import type { CustomUniforms, FrameUniforms } from '𐕣/gl/uniforms'
import type { SceneRenderer } from '𐕣/gl/scene'
import type { LookSource } from '𐕣/gl/look'
import type { DebugParams } from '𐕣/web/debugParams'

/**
 * A full-screen ES 3.00 fragment pass the pipeline runs over the picture. It
 * gets `in vec2 vUv`, `uScene` (unit 0; the colour so far), `uSceneDepth` (unit
 * 1; the scene's depth, where the journey has any), `iResolution`, `iTime`,
 * `uPointer`, `uHeavy`, `uLod` and the frame's custom uniforms, and writes
 * `out vec4`. Stage 'scene' runs on the HDR scene before the film; 'display'
 * on the film's 8-bit result, after it; 'glass' over the canvas itself, after
 * the output, at the canvas's own size: what is on the glass in front of the
 * picture, sharp however small the governor has made the picture. A glass pass
 * writes premultiplied colour, blended over the canvas, and its `uScene` is the
 * finished picture, for what is seen through it.
 */
export interface EffectSpec<V = unknown> {
  name:     string;
  stage:    'scene' | 'display' | 'glass';
  fragment: string;

  /** Skip the pass on frames where this says no. */
  enabled?: (frame: FrameUniforms<V>) => boolean;

  /** Uniforms of this pass alone, over the frame's own: what only the journey's camera knows. */
  uniforms?: (frame: FrameUniforms<V>, width: number, height: number) => CustomUniforms;
}

export interface RenderSpec<V = unknown> {

  /** Sources of the same program, heaviest first; `create` gets the first that links. */
  builds?: readonly string[];

  /** Where in `builds` a phone starts. */
  mobileFrom?: number;

  /** Named builds linked and released on `?diag=1`, to bisect a driver that rejects the shader. */
  probe?: readonly (readonly [string, string])[];

  /** Half-float scene colour where the device has it (the default); false is 8-bit. */
  hdr?: boolean;

  /** Multisampled scene (the quality tier's samples), resolved before the effects. */
  msaa?: boolean;

  /** A depth buffer in the scene target (and `uSceneDepth` for the effects). */
  depth?: boolean;

  /**
   * The renderer can draw a live frame as a checkerboard (`raymarch`'s option of
   * the same name): the governor may then take that rung, below the resolution
   * floor and before `lod` (𐕣/quality/governor).
   */
  checkerboard?: boolean;

  /** The renderer can start its primary march from a coarse pass's seeds (`raymarch`'s option of the same name). */
  premarch?: boolean;

  /** Builds the renderer; `debug` is the query's debug parameters, handed in by the engine or the harness. */
  create(gl: WebGL2RenderingContext, debug: DebugParams, build?: string, tag?: string): SceneRenderer<V> | null;
  effects?: readonly EffectSpec<V>[];
  look?:    LookSource<V>;
}

/** What a journey says besides how to draw its frame. */
export interface RenderOptions<V = unknown> {

  /** Sources of one program, heaviest first, and where in them a phone starts (`RenderSpec`); `create` is handed the one to build. */
  builds?:     readonly string[];
  mobileFrom?: number;
  hdr?:        boolean;
  msaa?:       boolean;
  depth?:      boolean;
  effects?:    readonly EffectSpec<V>[];
  look?:       LookSource<V>;

  /**
   * A frame may start each primary ray from a coarse pass's seeds (𐕣/gl/premarch):
   * the shader has the hooks of 𐕣/glsl/premarch and `seed` on its primary march.
   * A `raymarch` is given it by the quad; a hand-built renderer calls `createPremarch`.
   */
  premarch?: boolean;
}

export interface RaymarchOptions<V = unknown> extends RenderOptions<V> {

  /** Optional equirectangular environment map URL (sampled as `uEnv`). */
  envMapUrl?: string;

  /** Lighter builds of the same shader, heaviest first. */
  lite?: readonly string[];

  /** Where in `lite` a phone starts (the full build is never a phone's). */
  mobileFrom?: number;

  /** Named builds compiled only on `?diag=1`. */
  probe?: readonly (readonly [string, string])[];

  /**
   * Half the pixels each frame, the rest moved from the last (𐕣/gl/checkerboard),
   * when the governor asks for it: the shader has the three hooks of 𐕣/glsl/checker.
   * A camera that moves smoothly gains most; not with `variants`.
   */
  checkerboard?: boolean;

  /** The shader as several programs, one drawn per frame (𐕣/gl/shaderQuad): `fragment` and each build are the source they are made from. */
  variants?: QuadVariants;
}

/**
 * One fragment shader over a full-screen quad: the raymarched journeys. The
 * shader is GLSL ES 1.00 or 3.00 (the quad's vertex stage follows its first
 * line) and reads what 𐕣/gl/shaderQuad lists.
 */
export function raymarch<V = unknown> (fragment: string, options: RaymarchOptions<V> = {}): RenderSpec<V> {
  const { checkerboard, envMapUrl, lite, mobileFrom, premarch, probe, variants, ...rest } = options
  return {
    ...rest,
    builds:     lite?.length ? [ fragment, ...lite ] : undefined,
    // The full build is never a phone's: `mobileFrom` counts in `lite`.
    mobileFrom: lite?.length ? (mobileFrom ?? 0) + 1 : undefined,
    probe,
    checkerboard,
    premarch,
    create:     (gl, _debug, build = fragment, tag) => variants
      ? createShaderQuad(gl, variants.source(build, variants.first), { envUrl: envMapUrl, tag, premarch, variants: { build, ...variants }})
      : createShaderQuad(gl, build, { envUrl: envMapUrl, tag, checkerboard, premarch }),
  }
}

/** A hand-built renderer: passes of its own, or rasterized geometry, with a depth buffer unless it says not. */
export function scene<V = unknown> (create: RenderSpec<V>['create'], options: RenderOptions<V> = {}): RenderSpec<V> {
  return { depth: true, ...options, create }
}
