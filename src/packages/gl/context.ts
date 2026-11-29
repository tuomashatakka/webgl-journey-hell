import { CONFIG } from '@wjh/config/config'

// What every GL helper here accepts, and how to tell the two apart.
//
// The shell hands out WebGL 1 contexts to the single-pass shader journeys and
// WebGL 2 to everything that wants texture arrays, MSAA or VAOs, so the shared
// helpers take either and branch only where the APIs actually differ.

export type AnyGl = WebGLRenderingContext | WebGL2RenderingContext

export function isWebGL2 (gl: AnyGl): gl is WebGL2RenderingContext {
  return typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext
}


/**
 * Create a context of the asked-for type. `preserveDrawingBuffer` is the
 * caller's to decide: a screenshot driver needs it, and it costs a copy per
 * frame, so it is never part of the defaults.
 */
export function createContext (
  canvas: HTMLCanvasElement,
  type: 'webgl' | 'webgl2',
  attributes: WebGLContextAttributes = {},
): AnyGl | null {
  const gl = canvas.getContext(type, { ...CONFIG.gl.contextAttributes, ...attributes }) as AnyGl | null
  // Asking for it is what lets the driver compile a renderer's programs side by
  // side (./program's createProgramSet hands them all over before waiting).
  gl?.getExtension('KHR_parallel_shader_compile')
  return gl
}
