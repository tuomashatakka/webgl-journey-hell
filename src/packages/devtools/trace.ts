// The live trace: what the engine actually drew with, frame by frame. Each
// channel's samples go into a preallocated Float32Array ring, keyed by the
// frame's journey time, so a seek or a scrub is recorded where it happened and a
// pause simply stops the record.
//
// Recording allocates nothing: a channel is registered the first time it is
// seen (its ring is allocated then, once), and every later frame writes into the
// rings by index. A channel the engine stops emitting reads as NaN (a gap).

import type { CustomUniforms } from '𐕣/gl/uniforms'
import type { JourneyMarks } from '𐕣/journey/types'
import { labelOf } from '𐕣/journey/continuity'


/** The mark series, in the order `record` writes them. The labels match the sweep's mark rows. */
const MARK_LABELS = [ 'mark.section', 'mark.loop', 'mark.progress', 'mark.signalAge', 'mark.terminal' ]

export interface LiveSeries {
  readonly label: string;

  /** One ring of samples, parallel to LiveTrace.times. */
  readonly values: Float32Array;
}

export interface LiveTrace {

  /** The journey time of each sample, parallel to every series. */
  readonly times:    Float64Array;
  readonly capacity: number;

  /** Samples held, at most `capacity`. */
  readonly count: number;

  /** The index of the newest sample, -1 before the first. */
  readonly newest: number;

  /** Every channel seen so far, in the order it was first seen. */
  readonly series: LiveSeries[];

  /**
   * Records one frame. A frame at the same time as the newest sample overwrites
   * it rather than adding one, so a frozen frame redrawn each tick is one sample.
   */
  record(time: number, uniforms: CustomUniforms | undefined, marks: JourneyMarks | null): void;
}

/** Where a uniform's components sit in `series`: `first` onwards, `count` of them (0 if it did not fit). */
interface Group {
  first: number;
  count: number;
}

export function createLiveTrace (capacity: number, maxSeries: number): LiveTrace {
  const times                = new Float64Array(capacity)
  const series: LiveSeries[] = []
  const groups               = new Map<string, Group>()
  let count  = 0
  let newest = -1

  const add = (label: string): void => {
    series.push({ label, values: new Float32Array(capacity) })
  }

  for (const label of MARK_LABELS)
    add(label)

  const register = (key: string, value: number | number[]): Group => {
    const isArray = Array.isArray(value)
    const length  = isArray ? value.length : 1
    if (series.length + length > maxSeries)
      return { first: 0, count: 0 }

    const first = series.length
    for (let i = 0; i < length; i++)
      add(labelOf(key, isArray, i, length))
    return { first, count: length }
  }

  // The five mark series are the first five, in MARK_LABELS' order.
  const writeMarks = (j: number, m: JourneyMarks | null): void => {
    series[0].values[j] = m?.section ?? NaN
    series[1].values[j] = m?.loop ?? NaN
    series[2].values[j] = m?.progress ?? NaN
    series[3].values[j] = m ? m.signalAge ?? 0 : NaN
    series[4].values[j] = m ? m.terminal ? 1 : 0 : NaN
  }

  return {
    times,
    capacity,
    get count () {
      return count
    },
    get newest () {
      return newest
    },
    series,
    record (time, uniforms, marks) {
      if (newest < 0 || times[newest] !== time) {
        newest = (newest + 1) % capacity
        times[newest] = time
        count = Math.min(count + 1, capacity)
      }

      const j = newest
      for (let s = MARK_LABELS.length; s < series.length; s++)
        series[s].values[j] = NaN
      writeMarks(j, marks)

      if (!uniforms)
        return
      for (const key in uniforms) {
        const value = uniforms[key]
        let group   = groups.get(key)
        if (!group) {
          group = register(key, value)
          groups.set(key, group)
        }
        if (group.count === 0)
          continue
        if (typeof value === 'number')
          series[group.first].values[j] = value
        else
          for (let i = 0; i < Math.min(group.count, value.length); i++)
            series[group.first + i].values[j] = value[i]
      }
    },
  }
}
