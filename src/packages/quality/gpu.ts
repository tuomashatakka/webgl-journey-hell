// What the GPU calls itself, and what that says about how much it can do.
//
// The device tier used to be read from the CPU and the browser alone, and the
// CPU is a poor witness for a GPU: an Adreno 610 phone has eight cores and six
// gigabytes and came out mid-tier, with heavy effects and MSAA; an Intel HD 4000
// laptop came out mid-tier and got the full liminal raymarcher. The renderer
// string is the one fact about the GPU a page can have, so it is asked for once,
// on a throwaway canvas, and classified here. Patterns are in CONFIG.quality.gpu.

import { CONFIG } from '@wjh/config/config'


export interface GpuProfile {

  /** The renderer string, as the browser gives it ('' where it will not). */
  name: string;

  /** A software rasterizer (SwiftShader, llvmpipe): everything is expensive. */
  software: boolean;

  /** The highest tier this GPU is fit for; null when the name says nothing. */
  tier: 0 | 1 | 2 | null;
}

/** Classify a renderer string. */
export function classifyGpu (name: string): GpuProfile {
  const { software, low, mid } = CONFIG.quality.gpu
  const is                     = (patterns: readonly string[]) => patterns.some(p => new RegExp(p, 'i').test(name))
  if (is(software))
    return { name, software: true, tier: 0 }
  if (is(low))
    return { name, software: false, tier: 0 }
  if (is(mid))
    return { name, software: false, tier: 1 }
  return { name, software: false, tier: null }
}

/**
 * The renderer string of this browser's WebGL, from a canvas that is thrown
 * away at once (its context is released, so it never counts against the
 * page's context limit for long). '' where WebGL is unavailable.
 */
export function readGpuName (): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    if (!gl)
      return ''

    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '')
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return name
  }
  catch {
    return ''
  }
}
