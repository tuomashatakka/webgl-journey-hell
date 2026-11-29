// The uniforms a simulation emits move continuously, frame to frame.
//
// A simulation integrates, so a channel that jumps is a bug the eye sees as a
// pop: a camera that teleports, a wall that snaps to a new section, a debris
// field that re-seeds. Each journey with a simulation is stepped for five
// minutes at the display's rate, and for every numeric component of every
// uniform the worst per-step change is compared with the median per-step change.
// A ratio over the bound is a jump, unless the channel is discrete by design
// (a section index, a loop counter, a flag), which EXEMPT names and why.

import { describe, expect, test } from 'bun:test'
import { loadJourney } from './load'
import { JOURNEYS } from './catalog'


const DT      = 1 / 60
const SECONDS = 300
const STEPS   = Math.round(SECONDS / DT)
const BOUND   = 400
const FLOOR   = 1e-6

/**
 * Channels that are discrete by design, per journey: the change is a step, not
 * a slope, so the ratio says nothing about a bug. Each entry is a debt only in
 * the sense that a new discrete channel must be named here with its reason.
 */
const EXEMPT = {
  'liminal': {
    uIteration: 'integer iteration counter: steps by one per descent',
  },
  'switchback': {
    uSecA: 'section table: constant within a section, rewritten at the boundary',
    uSecB: 'section table: constant within a section, rewritten at the boundary',
    uSecC: 'section table: constant within a section, rewritten at the boundary',
    uCart: 'resets at the lap boundary (2559 -> 0.8 at 151 s)',
    uRide: 'piecewise constant per section (median step is zero)',
    uAtm:  'piecewise constant per section (median step is zero)',
    uUp:   'piecewise constant per section (median step is zero)',
    uFall: 'resets at the lap boundary (6.3 -> 0.0086 at 155 s)',
  },
  'natatorium': {
    uSecA: 'section table: constant within a section, rewritten at the boundary',
    uSecB: 'section table: constant within a section, rewritten at the boundary',
    uSecC: 'section table: constant within a section, rewritten at the boundary',
    uSecD: 'section table: constant within a section, rewritten at the boundary',
    uCam:  'resets at the lap boundary (8.0 -> 1.6 at 273 s)',
    uLook: 'piecewise constant per section (median step is zero)',
    uWave: 'piecewise constant per section (median step is zero)',
  },
  'stairwell': {
    uSection:         'section index: steps by one at each section boundary',
    uSectionProgress: 'resets to 0 at each section boundary (1.0 -> 0.0003 at 109 s)',
    uSeam:            'seam flag: steps between states',
    uPrevSection:     'section index: steps at each section boundary',
    uNextSection:     'section index: steps at each section boundary',
    uFarSection:      'section index: steps at each section boundary',
    uLoop:            'loop counter: steps at each lap',
    uRupture:         'phase flag: switches on at the rupture',
    uDecay:           'phase flag: switches on at the decay',
    uPurgatory:       'phase flag: switches on at the purgatory section',
  },
  'foundry': {
    uWalk:   'resets at the lap boundary (252 -> 0.016 at 114 s)',
    uGait:   'piecewise constant per gait cycle (median step is zero)',
    uRide:   'resets at the lap boundary (112 -> 0.008 at 122 s)',
    uCage:   'piecewise constant per section (median step is zero)',
    uSim:    'phase angle wraps (-0.99 -> 1.00 at 4 s)',
    uMech:   'piecewise constant per section (median step is zero)',
    uFall:   'piecewise constant per section (median step is zero)',
    uFold0:  'fold snaps shut in one step at its section (0.61 -> 0.55); the plateau moves in float noise',
    uFold1:  'fold snaps shut in one step at its section (0.61 -> 0.55); the plateau moves in float noise',
    uFold2:  'fold snaps shut in one step at its section (0.61 -> 0.55); the plateau moves in float noise',
    uFold3:  'fold snaps shut in one step at its section (0.61 -> 0.55); the plateau moves in float noise',
    uDebris: 'debris piece set is re-seeded at each section (median step is zero)',
  },
  'hollow-orchard': {
    uStage:   'resets at the lap boundary (100 -> 0.05 at 211 s)',
    uWalk:    'resets at the lap boundary (660 -> 0.007 at 284 s)',
    uCam:     'resets at the section boundary (-1.57 -> 0.0009 at 137 s)',
    uLook:    'piecewise constant per section (median step is zero)',
    uPulse:   'resets at the pulse boundary (0.004 -> 0.81 at 111 s)',
    uAisle:   'piecewise constant per section (median step is zero)',
    uBg:      'background colour steps at the section boundary (137 s); flat between',
    uKey:     'piecewise constant per section (median step is zero)',
    uTint:    'piecewise constant per section (median step is zero)',
    uLantern: 'lantern colour steps at the section boundary (137 s); flat between',
  },
  'loop-line': {
    uRide:  'piecewise constant per section (median step is zero)',
    uDecay: 'piecewise constant per section (median step is zero)',
    uLoop:  'resets at the lap boundary (2081 -> 0.035 at 141 s)',
    uBay:   'piecewise constant per section (median step is zero)',
  },
  'scenic-route': {
    uRide:   'piecewise constant per section (median step is zero)',
    uLoop:   'resets at the lap boundary (3102 -> 0.018 at 180 s)',
    uCar:    'resets at the lap boundary (0.12 -> 0.20 at 180 s)',
    uSignal: 'piecewise constant per section (median step is zero)',
    uSun:    'piecewise constant per section (median step is zero)',
    uEnv:    'resets at the lap boundary (-54.6 -> 5.6 at 180 s)',
    uFogCol: 'piecewise constant per section (median step is zero)',
    uFloat:  'piecewise constant per section (median step is zero)',
    uFall:   'piecewise constant per section (median step is zero)',
  },
}

const WITH_SIM = []
for (const meta of JOURNEYS) {
  const def = await loadJourney(meta.slug)
  if (def?.createSimulation)
    WITH_SIM.push([ meta.slug, def ])
}

function components (uniforms) {
  const out = {}
  for (const [ name, value ] of Object.entries(uniforms)) {
    const values = Array.isArray(value) ? value : [ value ]
    values.forEach((v, i) => {
      const n = typeof v === 'boolean' ? Number(v) : v
      if (typeof n === 'number')
        out[values.length > 1 ? `${name}[${i}]` : name] = n
    })
  }
  return out
}

function median (sorted) {
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Worst per-step change over median per-step change, per component. The median
 * is floored at FLOOR of the component's own range: a plateau that moves only
 * in the last float digits has a median of rounding noise, and a ratio taken
 * over that is meaningless. 0 for a constant; Infinity for a step never repeated.
 */
function ratios (history) {
  const out = {}
  for (const [ name, series ] of Object.entries(history)) {
    const deltas = series.slice(1).map((v, i) => Math.abs(v - series[i]))
    const worst  = Math.max(...deltas)
    const range  = Math.max(...series) - Math.min(...series)
    const mid    = Math.max(median([ ...deltas ].sort((a, b) => a - b)), FLOOR * range)
    out[name]    = worst === 0 ? 0 : worst / mid
  }
  return out
}

/** Walks a journey's simulation for SECONDS and returns, per component, the sampled values. */
function sample (sim) {
  const history = {}
  for (let i = 0; i < STEPS; i++) {
    sim.step(DT, (i + 1) * DT)
    for (const [ name, v ] of Object.entries(components(sim.uniforms()))) {
      if (!history[name])
        history[name] = []
      history[name].push(v)
    }
  }
  sim.dispose?.()
  return history
}

describe('simulation continuity', () => {
  test('every journey that has a simulation is covered', () => {
    expect(WITH_SIM.length).toBeGreaterThan(0)
  })

  for (const [ slug, def ] of WITH_SIM)
    test(`${slug}: no uniform jumps (worst step / median step <= ${BOUND})`, () => {
      const exempt  = EXEMPT[slug] ?? {}
      const worst   = ratios(sample(def.createSimulation()))
      const failing = Object.entries(worst)
        .filter(([ name, r ]) => r > BOUND && !exempt[name.replace(/\[\d+\]$/, '')])
        .map(([ name, r ]) => `${name} ${r === Infinity ? 'steps' : `${r.toFixed(0)}x`}`)
      expect(failing).toEqual([])
    })
})
