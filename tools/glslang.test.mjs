import { describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { assemble, locate, parseDiagnostics, placeLines } from './glslang'


const glslang = Bun.which(process.env.GLSLANG ?? 'glslangValidator') !== null

describe('parseDiagnostics', () => {
  test('reads the line of each error and drops the count and the warnings', () => {
    const out = [
      'WARNING: 0:2: \'x\' : unused',
      'ERROR: 0:4: \'foo\' : undeclared identifier ',
      'ERROR: 0:9: \'\' : syntax error',
      'ERROR: 2 compilation errors.  No code generated.',
      '',
    ].join('\n')
    expect(parseDiagnostics(out, 1)).toEqual([
      { line: 4, message: '\'foo\' : undeclared identifier' },
      { line: 9, message: '\'\' : syntax error' },
    ])
  })

  test('a failure without a line is reported at line 0, never as success', () => {
    expect(parseDiagnostics('glslangValidator: Error: can\'t read input file', 1)).toEqual([
      { line: 0, message: 'glslangValidator: Error: can\'t read input file' },
    ])
    expect(parseDiagnostics('', 3)).toEqual([{ line: 0, message: 'glslangValidator exited 3 without a diagnostic' }])
    expect(parseDiagnostics('', 0)).toEqual([])
  })
})

describe('assemble', () => {
  test('an ES 1.00 program gets its version line; an ES 3.00 program keeps its own', () => {
    expect(assemble('precision mediump float;\nvoid main () { gl_FragColor = vec4(1.0); }')).toEqual({
      text:  '#version 100\nprecision mediump float;\nvoid main () { gl_FragColor = vec4(1.0); }',
      stage: 'frag',
    })
    expect(assemble('#version 300 es\nvoid main () { gl_Position = vec4(0.0); }').stage).toBe('vert')
  })

  test('a gl_Position in a comment does not make a fragment a vertex stage', () => {
    expect(assemble('// writes gl_Position = later\nvoid main () {}').stage).toBe('frag')
  })
})

describe('placeLines', () => {
  const index = new Map([
    [ 'float a = 1.0;', [{ file: 'src/b.ts', line: 3 }, { file: 'src/a.ts', line: 10 }]],
    [ 'return a;', [{ file: 'src/a.ts', line: 11 }]],
    [ '}', [{ file: 'src/a.ts', line: 12 }, { file: 'src/a.ts', line: 30 }]],
  ])

  test('a line takes the first place after the previous match in the same file', () => {
    const lines = placeLines('float a = 1.0;\nreturn a;\n}', 'src/a.ts', index)
    expect(lines).toEqual([{ file: 'src/a.ts', line: 10 }, { file: 'src/a.ts', line: 11 }, { file: 'src/a.ts', line: 12 }])
  })

  test('a line the source does not hold is null, and a repeated line is found in order', () => {
    const lines = placeLines('#define X 1\nfloat a = 1.0;\n\n}\n}', 'src/a.ts', index)
    expect(lines.map(p => p && `${p.file}:${p.line}`)).toEqual([ null, 'src/a.ts:10', null, 'src/a.ts:12', 'src/a.ts:30' ])
  })
})

describe('locate', () => {
  const lines = [{ file: 'src/a.ts', line: 10 }, null, { file: 'src/a.ts', line: 12 }]

  test('an error on a mapped line gives its place; on an unmapped one, the nearest mapped line before it', () => {
    expect(locate(lines, 3, 'src/a.ts')).toBe('src/a.ts:12')
    expect(locate(lines, 2, 'src/a.ts')).toBe('src/a.ts:10 (near line 2 of the assembled text)')
    expect(locate([ null ], 1, 'src/a.ts')).toBe('src/a.ts:? (line 1 of the assembled text)')
  })
})

describe('the validator on a broken program', () => {
  test.skipIf(!glslang)('an undeclared identifier is an error at the line it is on', async () => {
    const dir  = mkdtempSync(path.join(os.tmpdir(), 'wjh-glslang-test-'))
    const text = assemble('precision mediump float;\nvoid main () {\n  gl_FragColor = vec4(missing);\n}').text
    try {
      await Bun.write(path.join(dir, 'broken.frag'), text)

      const proc  = Bun.spawn([ process.env.GLSLANG ?? 'glslangValidator', '-S', 'frag', path.join(dir, 'broken.frag') ], { stdout: 'pipe', stderr: 'pipe' })
      const out   = `${await new Response(proc.stdout).text()}\n${await new Response(proc.stderr).text()}`
      const found = parseDiagnostics(out, await proc.exited)
      expect(found.map(d => d.line)).toEqual([ 4 ])
      expect(found[0].message).toContain('missing')
      // No source text at all: the line is reported as unmapped, with its line in the assembled text.
      expect(locate(placeLines(text, 'src/none.ts', new Map()), 4, 'src/none.ts')).toBe('src/none.ts:? (line 4 of the assembled text)')
    }
    finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
