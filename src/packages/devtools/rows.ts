// The rows the overlay shows: one per channel the walk saw, then the marks, then
// any channel only the live frames carry. A row links its precomputed samples
// and its live ring by label, whichever arrived first, and is judged once its
// whole precomputed span is walked (one row per frame, so the sort never stalls).

import { analyse, judge } from '𐕣/journey/continuity'
import type { Channel, ContinuityKind } from '𐕣/journey/continuity'
import type { MarkSamples } from './bands'
import type { GraphFilter } from './filter'
import { shownBy } from './filter'
import type { LiveSeries, LiveTrace } from './trace'
import type { Timeline } from './timeline'


const MARK_NAMES = [ 'section', 'loop', 'progress', 'signalAge', 'terminal' ] as const

export interface Row {
  label: string;
  kind:  ContinuityKind | null;

  /** The precomputed samples, or null for a channel the walk has not seen. */
  values: number[] | null;

  /** The live ring for this channel, once a frame has drawn it. */
  live: LiveSeries | null;

  /** Judged by the continuity rule (or never to be: marks, live-only channels). */
  judged: boolean;
  jump:   boolean;
}

/** Set when a sync adds or links a row. */
interface Changed {
  value: boolean;
}

export interface RowSet {

  /** Brings the rows up to date with the timeline and the trace. Cheap when nothing is new. */
  sync(): void;

  /** The rows the filter shows, in order. */
  shown(): Row[];

  /** Judges one row whose span is walked, if any is due. */
  judgeOne(): void;
}

/** The labels a mark series is shown under, and the samples they read. */
function markRows (marks: MarkSamples): [ string, number[] ][] {
  return MARK_NAMES.map(name => [ `mark.${name}`, marks[name] ])
}

export function createRowSet (timeline: Timeline, trace: LiveTrace, filter: GraphFilter, settled: number): RowSet {
  const rows: Row[] = []
  const byLabel     = new Map<string, Row>()
  let shownRows: Row[] = []
  let syncedChannels   = 0
  let syncedSeries     = 0
  let marksDecided     = false
  let judgeCursor      = 0

  const addRow = (label: string, kind: ContinuityKind | null, values: number[] | null): Row => {
    const row: Row = { label, kind, values, live: null, judged: kind === null, jump: false }
    rows.push(row)
    byLabel.set(label, row)
    return row
  }

  const addChannel = (c: Channel, changed: Changed): void => {
    const row = byLabel.get(c.label)
    if (!row) {
      addRow(c.label, timeline.kindOf(c.channel), c.values)
      changed.value = true
    }
    else if (!row.values) {
      // A live channel first seen before the walk had any: its row now gets the precomputed samples.
      row.values    = c.values
      row.kind      = timeline.kindOf(c.channel)
      row.judged    = false
      changed.value = true
    }
  }

  const linkLive = (changed: Changed): void => {
    for (const s of trace.series) {
      const row = byLabel.get(s.label)
      if (row)
        row.live = s
      else if (!s.label.startsWith('mark.')) {
        addRow(s.label, null, null).live = s
        changed.value                    = true
      }
    }
  }

  const sync = (): void => {
    const channels = timeline.channels
    if (channels.length === syncedChannels && trace.series.length === syncedSeries && marksDecided)
      return

    const changed = { value: false }
    for (let i = syncedChannels; i < channels.length; i++)
      addChannel(channels[i], changed)
    syncedChannels = channels.length

    if (!marksDecided && timeline.steps > 0) {
      marksDecided = true
      if (timeline.marks.marked.includes(true))
        for (const [ label, values ] of markRows(timeline.marks)) {
          addRow(label, null, values)
          changed.value = true
        }
    }

    linkLive(changed)
    syncedSeries = trace.series.length
    if (changed.value)
      shownRows = rows.filter(r => shownBy(filter, r.label))
  }

  const judgeOne = (): void => {
    for (let n = 0; n < rows.length; n++) {
      const row = rows[(judgeCursor + n) % rows.length]
      if (row.judged || !row.values || row.values.length < settled)
        continue
      judgeCursor = (judgeCursor + n + 1) % rows.length
      row.jump   = judge(row.kind ?? 'C1', analyse(row.values).ratio) === 'jump'
      row.judged = true
      return
    }
  }

  return { sync, shown: () => shownRows, judgeOne }
}
