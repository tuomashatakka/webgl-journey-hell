// The contracts every journey implements. Nothing here imports React: the
// shell, the dev harness and the tests all build journeys from these.

import type { CustomUniforms } from '𑁦/gl/uniforms'


/**
 * Where a journey is in its own structure, built by the run (./run) from the
 * simulation's position and the journey's timeline, so it is in range by
 * construction.
 */
export interface JourneyMarks {

  /** Integer lap index. Never goes back. */
  loop: number;

  /** Integer section index within the lap, from zero. Below `sectionCount`. */
  section: number;

  /** How many sections a lap has (and the ending's, if it has one): the tick count on the progress bar. */
  sectionCount: number;

  /** 0..1 position within the lap. The tape position. */
  progress: number;

  /** Set once the ending has begun, and never unset: the route has stopped meaning anything. */
  terminal: boolean;

  /**
   * Seconds spent in the state the journey does not come back from, past the
   * hold the ending gives the picture. 0 while it is still a journey.
   *
   * Counted by the run (./run, ./ending), on the same clock for every journey
   * and stepped wherever the simulation is, so a `?t=` seek reproduces it. See
   * ./signalLoss.
   */
  signalAge: number;
}

/** The marks a not-yet-migrated simulation computes for itself. */
export type LegacyMarks = Omit<JourneyMarks, 'terminal' | 'signalAge'> & Partial<Pick<JourneyMarks, 'terminal' | 'signalAge'>>

/**
 * What a simulation says about the place it is in, where the timeline's own
 * name for it is not the whole story: the title in its place (a string), or
 * with the number it is given too (`null` for an unnumbered place, 666 for the
 * abyss).
 */
export type SectionEvent = string | { title: string; number?: number | null }

/**
 * A CPU-side simulation driving a journey's renderer. Journeys whose motion is
 * a pure function of time don't need one; journeys that integrate (position as
 * an integral of speed, physics) implement this and return the integrated
 * state as uniforms. The structure (lap, section, progress, the ending and its
 * signal, the label) is not the simulation's to compute: it reports a
 * position, and the journey's timeline (./timeline) does the rest.
 *
 * `step` receives the settings-scaled delta, the same time base that feeds
 * iTime, so the speed control slows the simulation and the shader together.
 */
export interface JourneySimulation {

  /** Advance by `dt` seconds. `time` is the accumulated journey time. */
  step(dt: number, time: number): void;

  /**
   * How far along the route it is, since the start and never wrapped: the
   * timeline folds it into laps and sections. In the timeline's own unit.
   */
  position?(): number;

  /** State for this frame, uploaded verbatim to the shader. Filled in place. */
  uniforms(): CustomUniforms;

  /** What is happening to the place it is in, if that is more than its name ("THE CABLE PARTS"). */
  event?(): SectionEvent | undefined;

  /**
   * Optional live detail (speed, altitude) shown after the label in the
   * transport bar only. Kept out of the title so the heading does not
   * re-animate every time the number changes.
   */
  detail?(): string;

  /** For an `event` ending: the moment it has happened. The run latches it. */
  ended?(): boolean;

  /** Optional teardown for anything the simulation allocated. */
  dispose?(): void;

  /** Legacy, until the last journey is migrated. */
  label?(): string;
  marks?(): LegacyMarks;
}

/** Minimum surface a journey's audio engine exposes. */
export interface JourneyAudioEngine {

  /** Flip mute and return the new muted state. */
  toggleMute(): boolean;

  /** Release the AudioContext and any scheduled timers. */
  destroy(): void;

  /**
   * Optional per-frame modulation. Receives the journey's accumulated
   * (speed-scaled) time and, for journeys that run a simulation, the very
   * uniform map the renderer is about to draw with — so the mix follows the
   * same state the geometry does.
   */
  update?(time: number, state?: CustomUniforms): void;

  /** Optional: stop (and resume) making sound while the journey is paused. */
  setPaused?(paused: boolean): void;
}
