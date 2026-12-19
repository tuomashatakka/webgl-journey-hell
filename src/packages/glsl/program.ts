// A shader program, assembled: the one place a journey's GLSL gets its dialect
// header, its defines, its uniforms and its pieces in order.
//
//   program({ dialect: '300', stage: 'fragment', defines: [ [ 'RM_STEPS', 88 ] ], chunks: [ SCENE ] })
//
// The output is, in order: `#version 300 es` (a '300' program only, and always
// the first line), the defines, the precision, the uniforms, every chunk (dependencies first,
// each id once, depth first, in the order given) and `main`. A '300' program
// passes through `es300` (𐕣/glsl/dialect), so its chunks may be written in
// ES 1.00 (`gl_FragColor`, `varying`, `texture2D`) or in 3.00; a '100' program
// is emitted as it is and must not pull a '300' chunk.

import { es300 } from './dialect'
import type { Chunk } from './chunk'


const COMMENT = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g

// A definition at the top level of the file (outside every brace and every
// #if: a function defined once in each branch of an #ifdef is one function).
const SCAN       = /^[ \t]*#[ \t]*(if|ifdef|ifndef|endif)\b|[{}]|^[ \t]*(?:highp |mediump |lowp )?(\w+)[ \t]+(\w+)[ \t]*\(([^)]*)\)[ \t]*\{/gm
const NOT_A_TYPE = new Set([ 'else', 'return', 'if', 'for', 'while', 'switch', 'case', 'do' ])

const QUALIFIER = new Set([ 'in', 'out', 'inout', 'const', 'highp', 'mediump', 'lowp' ])


/**
 * A define: its name, and its value where it has one. A float is spelled as
 * a string ('90.0'), because the number 90.0 prints as 90.
 */
export type Define = readonly [ name: string, value?: string | number ]

export interface ProgramSpec {
  dialect: '100' | '300';
  stage:   'vertex' | 'fragment';

  /** Ordered, emitted after `#version`. */
  defines?: readonly Define[];

  /** Precision for float and int, emitted after the defines and before any declaration: a fragment stage has no default for float. */
  precision?: 'highp' | 'mediump';

  /** A `uniformBlock(...)`'s declarations. */
  uniforms?: { readonly glsl: string };
  chunks:    readonly Chunk[];

  /** Appended after the chunks. */
  main?: string;
}

/** Each define as a line of its own, led by the newline: `\n#define K V`. */
function defineLines (defines: readonly Define[]): string {
  return defines.map(([ name, value ]) => value === undefined ? `\n#define ${name}` : `\n#define ${name} ${value}`).join('')
}

/** The chunks and everything they need, dependencies first, each id once. Throws on a cycle or on two chunks that share an id and differ. */
function resolve (chunks: readonly Chunk[]): Chunk[] {
  const seen  = new Map<string, Chunk>()
  const order = [] as Chunk[]
  const stack = [] as string[]

  const visit = (c: Chunk): void => {
    if (stack.includes(c.id))
      throw new Error(`glsl chunk cycle: ${[ ...stack, c.id ].join(' > ')}`)

    const known = seen.get(c.id)
    if (known) {
      if (known.source !== c.source)
        throw new Error(`glsl chunk '${c.id}' is two different sources`)
      return
    }
    stack.push(c.id)
    c.deps.forEach(visit)
    stack.pop()
    seen.set(c.id, c)
    order.push(c)
  }
  chunks.forEach(visit)
  return order
}

export function program (spec: ProgramSpec): string {
  const ordered = resolve(spec.chunks)
  if (spec.dialect === '100') {
    const bad = ordered.find(c => c.dialect === '300')
    if (bad)
      throw new Error(`glsl chunk '${bad.id}' is ES 3.00 and cannot go in an ES 1.00 program`)
  }

  const defines   = defineLines(spec.defines ?? [])
  const precision = spec.precision ? `precision ${spec.precision} float;\nprecision ${spec.precision} int;\n` : ''
  const body      = `${spec.uniforms ? `${spec.uniforms.glsl}\n` : ''}${ordered.map(c => c.source).join('')}${spec.main ?? ''}`
  const text      = `${defines}${defines ? '\n' : ''}${precision}${body}`
  checkStage(text, spec.stage)
  duplicateFunctions(text)
  return spec.dialect === '300' ? es300(text) : text
}

/** The same program under each rung of a ladder of defines, heaviest first: the quality variants of one source. */
export function builds (base: Omit<ProgramSpec, 'defines'>, ladder: readonly (readonly Define[])[]): string[] {
  return ladder.map(defines => program({ ...base, defines }))
}


/**
 * A built program with more defines: the variant of one source. They go after
 * its `#version` line (the first thing a '300' program says), and win over
 * a `#ifndef` default the source gave the same name.
 */
export function withDefines (source: string, defines: readonly Define[]): string {
  const at = source.startsWith('#version') ? source.indexOf('\n') : 0
  return `${source.slice(0, at)}${defineLines(defines)}\n${source.slice(at).replace(/^\n/, '')}`
}

function checkStage (text: string, stage: ProgramSpec['stage']): void {
  const vertex = (/\bgl_Position\s*=/).test(text.replace(COMMENT, ' '))
  if (vertex !== (stage === 'vertex'))
    throw new Error(`glsl program is a ${stage} stage and ${vertex ? 'writes' : 'never writes'} gl_Position`)
}

// A definition at the top level of the file (outside every brace and every
/** Throws when one signature (name and parameter types) is defined twice. */
function duplicateFunctions (text: string): void {
  const defined = new Set<string>()
  let depth = 0
  let cond  = 0
  for (const m of text.replace(COMMENT, c => c.replace(/[^\n]/g, ' ')).matchAll(SCAN))
    if (m[1])
      cond += m[1] === 'endif' ? -1 : 1
    else if (m[2] === undefined)
      depth += m[0] === '{' ? 1 : -1
    else {
      if (depth === 0 && cond === 0 && !NOT_A_TYPE.has(m[2])) {
        const key = `${m[3]}(${parameterTypes(m[4])})`
        if (defined.has(key))
          throw new Error(`glsl function ${key} is defined twice`)
        defined.add(key)
      }
      depth += 1
    }
}


function parameterTypes (list: string): string {
  return list.split(',').map(p => p.trim().replace(/\[[^\]]*\]/g, '')
    .split(/\s+/)
    .filter(t => !QUALIFIER.has(t))
    .slice(0, -1)
    .join(' '))
    .join(',')
}
