// The simulation's uniforms move continuously (src/packages/journey/continuity).
//
// Each journey with a simulation is walked for five minutes at the display's
// rate, and every numeric component of every uniform is held to its median
// per-step change. A channel a journey declares discrete ('step') in its
// definition's `continuity` record is not judged; the reason is beside the
// entry there.

import { describe, expect, test } from 'bun:test'
import { CONFIG } from '𐕣/config/config'
import { analyse, judge, kindOf, walk } from '𐕣/journey/continuity'
import { JOURNEYS } from './catalog'
import { loadJourney } from './load'


const { seconds, dt, bound, kinkBound } = CONFIG.tools.continuity

const WITH_SIM = []
for (const meta of JOURNEYS) {
  const def = await loadJourney(meta.slug)
  if (def?.createSimulation)
    WITH_SIM.push([ meta.slug, def ])
}

describe('simulation continuity', () => {
  test('every journey that has a simulation is covered', () => {
    expect(WITH_SIM.length).toBeGreaterThan(0)
  })

  for (const [ slug, def ] of WITH_SIM)
    test(`${slug}: no uniform jumps (worst step / median step <= ${bound}, C0 <= ${kinkBound})`, () => {
      const failing = walk(def, seconds, dt)
        .map(c => ({ label: c.label, ...analyse(c.values), kind: kindOf(def.continuity, c.channel) }))
        .filter(c => judge(c.kind, c.ratio) === 'jump')
        .map(c => `${c.label} ${c.ratio === Infinity ? 'steps' : `${c.ratio.toFixed(0)}x`}`)
      expect(failing).toEqual([])
    })
})
