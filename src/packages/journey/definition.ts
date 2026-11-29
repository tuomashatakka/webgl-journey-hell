// A journey, declared once.
//
// Each journey exports one definition (src/journeys/<slug>/journey.ts) and
// everything that runs a journey reads it: the page through the shell, the
// broadcast, the bare harness, the tools. What the index and the title card
// need — the title, the accent, the poster, the channel's preview — is its
// `meta` (src/journeys/<slug>/meta.ts), light enough that the index can list
// every journey without loading one, and carried by the definition so it is
// written in exactly one place.

import type { AnyGl } from '@wjh/gl/context'
import { noteGlFailure, takeGlFailure } from '@wjh/gl/program'
import { createShaderQuad } from '@wjh/gl/shaderQuad'
import { detectDevice } from '@wjh/quality/device'
import { readDebugParams } from '@wjh/web/debugParams'
import type { JourneyAudioEngine, JourneyMarks, JourneyRenderer, JourneySimulation } from './types'

/** How to get a context and build the renderer in it. */
export interface RendererSpec {
  context: 'webgl' | 'webgl2';

  /** Merged over the base attributes (no depth, no antialias, opaque). */
  attributes?: WebGLContextAttributes;

  /**
   * Built once per mount, after the context exists and before the first
   * resize. Null means "it could not be built": the shell leaves the canvas
   * blank rather than throwing, exactly as a failed compile always has.
   */
  create(gl: AnyGl, canvas: HTMLCanvasElement): JourneyRenderer | null;
}

export interface ShaderRendererOptions {

  /** Optional equirectangular environment map URL (sampled as `uEnv`). */
  envMapUrl?: string;

  /**
   * Lighter builds of the same shader, heaviest first. Each is tried until one
   * links; if none does, the failure screen names every build and the GPU.
   */
  lite?: readonly string[];

  /**
   * Where in `lite` a phone starts. A phone compiler handed a big program can
   * take long enough that the browser resets the GPU, and then nothing after
   * it links either; so a phone starts where it is known to be safe.
   */
  mobileFrom?: number;

  /**
   * Named builds compiled only on `?diag=1`, to bisect a driver that rejects
   * the shader with no log: each is linked and released, and the failure
   * screen lists which linked and which did not. Nothing is drawn.
   */
  probe?: readonly (readonly [string, string])[];
}

/** What is known about a journey without loading it. */
export interface JourneyMeta {

  /** Route segment and folder name under src/journeys/; keys the catalog. */
  slug:    string;
  title:   string;
  tagline: string;
  tags:    readonly string[];

  /** The chrome's --accent, and the index's tint for the channel. */
  accent: string;

  /** The poster's backdrop where even the poster is missing. */
  gradient: readonly [ string, string ];

  /**
   * A still of the running journey (assets/posters), shown wherever the live
   * channel cannot run. Captured with `tools/shoot-posters.mjs`.
   */
  poster: string;

  /** The index channel: GLSL ES 1.00, self-driving from iTime/iResolution/uPointer alone. */
  preview: string;
}

export interface JourneyDefinition {
  meta: JourneyMeta;

  renderer: RendererSpec;

  /**
   * Per-mount CPU simulation. Instantiated on mount (never shared between
   * mounts, so remounting restarts the physics), stepped once per frame before
   * the draw, and disposed with the GL resources.
   */
  createSimulation?: () => JourneySimulation;

  /**
   * Per-mount audio engine. Built lazily on the first unmute (an AudioContext
   * may only start from a user gesture). Passing this is what renders the mute
   * button — journeys without a soundtrack never touch Web Audio.
   */
  createAudio?: () => JourneyAudioEngine;

  /**
   * Structural position for a journey whose motion is authored in GLSL and has
   * no simulation at all, as a pure function of time.
   */
  marksAt?: (time: number) => JourneyMarks;

  /** Section title for a journey with no simulation, from time. */
  sectionNameAt?: (time: number) => string;
}

/**
 * One GLSL ES 1.00 fragment shader over a full-screen quad — the raymarched
 * path. WebGL 1, because asking for WebGL 2 would change what these shaders
 * compile against for no gain.
 */
export function shaderRenderer (fragment: string, options: ShaderRendererOptions = {}): RendererSpec {
  return {
    context: 'webgl',
    create:  gl => {
      if (options.probe && diagnosing())
        return probeBuilds(gl, options.probe)

      const lite = options.lite ?? []
      if (lite.length === 0)
        return createShaderQuad(gl, fragment, { envUrl: options.envMapUrl })

      // The full build is never a phone's: `mobileFrom` counts in `lite`.
      return firstThatLinks(gl, [ fragment, ...lite ],
                            (source, tag) => createShaderQuad(gl, source, { envUrl: options.envMapUrl, tag }),
                            (options.mobileFrom ?? 0) + 1)
    },
  }
}

function diagnosing (): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).get('diag') === '1'
}

/** Link every probe build and report each; never a renderer. */
function probeBuilds (gl: AnyGl, probe: readonly (readonly [string, string])[]): null {
  const results = probe.map(([ name, source ]) => {
    const quad = createShaderQuad(gl, source, { tag: name })
    quad?.dispose()
    takeGlFailure()
    return `${name} ${quad ? 'OK' : gl.isContextLost() ? 'LOST' : 'FAIL'}`
  })
  noteGlFailure(`diag: ${results.join(' · ')} · ${gpuName(gl)}`)
  return null
}

/**
 * Builds of one renderer, heaviest first, and the one to build here: the first
 * that links, from the first one this device is known to manage. Phones start
 * at `mobileFrom`; anything else at the full build.
 *
 * A build that fails with the context lost has taken this device's GPU down:
 * nothing more can link until the context comes back, and when it does (the
 * engine rebuilds on restore) the chain must start past it, or it loses the
 * context again, forever. Remembered across reloads too, because a browser that
 * loses a context to the same page twice may block WebGL on it.
 */
export function firstThatLinks<T> (
  gl: AnyGl,
  builds: readonly string[],
  make: (source: string, tag: string) => T | null,
  mobileFrom = 0,
): T | null {
  const chain              = startsLite() ? builds.slice(mobileFrom) : builds
  const key                = `wjh.gl.from.${chain.map(b => b.length).join('.')}`
  const failures: string[] = []
  for (let i = recall(key); i < chain.length; i++) {
    const tag   = `build ${i + 1}/${chain.length}`
    const built = make(chain[i], tag)
    if (built)
      return built
    failures.push(takeGlFailure() ?? `${tag} failed`)
    if (gl.isContextLost()) {
      remember(key, i + 1)
      failures.push('context lost')
      break
    }
  }
  noteGlFailure(`${failures.join(' · ')} · ${gpuName(gl)}`)
  return null
}

/**
 * Whether this device starts at the lite builds: a phone or a GPU fit only for
 * tier 0. A frozen `?t=` frame starts at the full build wherever it runs, so the
 * same URL is the same program everywhere; `?tier=0` asks for the lite path.
 */
function startsLite (): boolean {
  const d = readDebugParams()
  if (d.tier !== null)
    return d.tier === 0
  return d.t === null && detectDevice().lite
}

function recall (key: string): number {
  try {
    return Number(localStorage.getItem(key)) || 0
  }
  catch {
    return 0
  }
}

function remember (key: string, from: number): void {
  try {
    localStorage.setItem(key, String(from))
  }
  catch {
    // private mode: the next reload will find out again
  }
}

/** What the GPU calls itself, where the browser will say. */
function gpuName (gl: AnyGl): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  if (gl.isContextLost())
    return 'GPU unknown (context lost)'
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
}

/**
 * Actual triangles: WebGL 2 for vertex arrays, instancing and blitFramebuffer,
 * and a depth buffer, without which a rasterizer draws its rooms in submission
 * order. `antialias` stays off — the scene resolves its own MSAA target, so
 * multisampling the default framebuffer as well would be paid twice.
 */
export function geometryRenderer (create: (gl: WebGL2RenderingContext, canvas: HTMLCanvasElement) => JourneyRenderer | null): RendererSpec {
  return {
    context:    'webgl2',
    attributes: { depth: true },
    create:     (gl, canvas) => create(gl as WebGL2RenderingContext, canvas),
  }
}

/** A hand-built multi-pass renderer on WebGL 2 (raymarch into a target, then post). */
export function passRenderer (create: (gl: WebGL2RenderingContext, canvas: HTMLCanvasElement) => JourneyRenderer | null): RendererSpec {
  return {
    context: 'webgl2',
    create:  (gl, canvas) => create(gl as WebGL2RenderingContext, canvas),
  }
}

/** The same, on WebGL 1, for a pipeline written in GLSL ES 1.00. */
export function passRendererWebGL1 (create: (gl: AnyGl, canvas: HTMLCanvasElement) => JourneyRenderer | null): RendererSpec {
  return { context: 'webgl', create }
}

/** Identity, for inference and for a greppable marker on every journey. */
export function defineJourney (definition: JourneyDefinition): JourneyDefinition {
  return definition
}
