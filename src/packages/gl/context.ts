import { CONFIG } from '𑁦/config/config'


/** Contexts the browser would only make without its performance caveat: software GL. */
const software = new WeakSet<WebGL2RenderingContext>()

/** The context was made without the performance caveat check, because that check failed: it is a software rasterizer. */
export function isSoftwareContext (gl: WebGL2RenderingContext): boolean {
  return software.has(gl)
}

/**
 * Create the journey's context: always WebGL 2, which compiles GLSL ES 1.00 and
 * 3.00 alike. `preserveDrawingBuffer` is the caller's to decide: a screenshot
 * driver needs it, and it costs a copy per frame, so it is never part of the
 * defaults.
 *
 * The context is asked for first with `failIfMajorPerformanceCaveat`, which a
 * browser answers with null where all it has is software GL (SwiftShader,
 * llvmpipe, Microsoft's Basic Render Driver), whatever the GPU's name told us.
 * Then it is made again without, so the page still runs, and the context
 * is marked (`isSoftwareContext`) for the engine to take the device for tier 0.
 */
export function createContext (
  canvas: HTMLCanvasElement,
  attributes: WebGLContextAttributes = {},
): WebGL2RenderingContext | null {
  const wanted = { ...CONFIG.gl.contextAttributes, ...attributes }

  let gl = canvas.getContext('webgl2', { ...wanted, failIfMajorPerformanceCaveat: true })
  if (!gl) {
    gl = canvas.getContext('webgl2', { ...wanted, failIfMajorPerformanceCaveat: false })
    if (gl)
      software.add(gl)
  }

  // Asking for it is what lets the driver compile a renderer's programs side by
  // side (./program's createProgramSet hands them all over before waiting).
  gl?.getExtension('KHR_parallel_shader_compile')
  return gl
}
