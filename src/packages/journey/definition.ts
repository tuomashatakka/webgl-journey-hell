// A journey, declared once.
//
// Each journey exports one definition (src/journeys/<slug>/journey.ts) and
// everything that runs a journey reads it: the page through the shell, the
// broadcast, the bare harness, the tools. What the index and the title card
// need — the title, the accent, the poster, the channel's preview — is its
// `meta` (src/journeys/<slug>/meta.ts), light enough that the index can list
// every journey without loading one, and carried by the definition so it is
// written in exactly one place.

import type { JourneyAudioEngine, JourneySimulation, LegacyMarks } from './types'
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

export interface JourneyDefinition {
  meta: JourneyMeta;

  /** How it is drawn: the scene renderer, its effects and its look (./render). */
  render: RenderSpec;

  /**
   * Per-mount CPU simulation, given the run's ending clock for a soundtrack
   * that reads the signal's age. Instantiated on mount (never shared between
   * mounts, so remounting restarts the physics), stepped once per frame before
   * the draw, and disposed with the GL resources.
   */
  createSimulation?: (ending: EndingClock) => JourneySimulation;

  /**
   * Per-mount audio engine. Built lazily on the first unmute (an AudioContext
   * may only start from a user gesture). Passing this is what renders the mute
   * button — journeys without a soundtrack never touch Web Audio.
   */
  createAudio?: () => JourneyAudioEngine;

  /**
   * The route's structure: its lap of sections, its ending, how it is named
   * (./timeline). The engine derives the marks, the label and the signal from
   * it and the simulation's position, the same way on every path.
   */
  timeline?: TimelineSpec;

  /**
   * For a journey with no simulation, whose route is a pure function of time:
   * position per second of journey time, in the timeline's own unit.
   */
  clock?: number;

  /** Legacy, until the last journey is migrated. */
  marksAt?:       (time: number) => LegacyMarks;
  sectionNameAt?: (time: number) => string;

  /**
   * The continuity each simulation channel is held to, by uniform name
   * (src/packages/journey/continuity.ts). 'C1' is smooth and the default: the
   * median-ratio bound applies. 'C0' is continuous but may kink: a looser bound.
   * 'step' is discrete by design (an index, a counter, a reset at a lap
   * boundary), and its reason is a comment beside the entry.
   */
  continuity?: Readonly<Record<string, 'C1' | 'C0' | 'step'>>;
}

/** Identity, for inference and for a greppable marker on every journey. */
export function defineJourney (definition: JourneyDefinition): JourneyDefinition {
  return definition
}
