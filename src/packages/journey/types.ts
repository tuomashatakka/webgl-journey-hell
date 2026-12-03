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

/** A view as the simulation that fills it in place sees it: the consumers get it `readonly`. */
export type Writable<T> = {-readonly [K in keyof T]: T[K] }

/**
 * What a simulation says about the place it is in, where the timeline's own
 * name for it is not the whole story: the title in its place (a string), or
 * with more to say: the number it is given (`null` for an unnumbered place, 666
 * for the abyss), the lap the heading counts it in (the residue's circuits),
 * and `bare` to leave the lap count off the label.
 */
export type SectionEvent = string | { title: string; number?: number | null; lap?: number; bare?: boolean }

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
 *
 * Two type parameters: `S`, what a snapshot holds, and `V`, the view of the
 * state the renderer's look, effects and scene and the soundtrack read (`state`).
 * The shader reads the uniforms; every TypeScript consumer reads the view, so a
 * misspelt field is a tsc error and nothing digs a number out of a uniform map.
 */
export interface JourneySimulation<S = unknown, V = unknown> {

  /** Advance by `dt` seconds. `time` is the accumulated journey time. */
  step(dt: number, time: number): void;

  /**
   * How far along the route it is, since the start and never wrapped: the
   * timeline folds it into laps and sections. In the timeline's own unit.
   */
  position(): number;

  /** State for this frame, uploaded verbatim to the shader. Filled in place. */
  uniforms(): CustomUniforms;

  /**
   * What the renderer's TypeScript and the soundtrack read of this frame, typed
   * per journey: the same numbers as the uniforms they are derived from, named.
   * Read-only, filled in place and valid until the next `step`: read it, do not
   * keep it. Called after `uniforms`, once per frame.
   */
  state(): V;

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

  /**
   * Everything `step` carries from one call to the next, as plain data a
   * structured clone can copy (typed per journey). What is derived from it each
   * step, and the scratch `uniforms` fills, is not part of it. Nothing in it
   * may alias the live state: the snapshot is kept while the simulation runs on.
   */
  snapshot(): S;

  /**
   * Put the simulation back to a state `snapshot` returned, so that stepping on
   * gives bit for bit what stepping on from there did. The state is copied in,
   * not adopted: one snapshot is restored many times.
   */
  restore(state: S): void;

  /** Optional teardown for anything the simulation allocated. */
  dispose?(): void;
}

/** Minimum surface a journey's audio engine exposes; `V` is the simulation's view. */
export interface JourneyAudioEngine<V = unknown> {

  /** Flip mute and return the new muted state. */
  toggleMute(): boolean;

  /** Release the AudioContext and any scheduled timers. */
  destroy(): void;

  /**
   * Optional per-frame modulation. Receives the journey's accumulated
   * (speed-scaled) time and the simulation's view of the frame the renderer is
   * about to draw (undefined for a journey without a simulation) — so the mix
   * follows the same state the geometry does.
   */
  update?(time: number, state: V): void;

  /** Optional: stop (and resume) making sound while the journey is paused. */
  setPaused?(paused: boolean): void;
}
