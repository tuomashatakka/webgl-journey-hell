import { describe, expect, test } from 'bun:test'
import { createEndingClock } from './ending'
import { labelText, pretitleText, taglineText } from './label'
import { createTrack } from './timeline'


const LAP = [{ name: 'A', length: 10 }, { name: 'B', length: 30 }, { name: 'C', length: 60 }]

describe('the track', () => {
  const track = createTrack({ lap: LAP, ending: { kind: 'laps', laps: 2 }})

  test('folds a position into a lap, a section and a progress', () => {
    expect(track.locate(0)).toMatchObject({ lap: 0, section: 0, progress: 0 })
    expect(track.locate(10)).toMatchObject({ lap: 0, section: 1 })
    expect(track.locate(99.9).section).toBe(2)
    expect(track.locate(100)).toMatchObject({ lap: 1, section: 0, progress: 0 })
    expect(track.locate(250)).toMatchObject({ lap: 2, section: 2, progress: 0.5 })
  })

  test('a position before the start is the start', () => {
    expect(track.locate(-5)).toMatchObject({ lap: 0, section: 0, progress: 0 })
  })

  test('a section ending is one more section, never left', () => {
    const t = createTrack({ lap: LAP, ending: { kind: 'section', afterLaps: 1, section: { name: 'END', length: 50 }}})
    expect(t.sectionCount).toBe(4)
    expect(t.locate(99)).toMatchObject({ lap: 0, section: 2, ending: false })
    expect(t.locate(125)).toMatchObject({ lap: 1, section: 3, progress: 0.5, ending: true })
    expect(t.locate(1e9)).toMatchObject({ section: 3, progress: 1 })
  })
})

describe('the ending clock', () => {
  test('counts from the lap the ending names, past its hold, and never goes back', () => {
    const clock = createEndingClock({ kind: 'laps', laps: 1, hold: 2 }, 100)
    clock.step(1, 99, false)
    expect(clock.age).toBe(0)
    clock.step(1, 100, false)
    clock.step(1, 100, false)
    expect(clock.age).toBe(0)
    clock.step(1, 100, false)
    expect(clock.age).toBe(1)
    clock.step(1, 0, false)
    expect(clock.age).toBe(2)
  })

  test('an event ending starts when the simulation says so, and stays', () => {
    const clock = createEndingClock({ kind: 'event' }, 100)
    clock.step(1, 1e6, false)
    expect(clock.age).toBe(0)
    clock.step(1, 0, true)
    clock.step(1, 0, false)
    expect(clock.age).toBe(2)
  })
})

describe('the label', () => {
  const base = { lap: 0, number: 3, numbering: null, title: 'THE VIADUCT' }

  test('names the lap, the number and the title the way the journeys always have', () => {
    expect(labelText({ ...base, word: 'LAP', lap: 1 })).toBe('LAP 2 · THE VIADUCT')
    expect(labelText({ ...base, numbering: 'SECTOR' })).toBe('SECTOR 3: THE VIADUCT')
    expect(labelText({ ...base, word: 'LOOP', numbering: 'ROMAN', event: 'THE FALL' })).toBe('LOOP 1 · III · THE FALL')
  })

  test('puts the hour above the name, never in it, for a journey that counts hours', () => {
    expect(labelText({ ...base, number: 12, numbering: 'HOUR' })).toBe('at XIIth hour · THE VIADUCT')
    expect(labelText({ ...base, number: 1, numbering: 'HOUR' })).toBe('at Ith hour · THE VIADUCT')
    expect(pretitleText({ ...base, number: 6, numbering: 'HOUR' })).toBe('at VIth hour')
    expect(pretitleText({ ...base, number: 12, numbering: 'HOUR', lap: 2 })).toBe('at XIIth hour')
    expect(pretitleText({ ...base, numbering: 'ROMAN' })).toBeUndefined()
    expect(pretitleText(base)).toBeUndefined()
    expect(taglineText({ ...base, number: 12, numbering: 'HOUR', lap: 2 })).toBeUndefined()
    expect(taglineText({ ...base, lap: 1 })).toBe('SECTOR 3 / ITERATION 2')
  })
})
