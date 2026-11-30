// What a change to each kind of file does to the open journey (dev/classify.ts).

import { describe, expect, test } from 'bun:test'
import { kindOf, kindOfAll } from './classify.ts'


describe('a changed file', () => {
  test('a journey shader, look or GLSL file rebuilds the renderer only', () => {
    expect(kindOf('src/journeys/liminal/shader.ts')).toBe('render')
    expect(kindOf('src/journeys/switchback/look.ts')).toBe('render')
    expect(kindOf('src/journeys/liminal/glsl/shading.ts')).toBe('render')
    expect(kindOf('src/packages/glsl/sdf.ts')).toBe('render')
    expect(kindOf('src/packages/gl/filmPass.ts')).toBe('render')
  })

  test('a journey definition, its simulation or its uniforms re-seeks the run', () => {
    expect(kindOf('src/journeys/liminal/journey.ts')).toBe('full')
    expect(kindOf('src/journeys/liminal/meta.ts')).toBe('full')
    expect(kindOf('src/journeys/natatorium/kinematics.ts')).toBe('full')
    expect(kindOf('src/journeys/liminal/uniforms.ts')).toBe('full')
    // A glsl/ folder holds sources and simulation-adjacent files alike (natatorium's route.ts), so the name decides, not the folder.
    expect(kindOf('src/journeys/skybridges/glsl/route.ts')).toBe('full')
    expect(kindOf('src/packages/journey/run.ts')).toBe('full')
  })

  test('a dev tool file reloads the page, except the core, which is hot-swapped', () => {
    expect(kindOf('tools/harness/dev/panel.ts')).toBe('page')
    expect(kindOf('tools/harness/dev/host.ts')).toBe('page')
    expect(kindOf('tools/harness/dev/core.ts')).toBe('full')
    expect(kindOf('tools/harness/shared.ts')).toBe('full')
  })

  test('a set of changes is the most of any of them', () => {
    expect(kindOfAll([ 'src/journeys/liminal/shader.ts', 'src/journeys/liminal/look.ts' ])).toBe('render')
    expect(kindOfAll([ 'src/journeys/liminal/shader.ts', 'src/journeys/liminal/journey.ts' ])).toBe('full')
    expect(kindOfAll([ 'src/journeys/liminal/shader.ts', 'tools/harness/dev/panel.ts' ])).toBe('page')
    expect(kindOfAll([])).toBe('full')
  })
})
