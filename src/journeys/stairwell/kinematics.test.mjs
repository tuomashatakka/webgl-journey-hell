import { createRun } from '𑁦/journey/run'
import { labelText } from '𑁦/journey/label'
import { describe, expect, test } from 'bun:test'
import {
  LOOP_COUNT,
  LOOP_LENGTH,
  PURGATORY_LENGTH,
  PURGATORY_START,
  STAIRWELL_SECTIONS,
  assertStairwellRoute,
  createStairwellSimulation,
  STAIRWELL_TIMELINE,
  eventFor,
  getStairwellState,
  getWalkSpeed,
} from './kinematics'


describe('stairwell route', () => {
  test('is one contiguous 500-unit anthology', () => {
    expect(assertStairwellRoute()).toEqual([])
    expect(STAIRWELL_SECTIONS).toHaveLength(6)
    expect(STAIRWELL_SECTIONS.at(-1)?.end).toBe(LOOP_LENGTH)
  })

  test('selects every section at its exact boundary', () => {
    for (const section of STAIRWELL_SECTIONS) {
      const state = getStairwellState(section.start)
      expect(state.section.id).toBe(section.id)
      expect(state.sectionProgress).toBe(0)
    }
  })

  test('peaks the seam at every handover, the same from either side', () => {
    for (const section of STAIRWELL_SECTIONS) {
      const before = getStairwellState(section.end - 1e-6)
      const after  = getStairwellState(section.end + 1e-6)
      expect(before.seam).toBeGreaterThan(0.999)
      expect(after.seam).toBeGreaterThan(0.999)
      // Outside the tunnel the walls are someone else's problem.
      expect(getStairwellState(section.start + (section.end - section.start) / 2).seam).toBe(0)
    }
  })

  test('names the act through each far portal', () => {
    expect(getStairwellState(20).nextSection).toBe(1)
    expect(getStairwellState(480).nextSection).toBe(0)
    // The fourth shear horizon opens on the residue, not the spillway.
    expect(getStairwellState(1980).nextSection).toBe(6)
    expect(getStairwellState(PURGATORY_START + 10).prevSection).toBe(5)
    expect(getStairwellState(PURGATORY_START + PURGATORY_LENGTH + 10).prevSection).toBe(6)
    // ...and the act beyond the next one's far wall, framed in its bore.
    expect(getStairwellState(20).farSection).toBe(2)
    expect(getStairwellState(400).farSection).toBe(0)
    expect(getStairwellState(480).farSection).toBe(1)
    expect(getStairwellState(1900).farSection).toBe(6)
    expect(getStairwellState(PURGATORY_START + 10).farSection).toBe(6)
  })

  test('the pace is continuous across every switch of act', () => {
    for (const s of STAIRWELL_SECTIONS)
      for (const loop of [ 0, 1, 2, 3 ]) {
        const z = loop * LOOP_LENGTH + s.start
        if (z === 0)
          continue
        expect(Math.abs(getWalkSpeed(z + 0.001) - getWalkSpeed(z - 0.001))).toBeLessThan(0.01)
      }
  })

  test('returns to the same section with stronger rupture', () => {
    const positions = [ 20, 520, 1020, 1520 ].map(getStairwellState)
    expect(positions.map(state => state.section.id)).toEqual([ 0, 0, 0, 0 ])
    expect(positions.map(state => state.rupture)).toEqual([ 0, 1 / 3, 2 / 3, 1 ])
  })

  // The point of the eased decay counter: the reset has to be a slide, not a
  // step, or the traversal boundary reads as a cut.
  test('carries decay continuously across every loop boundary', () => {
    for (let loop = 1; loop < LOOP_COUNT; loop++) {
      const before = getStairwellState(loop * LOOP_LENGTH - 0.01).decay
      const after  = getStairwellState(loop * LOOP_LENGTH + 0.01).decay
      expect(Math.abs(after - before)).toBeLessThan(0.01)
      expect(before).toBeCloseTo(loop, 2)
    }
  })

  test('enters the authored finale only in the fourth shear horizon', () => {
    expect(getStairwellState(1490).finale).toBe(0)
    expect(getStairwellState(1915).finale).toBeGreaterThan(0)
  })
})

describe('stairwell purgatory', () => {
  test('bleeds into every traversal before it is somewhere you are', () => {
    const bleed = [ 20, 520, 1020, 1520 ].map(z => getStairwellState(z).purgatory)

    expect(bleed[0]).toBe(0)
    for (let i = 1; i < bleed.length; i++)
      expect(bleed[i]).toBeGreaterThan(bleed[i - 1])

    // Two thirds gone by the last traversal, and none of it is the terminal act.
    expect(bleed.at(-1)).toBeGreaterThan(0.5)
    expect(bleed.at(-1)).toBeLessThan(0.8)
    expect([ 20, 520, 1020, 1520 ].every(z => !getStairwellState(z).inPurgatory)).toBe(true)
  })

  test('takes hold at the end of the fourth traversal and never lets go', () => {
    expect(getStairwellState(PURGATORY_START - 1).inPurgatory).toBe(false)
    expect(getStairwellState(PURGATORY_START).inPurgatory).toBe(true)
    expect(getStairwellState(PURGATORY_START + 500).inPurgatory).toBe(true)
    expect(getStairwellState(PURGATORY_START + 200).purgatory).toBeCloseTo(1, 3)
  })

  test('crosses the seam continuously in both depth and pace', () => {
    const before = getStairwellState(PURGATORY_START - 0.01)
    const after  = getStairwellState(PURGATORY_START + 0.01)

    expect(Math.abs(after.purgatory - before.purgatory)).toBeLessThan(0.01)
    expect(Math.abs(after.finale - before.finale)).toBeLessThan(0.01)
    expect(Math.abs(getWalkSpeed(PURGATORY_START + 0.01) - getWalkSpeed(PURGATORY_START - 0.01)))
      .toBeLessThan(0.02)
  })

  test('counts circuits rather than terminating', () => {
    const lapAt = z => getStairwellState(z).purgatoryLap
    expect(lapAt(PURGATORY_START)).toBe(0)
    expect(lapAt(PURGATORY_START + PURGATORY_LENGTH)).toBe(1)
    expect(lapAt(PURGATORY_START + PURGATORY_LENGTH * 5)).toBe(5)
    expect(eventFor(getStairwellState(PURGATORY_START + PURGATORY_LENGTH)))
      .toEqual({ title: 'PURGATORY · ∞02', lap: LOOP_COUNT + 1 })
  })

  test('walk speed stays finite and positive for the whole route', () => {
    for (let z = 0; z < PURGATORY_START + PURGATORY_LENGTH * 3; z += 0.25) {
      const speed = getWalkSpeed(z)
      expect(Number.isFinite(speed)).toBe(true)
      expect(speed).toBeGreaterThan(0)
    }
  })
})

describe('stairwell simulation', () => {
  test('walks past the fourth traversal and keeps walking', () => {
    const simulation = createStairwellSimulation()
    for (let i = 0; i < 100_000; i++)
      simulation.step(1 / 30, i / 30)

    const uniforms = simulation.uniforms()
    expect(uniforms.uPlayerZ).toBeGreaterThan(PURGATORY_START)
    expect(uniforms.uPurgatory).toBeCloseTo(1, 3)
    expect(uniforms.uSection).toBe(6)

    const before = uniforms.uPlayerZ
    simulation.step(10, 10_000)
    expect(simulation.uniforms().uPlayerZ).toBeGreaterThan(before)
  })

  test('the residue is the one act the route does not leave', () => {
    const run = createRun({ createSimulation: createStairwellSimulation, timeline: STAIRWELL_TIMELINE })
    expect(run.marks(0)).toEqual({ loop: 0, section: 0, sectionCount: 7, progress: 0, terminal: false, signalAge: 0 })

    for (let i = 0; i < 100_000; i++)
      run.step(1 / 30, i / 30)

    const marks = run.marks(0)
    expect(marks).toMatchObject({ loop: LOOP_COUNT, section: 6, sectionCount: 7, terminal: true })
    expect(marks.signalAge).toBeGreaterThan(0)
    expect(labelText(run.label(0))).toMatch(/^VII · PURGATORY · ∞\d\d$/)
  })
})
