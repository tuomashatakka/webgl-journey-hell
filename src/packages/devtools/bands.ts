// The structure of a journey over time, read from its marks: the section bands,
// the lap boundaries and the start of signal loss. `wjh sweep`'s page and the
// live graph overlay both draw from these, so the two always agree on where a
// section begins.
//
// Marks are kept column by column (MarkSamples), one entry per walked step, so
// a long walk costs a few plain arrays and the scans below are index loops.

import type { JourneyMarks } from '𑁦/journey/types'


/** The marks of every step. A step without marks is `marked: false` and counts for nothing. */
export interface MarkSamples {
  marked:    boolean[];
  section:   number[];
  loop:      number[];
  progress:  number[];
  signalAge: number[];
  terminal:  number[];
}

export function emptyMarks (): MarkSamples {
  return { marked: [], section: [], loop: [], progress: [], signalAge: [], terminal: [] }
}

/** Appends one step's marks. */
export function pushMarks (into: MarkSamples, m: JourneyMarks | null): void {
  into.marked.push(m !== null)
  into.section.push(m?.section ?? 0)
  into.loop.push(m?.loop ?? 0)
  into.progress.push(m?.progress ?? 0)
  into.signalAge.push(m?.signalAge ?? 0)
  into.terminal.push(m?.terminal ? 1 : 0)
}

/** A stretch of one (lap, section) pair, in seconds. `forEachRun` reuses one object: copy it to keep it. */
export interface Run {
  t0:      number;
  t1:      number;
  section: number;
  loop:    number;
}

/**
 * Visits each run of one (lap, section) pair among the steps k0 up to k1, in
 * order. A run carries on across unmarked steps, so a gap in the marks does
 * not split a section.
 */
export function forEachRun (m: MarkSamples, dt: number, k0: number, k1: number, visit: (run: Run) => void): void {
  const run: Run = { t0: 0, t1: 0, section: 0, loop: 0 }
  let open = false
  for (let k = k0; k < k1; k++) {
    if (!m.marked[k])
      continue
    if (open && run.section === m.section[k] && run.loop === m.loop[k]) {
      run.t1 = (k + 1) * dt
      continue
    }
    if (open)
      visit(run)
    open         = true
    run.t0       = k * dt
    run.t1       = (k + 1) * dt
    run.section  = m.section[k]
    run.loop     = m.loop[k]
  }
  if (open)
    visit(run)
}

/** Visits the time of each lap boundary among the steps k0 up to k1: where the lap index changes. */
export function forEachLap (m: MarkSamples, dt: number, k0: number, k1: number, visit: (t: number) => void): void {
  for (let k = Math.max(k0, 1); k < k1; k++)
    if (m.marked[k] && m.marked[k - 1] && m.loop[k - 1] !== m.loop[k])
      visit(k * dt)
}

/** The first time in steps k0 up to k1 at which the signal is lost (signalAge above zero), or null. */
export function signalStart (m: MarkSamples, dt: number, k0: number, k1: number): number | null {
  for (let k = k0; k < k1; k++)
    if (m.marked[k] && m.signalAge[k] > 0)
      return (k + 1) * dt
  return null
}
