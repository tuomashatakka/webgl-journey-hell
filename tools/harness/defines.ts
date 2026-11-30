// ?def.NAME=value: `#define NAME value` in every fragment shader the page compiles.
//
// A harness-only hook, so no journey's source changes to try a constant. It
// wraps gl.shaderSource on the two WebGL prototypes, once, and reads the map
// at each call, so a dev reload can change the defines without re-wrapping.
// Only FRAGMENT shaders are touched (the quad's vertex stage and the effects'
// vertex stages keep their source). Every program the page builds after the
// map is set gets it: the journey's main shader, every lite or diag build, the
// scene effects and the film. A define the shader already declares is replaced
// in place (a redefinition is a compile error); one it does not declare is
// inserted after the `#version` line, where it is harmless. An empty map does
// nothing, so a page without ?def. is the page it was.

const KEY = '__wjhDefines'

let installed = false

/** Set the defines for the programs compiled from now on. */
export function setDefines (defines: Record<string, string>): void {
  (globalThis as Record<string, unknown>)[KEY] = defines
  if (Object.keys(defines).length && !installed)
    install()
}

/** The `def.NAME=value` pairs of a query string. */
export function definesOf (search: string | URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [ key, value ] of new URLSearchParams(search))
    if (key.startsWith('def.') && key.length > 4)
      out[key.slice(4)] = value
  return out
}

/** The source with each define applied; pure, so a test can check it. */
export function applyDefines (source: string, defines: Record<string, string>): string {
  let out = source
  for (const [ name, value ] of Object.entries(defines)) {
    const line = value === '' ? `#define ${name}` : `#define ${name} ${value}`
    const own  = new RegExp(`^[ \\t]*#[ \\t]*define[ \\t]+${name}\\b.*$`, 'gm')
    if (own.test(out)) {
      own.lastIndex = 0
      out           = out.replace(own, line)
      continue
    }

    const version = (/^[ \t]*#[ \t]*version[^\n]*\n/m).exec(out)
    const at      = version ? version.index + version[0].length : 0
    out           = `${out.slice(0, at)}${line}\n${out.slice(at)}`
  }
  return out
}

function install (): void {
  installed = true
  for (const proto of [ WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype ]) {
    const original     = proto.shaderSource
    proto.shaderSource = function (this: WebGL2RenderingContext, shader: WebGLShader, source: string): void {
      const defines    = (globalThis as Record<string, unknown>)[KEY] as Record<string, string> | undefined
      const isFragment = this.getShaderParameter(shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER
      original.call(this, shader, defines && isFragment ? applyDefines(source, defines) : source)
    }
  }
}
