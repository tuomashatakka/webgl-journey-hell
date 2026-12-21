// The per-frame inputs every renderer receives, and the one place that knows
// how to upload an arbitrary uniform map.


/**
 * Extra per-frame uniforms, keyed by GLSL name. The value's length picks the
 * setter, so the same map covers scalars, vectors and vec4 arrays:
 *   number            -> uniform1f
 *   number[] len 2..4 -> uniform2f / uniform3f / uniform4f
 *   number[] len > 4  -> uniform4fv (length must be a multiple of 4)
 * Unknown names are ignored, so a shader may consume any subset.
 */
export type CustomUniforms = Record<string, number | number[]>

/**
 * How much a renderer may spend, decided by 𐕣/quality. Renderers read what
 * they can use and ignore the rest: a raymarch keys its step budget off
 * `heavy`, a rasterizer its MSAA and bloom depth off `tier`.
 */
export interface QualityHints {

  /** 0 low (phones), 1 medium, 2 high. */
  tier: 0 | 1 | 2;

  /** MSAA samples a geometry journey should ask for (clamped to the device's). */
  msaa: number;

  /** Bloom mip levels a post chain should build. */
  bloomLevels: number;

  /** Edge of a shadow map, in texels: a 2048² depth texture rendered every frame is a desktop's. */
  shadowMap: number;

  /** Edge one Δ material layer is uploaded at (𐕣/delta/gl): half the strip's on a phone. */
  materialSize: number;

  /** Parallax occlusion steps on the close surfaces (loop-line); a phone draws them flat. */
  parallax: boolean;

  /** Scenic-route's rear view is drawn every this many live frames (1: every frame). Pinned frames always draw it. */
  mirrorEvery: number;

  /** Share of the leaves a tree is drawn with, 0..1; what is left is drawn larger. */
  foliage: number;
}

/**
 * One frame's inputs, the same for every renderer and every path: the live
 * frame, a frozen `?t=` frame and the bare harness all fill every field, so no
 * renderer keeps a default of its own.
 */
export interface FrameIn<V = unknown> {
  time:    number;
  pointer: { x: number; y: number };

  /** 1.0 enables heavyEffects-gated branches (dispersion, deep marches); 0.0 keeps them cheap. */
  heavy: number;

  /**
   * 0..1, the quality ladder below the resolution floor (𐕣/quality/governor):
   * 1 is everything, lower spends less on step budgets, shadows, reflections
   * and volumetrics. Uploaded as `uLod`. 1 under `?t=` unless `?lod=` says.
   */
  lod: number;

  /**
   * The quality ladder's rung below the resolution floor (𐕣/quality/governor):
   * a raymarch that opted in marks half the pixels this frame and moves the
   * rest from the last (𐕣/gl/checkerboard). Never on a pinned frame.
   */
  checkerboard: boolean;

  /**
   * A raymarch that opted in starts each primary ray from a coarse pass's seed
   * (𐕣/gl/premarch). Off on a pinned frame unless `?premarch=1` holds it on.
   */
  premarch?: boolean;

  /** Simulation-driven uniforms; see CustomUniforms for the size dispatch. */
  custom?: CustomUniforms;

  /**
   * The simulation's typed view of this instant (`JourneySimulation.state`):
   * what a renderer's TypeScript reads, where `custom` is what the shader gets.
   * Valid for the draw: read it, do not keep it. Undefined for a journey with no simulation.
   */
  state: V;

  /**
   * The time is held (`?t=`, the harness and every tool): a renderer that
   * reuses work across live frames (scenic-route's mirror) draws it in full.
   */
  pinned: boolean;

  /**
   * What the device can afford this frame (𐕣/quality). A frozen `?t=` frame
   * uses tier 2 unless `?tier=` says otherwise, so it is the same on every machine.
   */
  quality: QualityHints;
}

/** What a full-screen program reads of a frame (`GlProgram.frame`). */
export type ProgramFrame = Pick<FrameIn, 'time' | 'pointer' | 'heavy' | 'lod' | 'custom'>

/** Resolves a uniform location by name; null when the shader has none. */
export type UniformLocator = (name: string) => WebGLUniformLocation | null

/**
 * Upload a CustomUniforms map. `scratch` holds one reusable Float32Array per
 * array length, so a vec4[] uniform costs no allocation per frame.
 */
export function uploadCustomUniforms (
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  locate: UniformLocator,
  custom: CustomUniforms | undefined,
  scratch: Map<number, Float32Array>,
): void {
  if (!custom)
    return
  for (const name in custom) {
    const loc = locate(name)
    if (!loc)
      continue

    const value = custom[name]
    if (typeof value === 'number')
      gl.uniform1f(loc, value)
    else if (value.length === 2)
      gl.uniform2f(loc, value[0], value[1])
    else if (value.length === 3)
      gl.uniform3f(loc, value[0], value[1], value[2])
    else if (value.length === 4)
      gl.uniform4f(loc, value[0], value[1], value[2], value[3])
    else {
      let buf = scratch.get(value.length)
      if (!buf) {
        buf = new Float32Array(value.length)
        scratch.set(value.length, buf)
      }
      buf.set(value)
      gl.uniform4fv(loc, buf)
    }
  }
}
