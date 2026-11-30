import { createTrack } from '𑁦/journey/timeline'
import type { TimelineSpec } from '𑁦/journey/timeline'
import { smoothstep } from '𑁦/math/scalar'


export const ACTS = [
  { id: 'pool', title: 'THE LESSON POOL', seconds: 26 },
  { id: 'annex', title: 'THE ANNEX', seconds: 22 },
  { id: 'spiral', title: 'THE SPIRAL', seconds: 20 },
  { id: 'breakwater', title: 'THE BREAKWATER', seconds: 32 },
  { id: 'lounge', title: 'THE DROWNED LOUNGE', seconds: 20 },
  { id: 'carousel', title: 'LOST PROPERTY', seconds: 24 },
] as const

export const LAP_COUNT   = 3

export const LAP_SECONDS = ACTS.reduce((t, act) => t + act.seconds, 0)

const END         = LAP_COUNT * LAP_SECONDS

/** Position is seconds: the route is a pure function of time (the journey's `clock`, 1). */
export const STILLWATER_TIMELINE: TimelineSpec = {
  lap:    ACTS.map(act => ({ name: act.title, length: act.seconds })),
  ending: { kind: 'laps', laps: LAP_COUNT },
  word:   'LAP',
}

const TRACK = createTrack(STILLWATER_TIMELINE)

export type Act = typeof ACTS[number]['id']


/**
 * How far the world has come apart: 0 through lap 1, rising across lap 2,
 * full through lap 3 and past it in the ending. Continuous in time, so no lap
 * seam shows; the slow pulse keeps it from ever settling.
 */
export function warpAt (time: number): number {
  const laps  = time / LAP_SECONDS
  const base  = 0.62 * smoothstep(1, 1.55, laps) + 0.58 * smoothstep(1.97, 2.3, laps) + 0.45 * smoothstep(END, END + 14, time)
  const pulse = 1 + 0.22 * Math.sin(time * 0.37) * Math.sin(time * 0.113 + 1.3)
  return base * pulse
}

/** The ending: buildings, trestles and flume dissolve, distance first. */
function dissolveAt (time: number): number {
  return smoothstep(END - 10, END + 12, time)
}

export function momentAt (time: number) {
  const clamped = Math.min(Math.max(0, time), END)
  const ended   = clamped >= END

  // The scene holds the last instant of the last lap through the ending.
  const place   = TRACK.locate(clamped)
  const lap     = ended ? LAP_COUNT - 1 : place.lap
  const section = ended ? ACTS.length - 1 : place.section
  const within  = ended ? LAP_SECONDS : place.within

  const act   = ACTS[section]
  const local = within - TRACK.starts[section]
  return {
    id:        act.id,
    title:     act.title,
    lap,
    section,
    local,
    within,
    phase:     local / act.seconds,
    terminal:  time >= END,
    signalAge: Math.max(0, time - END),
    warp:      warpAt(time),
    dissolve:  dissolveAt(time),
  }
}
