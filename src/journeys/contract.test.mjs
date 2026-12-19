// The contract every journey keeps, checked for all of them at once.
//
// Each journey's own tests check its route; these check what the engine, the
// transport and the broadcast rely on, the same way for every journey:
// structural marks that stay in range and only move forward, a signal that
// only ever goes, a seek that is a pure function of time, uniforms the shaders
// actually declare, and a catalog that agrees with the code. Every journey is
// walked from zero to past the point where its signal has gone, at the seek's
// own timestep.

import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { labelText } from '𐕣/journey/label'
import { createRun } from '𐕣/journey/run'
import { createSnapshotCache, seekSimulation } from '𐕣/journey/seek'
import { CONFIG } from '𐕣/config/config'
import { JOURNEYS } from './catalog'
import { loadJourney } from './load'


const DT       = 1 / 20
const PAST_END = 60
const LIMIT    = 1200

/**
 * Contract breaches that are known and scheduled (docs/refactor-plan.md, the
 * track and the ending clock). An entry here is a debt, not a licence: delete
 * it when the journey is fixed, and the test then holds the fix.
 */
const KNOWN = {}

/** The rasterized journeys: their simulations are read on the CPU, not uploaded as they are. */
const RASTERIZED = [ 'loop-line', 'scenic-route', 'stillwater-service' ]

/** Uniforms a journey's soundtrack reads from the frame's map and no shader does. */
const AUDIO_ONLY = {
  stairwell: [ 'uSeam' ],
}

const DEFINITIONS = await Promise.all(JOURNEYS.map(async meta => [ meta, await loadJourney(meta.slug) ]))

/** The declarations a journey's uniform blocks interpolate into its shaders (its `uniforms.ts`, if it has one). */
async function blockGlsl (dir) {
  const file = path.join(dir, 'uniforms.ts')
  if (!existsSync(file))
    return ''
  return Object.values(await import(file)).map(block => block.glsl)
    .join('\n')
}

function glslText (dir) {
  return readdirSync(dir).flatMap(name => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory())
      return glslText(full)
    return name.endsWith('.ts') ? [ readFileSync(full, 'utf8') ] : []
  })
    .join('\n')
}

/** What is wrong with one instant's marks, given the instant before. */
function breachesOf (m, prev) {
  const out = []
  if (!Number.isInteger(m.section) || m.section < 0 || m.section >= m.sectionCount)
    out.push('section')
  if (!(m.progress >= 0 && m.progress <= 1))
    out.push('progress')
  if (!prev)
    return out
  if (m.loop < prev.loop)
    out.push('loop backwards')
  if (m.loop > prev.loop + 1)
    out.push('loop')
  if ((m.signalAge ?? 0) < (prev.signalAge ?? 0))
    out.push('signal backwards')
  if (prev.terminal && !m.terminal)
    out.push('terminal')
  return out
}

/** What a run shows at `t`, as text: every uniform, the marks, the structured label and its text. */
function shown (run, t) {
  const marks = JSON.stringify(run.marks(t))
  return JSON.stringify([ run.uniforms(), marks, run.label(t), labelText(run.label(t)) ])
}

/** A fixed shuffle, so a failure is the same failure next time. */
function shuffled (list) {
  const out = [ ...list ]
  let seed  = 12345
  for (let i = out.length - 1; i > 0; i--) {
    seed = seed * 1103515245 + 12345 >>> 0

    const j = seed % (i + 1);
    [ out[i], out[j] ] = [ out[j], out[i] ]
  }
  return out
}

/** Walk a journey to past its ending; the contract breaches seen, by kind. */
function walk (definition) {
  const run      = createRun(definition)
  const breaches = new Set()
  let prev  = null
  let ended = null
  for (let i = 1; i * DT <= LIMIT; i++) {
    const t = i * DT
    run.step(DT, t)

    const m = run.marks(t)
    for (const b of breachesOf(m, prev))
      breaches.add(b)
    if (ended === null && (m.signalAge ?? 0) > 0)
      ended = t
    if (ended !== null && t > ended + PAST_END)
      break
    prev = m
  }
  return { breaches: [ ...breaches ].sort(), ended }
}

describe('the catalog', () => {
  test('lists every journey folder once, in the order of its loaders', () => {
    const folders = readdirSync(import.meta.dir, { withFileTypes: true })
      .filter(e => e.isDirectory())
      .map(e => e.name)
      .sort()
    expect(JOURNEYS.map(j => j.slug).sort()).toEqual(folders)
  })

  for (const [ meta, definition ] of DEFINITIONS)
    test(`${meta.slug}: the definition carries this meta`, () => {
      expect(definition?.meta).toBe(meta)
    })
})

for (const [ meta, definition ] of DEFINITIONS)
  describe(meta.slug, () => {
    test('marks stay in range and move forward, and the signal goes', () => {
      const { breaches, ended } = walk(definition)
      expect(ended).not.toBeNull()
      expect(breaches).toEqual(KNOWN[meta.slug] ?? [])
    })

    test('a seek is a pure function of time', () => {
      for (const t of [ 7.3, 61.25 ]) {
        const a = createRun(definition)
        const b = createRun(definition)
        seekSimulation(a, t, 1 / 60)
        seekSimulation(b, t, 1 / 60)
        expect(JSON.stringify(b.uniforms())).toBe(JSON.stringify(a.uniforms()))
        expect(labelText(b.label(t))).toBe(labelText(a.label(t)))
        expect(JSON.stringify(b.marks(t))).toBe(JSON.stringify(a.marks(t)))
      }
    })

    // The snapshots a seek leaves on its schedule are states of that schedule
    // and nothing else: reaching an instant from them is the walk from zero.
    test('a seek through snapshots is a seek from zero, in any order, across the ending', () => {
      const { ended } = walk(definition)
      const dt        = 1 / 60
      const instants  = [
        0, 0.004, 7.3, 29.99, 30, 30.0166, 45, 59.99, 60, 61.25, 90, 119.5, 120.25, 181,
        ended - 1, ended, ended + 5.5, ended + 30, ended + 70,
      ].map(t => Math.max(0, t))

      const zero = new Map(instants.map(t => {
        const run = createRun(definition)
        seekSimulation(run, t, dt)
        return [ t, shown(run, t) ]
      }))

      const orders = [ instants, [ ...instants ].reverse(), shuffled(instants), shuffled(instants).reverse() ]
      const cache  = createSnapshotCache()
      for (const order of orders)
        for (const t of order) {
          const run = createRun(definition)
          seekSimulation(run, t, dt, cache)
          expect(shown(run, t)).toBe(zero.get(t))
        }
      expect(cache.at.size).toBeGreaterThan(0)

      // And a cache too small to keep them all: thinned, still the same.
      const kept                    = CONFIG.transport.maxSnapshots
      CONFIG.transport.maxSnapshots = 2
      try {
        const thin = createSnapshotCache()
        for (const t of shuffled(instants)) {
          const run = createRun(definition)
          seekSimulation(run, t, dt, thin)
          expect(shown(run, t)).toBe(zero.get(t))
        }
        expect(thin.at.size).toBeLessThanOrEqual(2)
      }
      finally {
        CONFIG.transport.maxSnapshots = kept
      }
    })

    // A raymarched journey uploads its simulation's map as it is; a rasterized
    // one reads it on the CPU (cameras, matrices), so only the first is held to
    // what its shaders declare.
    test('every uniform a raymarcher uploads is declared by a shader', async () => {
      if (!definition.createSimulation || RASTERIZED.includes(meta.slug))
        return

      const dir      = path.join(import.meta.dir, meta.slug)
      const text     = `${glslText(dir)}\n${await blockGlsl(dir)}`
      const declared = new Set([ ...text.matchAll(/uniform\s+\w+\s+(\w+)/g) ].map(m => m[1]))
      const sim      = definition.createSimulation()
      seekSimulation(sim, 30, DT)

      const extra = AUDIO_ONLY[meta.slug] ?? []
      expect(Object.keys(sim.uniforms()).filter(name => !declared.has(name) && !extra.includes(name))).toEqual([])
    })
  })
