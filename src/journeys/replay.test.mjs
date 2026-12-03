// A replay on the worker is the main thread's replay, bit for bit. For every
// journey with a simulation: the state a backward move adopts from the worker's
// replay is the state the main thread's walk reaches, the snapshots it leaves
// are the walk's own, and the frame it shows is the same frame.
//
// The worker runs 𑁦/journey/replay in a browser; here the same function runs
// under bun, and the state takes the structured clone a message would give it.

import { describe, expect, test } from 'bun:test'
import { CONFIG } from '𑁦/config/config'
import { labelText } from '𑁦/journey/label'
import { replay } from '𑁦/journey/replay'
import { createRun } from '𑁦/journey/run'
import { createSnapshotCache, seekPlan, seekSimulation } from '𑁦/journey/seek'
import { JOURNEYS } from './catalog'
import { loadJourney } from './load'


const DT      = CONFIG.transport.seekDt
const EVERY   = Math.round(CONFIG.transport.snapshotEvery / DT)
const FORWARD = 150
const BACK    = 100

const DEFINITIONS = (await Promise.all(JOURNEYS.map(async meta => [ meta.slug, await loadJourney(meta.slug) ])))
  .filter(([ , definition ]) => definition?.createSimulation)

/** What a run shows at `t`, as text: every uniform, the marks, the label (the contract test's `shown`). */
function shown (run, t) {
  return JSON.stringify([ run.uniforms(), run.marks(t), run.label(t), labelText(run.label(t)) ])
}

/** Bit-for-bit equality: numbers by Object.is (so -0 and 0 differ), typed arrays and plain data element by element. */
function same (a, b) {
  if (typeof a === 'number' || typeof b === 'number')
    return Object.is(a, b)
  if (a === null || typeof a !== 'object' || b === null || typeof b !== 'object')
    return a === b
  if (ArrayBuffer.isView(a))
    return ArrayBuffer.isView(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i]))
  if (Array.isArray(a))
    return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]))

  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k => k in b && same(a[k], b[k]))
}

describe('a replay for the worker is the main thread\'s', () => {
  for (const [ slug, definition ] of DEFINITIONS)
    describe(slug, () => {
      // The main thread walks forward, leaving snapshots, and a backward move
      // starts from the nearest one it has. The plan is taken before that walk
      // adds to the cache, and the start is copied the way a message copies it.
      const forward = createSnapshotCache()
      seekSimulation(createRun(definition), FORWARD, DT, forward)

      const plan = seekPlan(forward, BACK, DT)
      const from = structuredClone(plan.from)

      const main = createRun(definition)
      seekSimulation(main, BACK, DT, forward)

      const worked = replay(definition, { t: BACK, dt: DT, from, every: plan.every })

      test('starts from a snapshot the forward walk left, and walks the rest', () => {
        expect(plan.from).not.toBeNull()
        expect(plan.steps).toBeGreaterThan(0)
        expect(plan.every).toBe(EVERY)
      })

      test('from the nearest snapshot: the state is the main thread\'s, bit for bit', () => {
        expect(same(worked.state, main.snapshot())).toBe(true)
      })

      test('from zero: the state is the main thread\'s, and the snapshots it leaves are the walk\'s', () => {
        const cold = createRun(definition)
        seekSimulation(cold, BACK, DT)

        const zero = replay(definition, { t: BACK, dt: DT, from: null, every: EVERY })
        expect(same(zero.state, cold.snapshot())).toBe(true)

        expect(zero.snapshots.length).toBeGreaterThan(0)
        for (const [ step, state ] of zero.snapshots)
          expect(same(state, forward.at.get(step))).toBe(true)
      })

      test('the frame adopted from the worker is the frame the main thread shows', () => {
        const adopted = createRun(definition)
        adopted.restore(structuredClone(worked.state))
        expect(shown(adopted, BACK)).toBe(shown(main, BACK))
      })
    })
})
