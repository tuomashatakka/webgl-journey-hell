// ?def.NAME=value rewrites a fragment source (tools/harness/defines.ts).

import { describe, expect, test } from 'bun:test'
import { applyDefines, definesOf } from './defines.ts'


describe('applyDefines', () => {
  test('inserts a define after the #version line of an ES 3.00 source', () => {
    const src = '#version 300 es\nprecision highp float;\nvoid main() {}\n'
    expect(applyDefines(src, { STEPS: '32' })).toBe('#version 300 es\n#define STEPS 32\nprecision highp float;\nvoid main() {}\n')
  })

  test('inserts at the top of an ES 1.00 source, which has no version line', () => {
    const src = 'precision highp float;\nvoid main() {}\n'
    expect(applyDefines(src, { STEPS: '32' })).toBe('#define STEPS 32\nprecision highp float;\nvoid main() {}\n')
  })

  test('replaces a define the source already declares, rather than redefining it', () => {
    const src = '#version 300 es\n#define STEPS 64\nvoid main() { int n = STEPS; }\n'
    const out = applyDefines(src, { STEPS: '16' })
    expect(out).toBe('#version 300 es\n#define STEPS 16\nvoid main() { int n = STEPS; }\n')
    expect(out.match(/#define STEPS/g)).toHaveLength(1)
  })

  test('does not match a define whose name only begins with the same letters', () => {
    const src = '#version 300 es\n#define STEPSX 9\n'
    expect(applyDefines(src, { STEPS: '16' })).toBe('#version 300 es\n#define STEPS 16\n#define STEPSX 9\n')
  })

  test('an empty value is a flag', () => {
    expect(applyDefines('#version 300 es\n', { DEBUG: '' })).toBe('#version 300 es\n#define DEBUG\n')
  })
})

describe('definesOf', () => {
  test('reads def.NAME pairs and ignores everything else', () => {
    expect(definesOf('?t=4&def.STEPS=32&u.x=1&def.DEBUG=')).toEqual({ STEPS: '32', DEBUG: '' })
  })
})
