import { describe, expect, test } from 'bun:test'
import { chunk } from './chunk'
import { builds, program, withDefines } from './program'
import { uniformBlock, vec3 } from './uniforms'


const HASH  = chunk('t/hash', 'float hash (float p) { return fract(p); }\n')
const NOISE = chunk('t/noise', 'float noise (float p) { return hash(p); }\n', [ HASH ])
const FRAG  = { dialect: '100', stage: 'fragment' }

describe('a chunk', () => {
  test('interpolates as its source', () => {
    expect(`${HASH}`).toBe(HASH.source)
  })
})

describe('a program', () => {
  test('puts each chunk once, dependencies first, depth first', () => {
    const out = program({ ...FRAG, chunks: [ NOISE, HASH, chunk('t/main', 'void main () {}\n', [ HASH, NOISE ]) ]})
    expect(out).toBe(`${HASH}${NOISE}void main () {}\n`)
  })

  test('emits defines after #version, one line each, with or without a value', () => {
    const out = program({ dialect: '300', stage: 'fragment', defines: [[ 'STEPS', 88 ], [ 'DIST', '90.0' ], [ 'LITE' ]], chunks: [ HASH ]})
    expect(out.startsWith('#version 300 es\n#define STEPS 88\n#define DIST 90.0\n#define LITE\n')).toBe(true)
  })

  test('has no header and no leading line in ES 1.00 without defines, and the uniforms and main in place', () => {
    const uniforms = uniformBlock({ uA: vec3() })
    expect(program({ ...FRAG, uniforms, chunks: [ HASH ], main: 'void main () {}' })).toBe(`${uniforms.glsl}\n${HASH}void main () {}`)
  })

  test('converts ES 1.00 sources for a 300 program, and #version stays first', () => {
    const out = program({ dialect: '300', stage: 'fragment', chunks: [ chunk('t/m', 'void main () { gl_FragColor = vec4(1.0); }') ]})
    expect(out.split('\n')[0]).toBe('#version 300 es')
    expect(out).toContain('out vec4 fragColor;')
  })

  test('throws on a cycle', () => {
    const deps = []
    const a    = chunk('t/a', 'float a () { return 1.0; }\n', deps)
    const b    = chunk('t/b', 'float b () { return a(); }\n', [ a ])
    deps.push(b)
    expect(() => program({ ...FRAG, chunks: [ b ]})).toThrow('cycle')
  })

  test('throws on a 300 chunk in an ES 1.00 program, and not in a 300 one', () => {
    const fetch = chunk('t/fetch', 'vec4 f (sampler2D s) { return texelFetch(s, ivec2(0), 0); }\n', [], '300')
    expect(() => program({ ...FRAG, chunks: [ fetch ]})).toThrow('ES 3.00')
    expect(() => program({ dialect: '300', stage: 'fragment', chunks: [ fetch ]})).not.toThrow()
  })

  test('throws on a function defined twice, but not on overloads or on the two branches of an #ifdef', () => {
    const again = chunk('t/again', 'float hash (float q) { return q; }\n')
    expect(() => program({ ...FRAG, chunks: [ HASH, again ]})).toThrow('defined twice')

    const overload = chunk('t/overload', 'float hash (vec2 q) { return q.x; }\n')
    expect(() => program({ ...FRAG, chunks: [ HASH, overload ]})).not.toThrow()

    const branches = chunk('t/branches', '#ifdef LITE\nfloat k () { return 1.0; }\n#else\nfloat k () { return 2.0; }\n#endif\n')
    expect(() => program({ ...FRAG, chunks: [ branches ]})).not.toThrow()
  })

  test('throws on two chunks with one id and two sources', () => {
    expect(() => program({ ...FRAG, chunks: [ HASH, chunk('t/hash', 'float other () { return 0.0; }\n') ]})).toThrow('two different')
  })

  test('throws when the stage does not match what the source writes', () => {
    expect(() => program({ dialect: '100', stage: 'vertex', chunks: [ HASH ]})).toThrow('gl_Position')
  })
})

describe('builds', () => {
  test('is the same program under each rung of a ladder', () => {
    const out = builds({ dialect: '300', stage: 'fragment', chunks: [ HASH ]}, [[], [[ 'LITE' ]], [[ 'LITE' ], [ 'PLAIN' ]]])
    expect(out.map(s => s.split('\n').filter(l => l.startsWith('#define')))).toEqual([[], [ '#define LITE' ], [ '#define LITE', '#define PLAIN' ]])
  })
})

describe('withDefines', () => {
  test('puts defines after the #version line, ahead of the source', () => {
    const out = withDefines('#version 300 es\n#ifndef K\n#define K 1\n#endif\nvoid main () {}\n', [[ 'K', 7 ], [ 'LITE' ]])
    expect(out).toBe('#version 300 es\n#define K 7\n#define LITE\n#ifndef K\n#define K 1\n#endif\nvoid main () {}\n')
  })

  test('leaves a source without a version as it is, after the defines', () => {
    expect(withDefines('void main () {}\n', [[ 'K', 7 ]]).endsWith('#define K 7\nvoid main () {}\n')).toBe(true)
  })
})
