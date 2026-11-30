// The reloadable half of the dev harness: one journey's renderer, run and frame.
//
// This module is bundled on its own (dev/server.ts) and imported by the host
// page under a new `?v=` URL after every change to the code, so a reload is a
// new copy of everything here running in the same page and on the same GL
// context. The host keeps the Session it made (plain data: the canvas, the
// context, the journey, the run, the pipeline and the instant); each copy of
// this module works on it. A render-only change rebuilds the pipeline and keeps
// the run; anything else also re-seeks the run, so the instant on screen is the
// same one, replayed through the new simulation.

import { buildFrame } from '𑁦/journey/frame'
import type { JourneyDefinition } from '𑁦/journey/definition'
import { labelText } from '𑁦/journey/label'
import { createPipeline } from '𑁦/journey/pipeline'
import type { Pipeline } from '𑁦/journey/pipeline'
import type { JourneyRun } from '𑁦/journey/run'
import { createTrack } from '𑁦/journey/timeline'
import { readDebugParams } from '𑁦/web/debugParams'
import { loadJourney } from '✦/journeys/load'
import { definesOf, setDefines } from '../defines'
import { instantOf } from '../places'
import type { Place } from '../places'
import { frameInputs, renderFor, seededRun, signalOnset, withOverrides } from '../shared'


const DT = 1 / 60

/** What one open journey is: data the host keeps across reloads of this module. */
export interface Session {
  slug:     string;
  canvas:   HTMLCanvasElement;
  gl:       WebGL2RenderingContext;
  journey:  JourneyDefinition;
  run:      JourneyRun;
  pipeline: Pipeline | null;

  /** The instant on screen. */
  t: number;

  /** The instant the run has been stepped to: t, except while playing, where it leads. */
  stepped: number;

  /** The fixed step of seeks and of play. */
  dt: number;
}

/** What a frame reports back to the panel. */
export interface Shown {
  t:        number;
  label:    string;
  uniforms: Record<string, number | number[]>;
  ready:    boolean;
  marks:    { lap: number; section: number; progress: number; sectionCount: number; signalAge: number };
}

/** The route's structure, for the panel's jump buttons and its readouts. */
export interface Description {
  slug:      string;
  word:      string | undefined;
  lapLength: number;
  sections:  { name: string; length: number }[];
  ending:    string;
  builds:    string[];
  hasEnding: boolean;
}


/** The journey module's definition, by slug, from this copy of the bundle. */
export function definitionOf (slug: string): Promise<JourneyDefinition | null> {
  return loadJourney(slug)
}

/** The route's structure, as the panel shows it. */
export function describe (slug: string, journey: JourneyDefinition): Description {
  const { timeline } = journey
  const track        = createTrack(timeline)
  return {
    slug,
    word:      timeline.word,
    lapLength: track.lapLength,
    sections:  timeline.lap.map(s => ({ name: s.name, length: s.length })),
    ending:    timeline.ending.kind,
    builds:    journey.render.builds?.map((_, i) => `build ${i + 1}`) ?? [],
    hasEnding: track.sectionCount > timeline.lap.length,
  }
}

/** Open a journey on a GL context the host owns: the run seeked to the URL's t, the pipeline built. */
export function open (slug: string, canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, journey: JourneyDefinition): Session {
  const t                = readDebugParams(location.search).t ?? 0
  const session: Session = { slug, canvas, gl, journey, run: seededRun(journey, t, DT), pipeline: null, t, stepped: t, dt: DT }
  rebuild(session)
  return session
}

/**
 * Build the pipeline again from the URL: its tier, build and defines are read
 * when it is built, so a change to any of them needs this and nothing less.
 */
export function rebuild (session: Session): void {
  const search = location.search
  setDefines(definesOf(search))
  session.pipeline?.dispose()
  session.pipeline = createPipeline(session.gl, renderFor(session.journey, search), readDebugParams(search))
}

/**
 * Replace the run with a fresh one for the journey (its simulation may have
 * changed), replayed to the instant on screen with the seek's own steps.
 */
export function reseed (session: Session): void {
  session.run.dispose()
  session.run     = seededRun(session.journey, session.t, session.dt)
  session.stepped = session.t
}

/** Move to `t` exactly, the way a `?t=` URL does: a fresh replay from zero. */
export function seek (session: Session, t: number): void {
  session.run.dispose()
  session.run     = seededRun(session.journey, t, session.dt)
  session.t       = t
  session.stepped = t
}

/** Move forward to `t` by stepping the run on the fixed grid (play). A backward move is a seek. */
export function advance (session: Session, t: number): void {
  if (t < session.stepped) {
    seek(session, t)
    return
  }
  while (session.stepped + session.dt <= t) {
    session.stepped += session.dt
    session.run.step(session.dt, session.stepped)
  }
  session.t = session.stepped
}

/** The first instant of a section (progress 0) or a fraction of it, then seek there. Null if the route never gets there. */
export function jump (session: Session, place: Place): number | null {
  const t = instantOf(session.journey, place, session.dt)
  if (t !== null)
    seek(session, t)
  return t
}

/** The instant the signal starts to go, or `limit`. */
export function onset (session: Session, limit: number): number {
  return signalOnset(session.journey, session.dt, limit)
}

/**
 * Draw the instant on screen with the URL's size, tier and overrides. Reads the
 * canvas size from the URL (so a size change is a draw, not a rebuild).
 */
export function draw (session: Session): Shown {
  const search = location.search
  const d      = readDebugParams(search)
  const w      = d.w ?? 640
  const h      = d.h ?? 360
  if (session.canvas.width !== w || session.canvas.height !== h) {
    session.canvas.width  = w
    session.canvas.height = h
  }

  const inputs = frameInputs(d, search)
  const frame  = buildFrame(session.run, session.t, inputs)
  const custom = withOverrides(frame.custom, search)
  session.pipeline?.draw({ ...inputs, time: session.t, custom, state: frame.state }, { scene: { w, h }, crt: null })
  session.gl.finish()

  return {
    t:        session.t,
    label:    labelText(frame.label),
    uniforms: custom,
    ready:    session.pipeline?.ready() ?? false,
    marks:    { lap: frame.marks.loop, section: frame.marks.section, progress: frame.marks.progress, sectionCount: frame.marks.sectionCount, signalAge: frame.marks.signalAge },
  }
}
