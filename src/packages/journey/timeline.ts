// A journey's structure, declared once.
//
// A route is one lap of named sections, walked over and over, and an ending.
// Everything that asks "where is it" (the transport's chapter jumps, the
// progress bar, the section heading, the broadcast's tuning in) reads it from
// here, so no journey keeps a section table or a cumulative loop of its own.
// Position is distance along the route since the start, in whatever unit the
// journey moves in (metres, or seconds for a route that is a function of time);
// `Track.locate` folds it into a lap, a section and a progress.

/** One stretch of a lap. */
interface SectionSpec {
  name: string;

  /** In the journey's own unit of position. */
  length: number;

  /**
   * The number the heading gives the section; its place in the lap, from one,
   * when absent. `null` for a section that is not numbered (an abyss slot).
   */
  number?: number | null;
}

/** How a journey ends. */
export type Ending =

  /**
   * The route laps until it has stopped meaning anything: the signal goes after
   * `laps` laps (and `hold` seconds at full picture). The laps go on counting
   * past it unless the route `stops`, held at the end of the last lap.
   */
  | { kind: 'laps'; laps: number; hold?: number; stops?: boolean } |

  /** After `afterLaps` laps the route enters one more section and never leaves it. */
  { kind: 'section'; afterLaps: number; section: SectionSpec } |

  /** Something happens that the simulation reports with `ended()`. */
  { kind: 'event' }

/**
 * How a journey's sections are numbered in its label. 'HOUR' is a number the
 * journey counts for itself, round a clock's face (its simulation's `event`
 * gives it): "at VIIth hour · X" in the label, and "at VIIth hour" above the
 * name in the heading, which counts no lap. The number is never in the title.
 */
export type Numbering = 'SECTION' | 'SECTOR' | 'ROMAN' | 'HOUR'

export interface TimelineSpec {
  lap:    readonly SectionSpec[];
  ending: Ending;

  /** 'LAP' for circuits, 'LOOP' for the walks that repeat; none, and the label does not count laps. */
  word?: 'LAP' | 'LOOP';

  /** Leave the count off the first lap: it says nothing until there is a second. */
  bareFirst?: boolean;

  /** Whether the label carries the section's number, and how: "SECTION 3: X", "SECTOR 3: X", "III · X" ('ROMAN'), "at IIIth hour · X" ('HOUR'). */
  numbering?: Numbering;
}

/** Where a position is on the route. */
export interface Place {

  /** From zero. The ending section of a `section` ending belongs to the lap it follows. */
  lap: number;

  /** In the lap's sections, or one past them in a `section` ending's. */
  section: number;

  /** 0..1 through the lap, or through the ending section. */
  progress: number;

  /** How far into the lap, or into the ending section, in the position's unit. */
  within: number;

  /** In the section the route does not leave. */
  ending: boolean;
}

export interface Track {

  /** The sections `locate` can name: the lap's, and the ending's if it has one. */
  readonly sections:  readonly SectionSpec[];
  readonly lapLength: number;

  /** Where each of the lap's sections starts within the lap. */
  readonly starts:       readonly number[];
  readonly sectionCount: number;

  /** Where the position is. Fills `out` (or a new place) and returns it. */
  locate(position: number, out?: Place): Place;
}

export function createTrack (spec: TimelineSpec): Track {
  const lap       = spec.lap
  const starts    = lap.map((_, i) => lap.slice(0, i).reduce((t, s) => t + s.length, 0))
  const lapLength = lap.reduce((t, s) => t + s.length, 0)
  const ending    = spec.ending.kind === 'section' ? spec.ending : null
  const endsAt    = ending ? ending.afterLaps * lapLength : Infinity
  const stops     = spec.ending.kind === 'laps' && spec.ending.stops === true
  const stopsAt   = spec.ending.kind === 'laps' ? spec.ending.laps * lapLength : Infinity

  return {
    sections:     ending ? [ ...lap, ending.section ] : lap,
    lapLength,
    starts,
    sectionCount: lap.length + (ending ? 1 : 0),

    locate (position, out = { lap: 0, section: 0, progress: 0, within: 0, ending: false }) {
      const p = Math.max(0, position)
      if (ending && p >= endsAt) {
        out.lap      = ending.afterLaps
        out.section  = lap.length
        out.within   = p - endsAt
        out.progress = Math.min(1, out.within / ending.section.length)
        out.ending   = true
        return out
      }

      if (stops && p >= stopsAt) {
        out.lap      = spec.ending.kind === 'laps' ? spec.ending.laps - 1 : 0
        out.section  = lap.length - 1
        out.within   = lapLength
        out.progress = 1
        out.ending   = false
        return out
      }

      const within = p % lapLength
      let section  = lap.length - 1
      while (starts[section] > within)
        section--

      out.lap      = Math.round((p - within) / lapLength)
      out.section  = section
      out.within   = within
      out.progress = within / lapLength
      out.ending   = false
      return out
    },
  }
}
