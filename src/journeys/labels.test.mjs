// What the player reads and the transport navigates by, over a whole run.
//
// `labels.fixture.json` was recorded ONCE from the code before the timeline
// (origin/main at 6985924): each journey stepped at dt 1/20 until 30 s past the
// moment its signal starts, every transition of (label text, marks.loop,
// marks.section, marks.sectionCount) as [t, label, loop, section, count], and
// the first t at which signalAge > 0. The label sequence and the signal start
// must be what they were for all ten journeys. Marks must be too, except for the
// explicit, commented range fixes below, which are the only places they moved.
//
// Liminal's rows were recorded again when its hydraulics hall grew from 70 to
// 120 units (the lap from 500 to 550), in the convention of the first
// recording (sector 666 a seventh section), so its range fix still applies.

import { describe, expect, test } from 'bun:test'
import { labelText } from '𐕣/journey/label'
import { createRun } from '𐕣/journey/run'
import { JOURNEYS } from './catalog'
import fixture from './labels.fixture.json'
import { loadJourney } from './load'


const DT = 1 / 20

/**
 * Marks that changed on purpose, as the old rows mapped to the rows they are
 * now. Each is a range fix. A never-left section is now one more section of the
 * lap structure, so the tick count is the lap's sections and it: seven, where
 * the lap's six (or, in the fall and the residue, a single section) were
 * counted. It belongs to the lap the ending follows, instead of being a lap per
 * block of shaft or per circuit of residue.
 */
const RANGE_FIXES = {

  // The fall: old marks counted each block of shaft as another lap of a single
  // section (loop 4.., section 0 of 1). Now it is the seventh section.
  switchback: rows => rows.map(r => r[4] === 1 ? [ r[0], r[1], 4, 6, 7 ] : [ r[0], r[1], r[2], r[3], 7 ]),

  // Purgatory: old marks counted each circuit of the residue as another lap of a
  // single section. Now it is the seventh act, in the lap the traversals end on.
  stairwell: rows => rows.map(r => r[4] === 1 ? [ r[0], r[1], 4, 6, 7 ] : [ r[0], r[1], r[2], r[3], 7 ]),

  // Sector 666 is the sixth section of every later traversal, where it was a
  // seventh that no lap contains; the abyss after the fourth traversal is the
  // seventh, in the lap the traversals end on (the heading still counts it as
  // the fourth iteration: the label's own lap, not the marks'). Its first row
  // is new where the old marks did not change as the signal began.
  liminal: (rows, signal) => {
    const before = rows.filter(r => r[0] < signal).map(r => r[3] === 6 ? [ r[0], r[1], r[2], 5, r[4] ] : r)
    const abyss  = [ signal, before.at(-1)[1], 4, 6, 7 ]
    return [ ...before, abyss, ...rows.filter(r => r[0] > signal).map(r => [ r[0], r[1], 4, 6, 7 ]) ]
  },
}

/** Consecutive rows with the same state are one transition. */
function collapse (rows) {
  return rows.filter((row, i) => i === 0 || JSON.stringify(row.slice(1)) !== JSON.stringify(rows[i - 1].slice(1)))
}

async function record (slug) {
  const run        = createRun(await loadJourney(slug))
  const rows       = []
  const iterations = []
  let signal       = null
  for (let i = 1; i * DT <= 2400; i++) {
    const t     = i * DT
    run.step(DT, t)

    const m     = run.marks(t)
    const label = labelText(run.label(t))
    const prev  = rows.at(-1)
    if (!prev || prev[1] !== label)
      iterations.push([ label, run.label(t).lap ])
    if (!prev || prev[1] !== label || prev[2] !== m.loop || prev[3] !== m.section || prev[4] !== m.sectionCount)
      rows.push([ Math.round(t * 100) / 100, label, m.loop, m.section, m.sectionCount ])
    if (signal === null && m.signalAge > 0)
      signal = Math.round(t * 100) / 100
    if (signal !== null && t > signal + 30)
      break
  }
  run.dispose()
  return { signal, rows, iterations }
}

// A journey added after the fixture was recorded has no row in it to be the same as:
// the contract test holds it instead.
for (const meta of JOURNEYS.filter(j => fixture[j.slug]))
  describe(`${meta.slug}: the run as it was`, async () => {
    const old = fixture[meta.slug]
    const now = await record(meta.slug)

    test('the signal starts within a step of where it did', () => {
      expect(Math.abs(now.signal - old.signal)).toBeLessThanOrEqual(DT + 1e-9)
    })

    test('the label text changes at the same instants, to the same words', () => {
      const text = rows => collapse(rows.map(r => [ r[0], r[1] ]))
      expect(text(now.rows)).toEqual(text(old.rows))
    })

    // The heading says "ITERATION n" from the label's lap, where it used to read the marks' loop.
    test('the heading counts the same iteration at every new label', () => {
      const first = []
      for (const r of old.rows)
        if (r[1] !== first.at(-1)?.[0])
          first.push([ r[1], r[2] ])
      expect(now.iterations).toEqual(first)
    })

    test('the marks move the same way', () => {
      const fix = RANGE_FIXES[meta.slug]
      const was = fix ? collapse(fix(old.rows, old.signal)) : old.rows
      expect(now.rows).toEqual(was)
    })
  })
