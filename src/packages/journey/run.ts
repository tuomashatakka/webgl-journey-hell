// One journey in motion: its simulation, and everything structural derived from
// it the same way for every journey.
//
// The simulation reports a position (or, for a route that is a function of
// time, the clock does); the journey's timeline turns it into a lap, a section
// and a progress (./timeline) and the ending clock counts the signal (./ending).
// Marks and label come out in range by construction, so nothing downstream
// (the transport, the heading, the broadcast, the harness) re-derives or checks
// them. The live frame, a frozen `?t=` frame, the transport's replays, the
// broadcast's tuning in and the harness all make a run and read it.

import type { CustomUniforms } from '𑁦/gl/uniforms'
import type { JourneyDefinition } from './definition'
import { createEndingClock } from './ending'
import type { SectionLabel } from './label'
import { createTrack } from './timeline'
import type { Place, TimelineSpec } from './timeline'
import type { JourneyMarks, JourneySimulation, SectionEvent } from './types'


export type RunDefinition = Pick<JourneyDefinition, 'createSimulation' | 'timeline' | 'clock' | 'marksAt' | 'sectionNameAt'>

export interface JourneyRun {

  /** Advance the simulation and the ending's clock by `dt`; `time` is the accumulated journey time. */
  step(dt: number, time: number): void;

  /** Where it is at `time` (the clock's, for a route that is a function of time). Filled in place: read it, do not keep it. */
  marks(time: number): JourneyMarks;

  /** What the place is called at `time`, structured. Filled in place. */
  label(time: number): SectionLabel;

  /** The simulation's uniform map, filled in place; empty for a journey without one. */
  uniforms(): CustomUniforms;

  dispose(): void;
}

interface Parsed { title: string; number: number }

export function createRun (definition: RunDefinition): JourneyRun {
  const timeline = definition.timeline
  if (!timeline)
    return createLegacyRun(definition, definition.createSimulation?.(createEndingClock({ kind: 'event' }, 1)) ?? null)

  const track        = createTrack(timeline)
  const ending       = createEndingClock(timeline.ending, track.lapLength)
  const sim          = definition.createSimulation?.(ending) ?? null
  const place: Place = { lap: 0, section: 0, progress: 0, within: 0, ending: false }

  const marks: JourneyMarks    = { loop: 0, section: 0, sectionCount: track.sectionCount, progress: 0, terminal: false, signalAge: 0 }
  const label: SectionLabel    = { lap: 0, number: 1, numbering: null, title: '' }
  const custom: CustomUniforms = {}

  const positionAt = (time: number): number => sim?.position?.() ?? (definition.clock ?? 0) * time

  const locate = (time: number): void => {
    track.locate(positionAt(time), place)
    marks.loop      = Math.max(marks.loop, place.lap)
    marks.section   = place.section
    marks.progress  = place.progress
    marks.signalAge = ending.age
    marks.terminal  = marks.terminal || ending.age > 0
  }

  return {
    step (dt, time) {
      sim?.step(dt, time)
      ending.step(dt, positionAt(time), sim?.ended?.() ?? false)
    },

    marks (time) {
      locate(time)
      return marks
    },

    label (time) {
      locate(time)

      const section = track.sections[place.section]
      const event   = sim?.event?.()

      label.word      = wordFor(timeline, place)
      label.lap       = place.lap
      label.number    = section.number ?? place.section + 1
      label.numbering = section.number === null ? null : timeline.numbering ?? null
      label.title     = section.name
      label.event     = undefined
      label.detail    = sim?.detail?.() || undefined
      if (event)
        applyEvent(label, event)
      return label
    },

    uniforms () {
      return sim?.uniforms() ?? custom
    },

    dispose () {
      sim?.dispose?.()
    },
  }
}

/** Laps are counted where there are laps to count: not in the ending section, not on a bare first lap. */
function wordFor (timeline: TimelineSpec, place: Place): SectionLabel['word'] {
  return place.ending || timeline.bareFirst && place.lap === 0 ? undefined : timeline.word
}

function applyEvent (label: SectionLabel, event: SectionEvent): void {
  if (typeof event === 'string') {
    label.event = event
    return
  }
  label.event = event.title
  if (event.number === null)
    label.numbering = null
  else if (event.number !== undefined)
    label.number = event.number
}

// --- legacy: a journey that still computes its own marks and label ----------
// Deleted with the last journey that does.

/** Splits the old "LAP 2 · SECTOR 3: MARROW GROVE" into the heading's title and number. */
function parseLegacy (text: string, index: number): Parsed {
  const parts = text.toUpperCase().split(' · ')
  const last  = parts[parts.length - 1]
  const named = (/^SECT(?:ION|OR)\s+(\d+)\s*:\s*/).exec(last)
  return { title: named ? last.slice(named[0].length) : last, number: named ? Number(named[1]) : index + 1 }
}

function createLegacyRun (definition: RunDefinition, sim: JourneySimulation | null): JourneyRun {
  const marks: JourneyMarks    = { loop: 0, section: 0, sectionCount: 1, progress: 0, terminal: false, signalAge: 0 }
  const label: SectionLabel    = { lap: 0, number: 1, numbering: null, title: '' }
  const custom: CustomUniforms = {}

  const read = (time: number) => {
    const m = sim?.marks?.() ?? definition.marksAt?.(time)
    if (m)
      Object.assign(marks, { terminal: false, signalAge: 0 }, m)
    return marks
  }

  return {
    step (dt, time) {
      sim?.step(dt, time)
    },

    marks: read,

    label (time) {
      const m                 = read(time)
      const text              = sim?.label?.() ?? definition.sectionNameAt?.(time) ?? ''
      const { title, number } = parseLegacy(text, m.section)

      label.lap    = m.loop
      label.number = number
      label.title  = title
      label.legacy = text
      label.detail = sim?.detail?.() || undefined
      return label
    },

    uniforms () {
      return sim?.uniforms() ?? custom
    },

    dispose () {
      sim?.dispose?.()
    },
  }
}
