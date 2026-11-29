import { CONFIG } from '𑁦/config/config'

/**
 * Create the journey's context: always WebGL 2, which compiles GLSL ES 1.00 and
 * 3.00 alike. `preserveDrawingBuffer` is the caller's to decide: a screenshot
 * driver needs it, and it costs a copy per frame, so it is never part of the
 * defaults.
 */
export function createContext (
  canvas: HTMLCanvasElement,
  attributes: WebGLContextAttributes = {},
): WebGL2RenderingContext | null {
  const gl = canvas.getContext('webgl2', { ...CONFIG.gl.contextAttributes, ...attributes })
  // Asking for it is what lets the driver compile a renderer's programs side by
  // side (./program's createProgramSet hands them all over before waiting).
  gl?.getExtension('KHR_parallel_shader_compile')
  return gl
}
