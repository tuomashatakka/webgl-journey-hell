// A journey, declared once.
//
// Each journey exports one definition (src/journeys/<slug>/journey.ts) and
// everything that runs a journey reads it: the page through the shell, the
// broadcast, the bare harness, the tools. What the index and the title card
// need — the title, the accent, the poster, the channel's preview — is its
// `meta` (src/journeys/<slug>/meta.ts), light enough that the index can list
// every journey without loading one, and carried by the definition so it is
// written in exactly one place.

import type { JourneyAudioEngine, JourneySimulation } from './types'
import type { EndingClock } from './ending'
import type { RenderSpec } from './render'
import type { TimelineSpec } from './timeline'

/** What is known about a journey without loading it. */
export interface JourneyMeta {

  /** Route segment and folder name under src/journeys/; keys the catalog. */
  slug:    string;
  title:   string;
  tagline: string;
  tags:    readonly string[];

  /** The chrome's --accent, and the index's tint for the channel. */
  accent: string;

  /** The poster's backdrop where even the poster is missing. */
  gradient: readonly [ string, string ];

  /**
   * A still of the running journey (assets/posters), shown wherever the live
   * channel cannot run. Captured with `tools/shoot-posters.mjs`.
   */
  poster: string;

  /** The index channel: GLSL ES 1.00, self-driving from iTime/iResolution/uPointer alone. */
  preview: string;
}

/** What the seam out of a journey looks like, for the broadcast's tear (docs/runtime.md, "The late broadcast"). */
export interface SeamCue {

  /** The colour the picture is leaving in, linear 0..1: the end of the programme, not its beginning. */
  colour: readonly [ number, number, number ];

  /** 0..1, how much of the picture the seam's wash takes at its height. */
  fog: number;

  /** What the way out is: a flat dark or glare, a slit of light, a line at the horizon, or water coming over. */
  shape: 'void' | 'doorway' | 'horizon' | 'water';
}

/**
 * How the late broadcast meets and leaves a journey. It is a property of the
 * journey and not of the schedule: the schedule is only the running order.
 */
export interface BroadcastCues {

  /** Where it is tuned in: the start of this lap (from zero), so the wear its laps built is already on screen. */
  entry: { lap: number };

  /**
   * When the way on is offered: `'signal'` once its signal has been going for
   * `CONFIG.signal.graceSeconds + CONFIG.broadcast.offerAfter` seconds, or `{ section }`
   * as the programme reaches that section of its lap.
   */
  exit: 'signal' | { section: number };
  seam: SeamCue;
}

/**
 * `V` is the view of the simulation's state (`JourneySimulation.state`) that
 * the renderer's look, effects and scene and the soundtrack read, so a journey
 * is checked end to end: a field the simulation does not expose is a tsc error
 * in the look that reads it. The registry holds every journey as a plain
 * `JourneyDefinition` (see `defineJourney`).
 */
export interface JourneyDefinition<V = unknown> {
  meta: JourneyMeta;

  /** How it is drawn: the scene renderer, its effects and its look (./render). */
  render: RenderSpec<V>;

  /**
   * Per-mount CPU simulation, given the run's ending clock for a soundtrack
   * that reads the signal's age. Instantiated on mount (never shared between
   * mounts, so remounting restarts the physics), stepped once per frame before
   * the draw, and disposed with the GL resources.
   */
  createSimulation?: (ending: EndingClock) => JourneySimulation<unknown, V>;

  /**
   * Per-mount audio engine. Built lazily on the first unmute (an AudioContext
   * may only start from a user gesture). Passing this is what renders the mute
   * button — journeys without a soundtrack never touch Web Audio.
   */
  createAudio?: () => JourneyAudioEngine<V>;

  /**
   * The route's structure: its lap of sections, its ending, how it is named
   * (./timeline). The engine derives the marks, the label and the signal from
   * it and the simulation's position, the same way on every path.
   */
  timeline: TimelineSpec;

  /**
   * For a journey with no simulation, whose route is a pure function of time:
   * position per second of journey time, in the timeline's own unit.
   */
  clock?: number;

  /**
   * The continuity each simulation channel is held to, by uniform name
   * (src/packages/journey/continuity.ts). 'C1' is smooth and the default: the
   * median-ratio bound applies. 'C0' is continuous but may kink: a looser bound.
   * 'step' is discrete by design (an index, a counter, a reset at a lap
   * boundary), and its reason is a comment beside the entry.
   */
  continuity?: Readonly<Record<string, 'C1' | 'C0' | 'step'>>;

  /** How the late broadcast tunes it in, leaves it and tears away from it. */
  cues: BroadcastCues;
}

/**
 * A greppable marker on every journey, and where its view type is checked: the
 * simulation, the look and the scene, the effects and the soundtrack all have
 * to agree on `V` here. What it returns is the journey with `V` erased, which is
 * what the registry, the engine and the tools hold: the engine builds each
 * frame's state from the same simulation the renderer is handed it with, so the
 * one place the erasure is asserted is this one.
 */
export function defineJourney<V> (definition: JourneyDefinition<V>): JourneyDefinition {
  return definition as JourneyDefinition
}
