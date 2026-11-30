import { expect, test } from 'bun:test'
import { emptyMarks, forEachLap, forEachRun, pushMarks, signalStart } from '𑁦/devtools/bands'
import { envelope } from '𑁦/devtools/envelope'
import { graphFilter, shownBy } from '𑁦/devtools/filter'
import { createLiveTrace } from '𑁦/devtools/trace'
import { sampleAt, createTimeline } from '𑁦/devtools/timeline'
import { readColours } from '𑁦/devtools/colours'
import { createGraphPainter } from '𑁦/devtools/painter'
import { CONFIG } from '𑁦/config/config'
import { loadJourney } from '✦/journeys/load'


test('envelope keeps every extreme, columns in order', () => {
  const values = Array.from({ length: 1000 }, (_, i) => Math.sin(i / 7) + (i === 500 ? 5 : 0))
  const lo     = new Float64Array(64)
  const hi     = new Float64Array(64)
  envelope(values, 0, values.length, 64, lo, hi)
  expect(Math.max(...hi)).toBe(Math.max(...values))
  expect(Math.min(...lo)).toBe(Math.min(...values))
  for (let c = 0; c < 64; c++)
    expect(lo[c]).toBeLessThanOrEqual(hi[c])
})

test('envelope over a sub-range reads only that range', () => {
  const values = [ 9, 1, 2, 3, 4, 9 ]
  const lo     = new Float64Array(2)
  const hi     = new Float64Array(2)
  envelope(values, 1, 5, 2, lo, hi)
  expect([ lo[0], hi[0] ]).toEqual([ 1, 2 ])
  expect([ lo[1], hi[1] ]).toEqual([ 3, 4 ])
})

test('sampleAt interpolates between samples at (k + 1) * dt', () => {
  const dt = 0.5
  const v  = [ 10, 20, 40 ]
  expect(sampleAt(v, dt, 0.5)).toBe(10)
  expect(sampleAt(v, dt, 0.75)).toBe(15)
  expect(sampleAt(v, dt, 1.5)).toBe(40)
  expect(Number.isNaN(sampleAt(v, dt, 2))).toBe(true)
  expect(Number.isNaN(sampleAt(v, dt, 0.25))).toBe(true)
})

test('runs carry across unmarked steps; laps and the signal read the marks', () => {
  const m  = emptyMarks()
  const dt = 1
  pushMarks(m, { loop: 0, section: 1, sectionCount: 3, progress: 0 })
  pushMarks(m, null)
  pushMarks(m, { loop: 0, section: 1, sectionCount: 3, progress: 0 })
  pushMarks(m, { loop: 1, section: 0, sectionCount: 3, progress: 0, signalAge: 2 })

  const runs = []
  forEachRun(m, dt, 0, 4, r => runs.push(`${r.loop}.${r.section} ${r.t0}-${r.t1}`))
  expect(runs).toEqual([ '0.1 0-3', '1.0 3-4' ])

  const laps = []
  forEachLap(m, dt, 0, 4, t => laps.push(t))
  expect(laps).toEqual([ 3 ])
  expect(signalStart(m, dt, 0, 4)).toBe(4)
})

test('the live trace wraps, overwrites a repeated instant, and gaps unseen channels', () => {
  const trace = createLiveTrace(4, 16)
  trace.record(0, { uA: 1, uV: [ 1, 2 ]}, null)
  trace.record(1, { uA: 2, uV: [ 3, 4 ]}, null)
  trace.record(1, { uA: 7, uV: [ 3, 4 ]}, null)
  expect(trace.count).toBe(2)

  const a = trace.series.find(s => s.label === 'uA')
  expect(a.values[trace.newest]).toBe(7)
  for (let t = 2; t < 8; t++)
    trace.record(t, { uA: t }, null)
  expect(trace.count).toBe(4)
  expect(trace.times[trace.newest]).toBe(7)

  const labels = trace.series.map(s => s.label)
  expect(labels).toContain('uV.x')
  expect(labels).toContain('uV.y')
  expect(Number.isNaN(trace.series.find(s => s.label === 'uV.x').values[trace.newest])).toBe(true)
})

test('the filter: off, everything, or prefixes', () => {
  expect(graphFilter(null).enabled).toBe(false)
  expect(graphFilter('0').enabled).toBe(false)
  expect(graphFilter('1')).toEqual({ enabled: true, prefixes: null })

  const f = graphFilter('uCam, uWalk')
  expect(f.prefixes).toEqual([ 'uCam', 'uWalk' ])
  expect(shownBy(f, 'uCam.x')).toBe(true)
  expect(shownBy(f, 'uSecA[3]')).toBe(false)
})

// A canvas stand-in that records the text it is asked to draw and ignores the rest.
function recordingContext (texts) {
  return new Proxy({}, {
    get: (target, key) => {
      if (key === 'fillText')
        return (text) => texts.push(text)
      return key in target ? target[key] : () => {}
    },
    set: (target, key, value) => {
      target[key] = value
      return true
    },
  })
}

test('the marks filter paints the mark rows over a precomputed journey', async () => {
  const definition = await loadJourney('liminal')
  const timeline   = createTimeline(definition, CONFIG.tools.continuity.dt)
  timeline.advance(3000)
  const trace = createLiveTrace(64, 16)
  trace.record(10, undefined, { loop: 0, section: 1, sectionCount: 3, progress: 0.3, terminal: false, signalAge: 0 })

  const texts   = []
  const layout  = CONFIG.tools.graph
  const painter = createGraphPainter(recordingContext(texts), readColours(() => '#fff'), timeline, trace, layout, graphFilter('mark.section,mark.loop'))
  painter.resize(240, 135, 1)
  painter.draw(10, true)

  expect(texts).toContain('mark.section')
  expect(texts).toContain('mark.loop')
  expect(texts.some(t => t.startsWith('mark.progress'))).toBe(false)
})
