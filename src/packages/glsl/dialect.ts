// GLSL ES 1.00 to 3.00, by text. Every journey has one context, WebGL 2, which
// compiles both dialects, so a journey's shaders may stay 1.00 until someone has
// a reason to move them; this is the mechanical part of moving one. It renames
// what ES 3.00 renamed and drops what it made core. Anything that is not a
// rename (a reserved word used as an identifier, say) is left for the compiler
// to name.

const VERSION = '#version 300 es'

/** The extensions ES 3.00 has folded into the language. */
const CORE_EXTENSION = /^[ \t]*#extension[ \t]+GL_(OES_standard_derivatives|EXT_shader_texture_lod|EXT_frag_depth|EXT_draw_buffers)[^\n]*\n?/gm

const FLOAT_PRECISION = /^[ \t]*precision[ \t]+(?:lowp|mediump|highp)[ \t]+float[ \t]*;[ \t]*\n?/m

/** Convert one ES 1.00 vertex or fragment source to ES 3.00; a 3.00 source is returned as it is. */
export function es300 (source: string): string {
  if (source.trimStart().startsWith(VERSION))
    return source

  const vertex = (/\bgl_Position\b/).test(source)
  let out      = source
    .replace(CORE_EXTENSION, '')
    .replace(/\btexture2DLod(?:EXT)?\s*\(/g, 'textureLod(')
    .replace(/\btexture2DGradEXT\s*\(/g, 'textureGrad(')
    .replace(/\btexture2DProj\s*\(/g, 'textureProj(')
    .replace(/\btexture(?:2D|Cube)\s*\(/g, 'texture(')
    .replace(/\battribute\b/g, 'in')
    .replace(/\bvarying\b/g, vertex ? 'out' : 'in')
    .replace(/\bgl_FragData\s*\[\s*0\s*\]/g, 'fragColor')
    .replace(/\bgl_FragColor\b/g, 'fragColor')

  if (!vertex && (/\bfragColor\b/).test(out) && !(/\bout\s+(?:\w+\s+)?vec4\s+fragColor\b/).test(out)) {
    const declare = 'out vec4 fragColor;\n'
    out           = FLOAT_PRECISION.test(out)
      ? out.replace(FLOAT_PRECISION, m => m.endsWith('\n') ? `${m}${declare}` : `${m}\n${declare}`)
      : `precision highp float;\n${declare}${out}`
  }
  return `${VERSION}\n${out.trimStart()}`
}
