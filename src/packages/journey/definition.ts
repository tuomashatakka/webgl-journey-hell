// A journey, declared once.
//
// Each journey exports one definition (src/journeys/<slug>/journey.ts) and
// everything that runs a journey reads it: the page through the shell, the
// broadcast, the bare harness, the tools. What the index and the title card
// need — the title, the accent, the poster, the channel's preview — is its
// `meta` (src/journeys/<slug>/meta.ts), light enough that the index can list
// every journey without loading one, and carried by the definition so it is
// written in exactly one place.

import type { JourneyAudioEngine, JourneyMarks, JourneySimulation } from './types'
import type { RenderSpec } from './render'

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
   * Per-mount CPU simulation. Instantiated on mount (never shared between
   * mounts, so remounting restarts the physics), stepped once per frame before
   * the draw, and disposed with the GL resources.
   */
  createSimulation?: () => JourneySimulation;

  /**
   * Per-mount audio engine. Built lazily on the first unmute (an AudioContext
   * may only start from a user gesture). Passing this is what renders the mute
   * button — journeys without a soundtrack never touch Web Audio.
   */
  createAudio?: () => JourneyAudioEngine;

  /**
   * Structural position for a journey whose motion is authored in GLSL and has
   * no simulation at all, as a pure function of time.
   */
  marksAt?: (time: number) => JourneyMarks;

  /** Section title for a journey with no simulation, from time. */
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
