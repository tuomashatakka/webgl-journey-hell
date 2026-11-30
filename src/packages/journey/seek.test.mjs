import { describe, expect, test } from 'bun:test'
import { CONFIG } from '𑁦/config/config'
import { createSnapshotCache, seekSimulation } from './seek'


/** Records the steps it is given, and can be put back. */
function recorder () {
  const steps = []
  return {
    steps,
    step (dt, time) {
      steps.push([ dt, time ])
    },
    snapshot () {
      return steps.length
    },
    restore (n) {
      steps.length = n
    },
  }
}

describe('seekSimulation', () => {
  test('whole steps on the schedule, then one remainder that lands on t', () => {
    const sim = recorder()
    expect(seekSimulation(sim, 0.1, 0.03)).toBe(4)
    expect(sim.steps.map(s => s[0])).toEqual([ 0.03, 0.03, 0.03, 0.1 - 3 * 0.03 ])
    expect(sim.steps.map(s => s[1])).toEqual([ 0.03, 0.06, 3 * 0.03, 0.1 ])
  })

  test('a t that is a whole number of steps takes no remainder', () => {
    const sim = recorder()
    expect(seekSimulation(sim, 7.5, 1 / 60)).toBe(450)
    expect(sim.steps.at(-1)[1]).toBe(450 / 60)
  })

  test('is capped, so a huge t cannot hang', () => {
    const sim = recorder()
    expect(seekSimulation(sim, 1e9, 1 / 60)).toBe(CONFIG.transport.maxSeekSteps)
  })

  test('starts from the nearest snapshot at or before t, and leaves the schedule behind', () => {
    const cache = createSnapshotCache()
    const dt    = 1 / 4
    const every = CONFIG.transport.snapshotEvery * 4

    const first = recorder()
    expect(seekSimulation(first, 100, dt, cache)).toBe(400)
    expect([ ...cache.at.keys() ]).toEqual([ every, every * 2, every * 3 ])

    const second = recorder()
    expect(seekSimulation(second, 70, dt, cache)).toBe(70 * 4 - every * 2)
    expect(second.steps[every * 2][1]).toBe((every * 2 + 1) * dt)

    // A different step is a different schedule.
    expect(seekSimulation(recorder(), 10, 1 / 2, cache)).toBe(20)
    expect(cache.dt).toBe(1 / 2)
  })
})
