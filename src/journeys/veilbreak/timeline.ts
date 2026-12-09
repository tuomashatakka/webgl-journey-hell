// The route's structure, declared once (𑁦/journey/timeline). Position is metres.

import type { TimelineSpec } from '𑁦/journey/timeline'

/** The walk's speed, metres per second of journey time. */
export const VEILBREAK_SPEED = 1

/** One lap of two rooms; the signal goes after two laps. */
export const VEILBREAK_TIMELINE: TimelineSpec = {
  lap: [
    { name: 'THE FIRST ROOM', length: 20 },
    { name: 'THE CORRIDOR', length: 20 },
  ],
  ending:    { kind: 'laps', laps: 2 },
  word:      'LOOP',
  bareFirst: true,
  numbering: 'SECTION',
}
