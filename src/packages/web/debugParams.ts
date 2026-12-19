// Debug query parameters, honoured by every journey through the journey shell.
//
// The problem this solves: a journey is a clock. Everything interesting about it
// — which room you are in, how flooded it is, how far a doorway has assembled —
// is a function of elapsed time, so capturing a particular moment used to mean
// loading the page, sleeping roughly the right number of seconds, and taking a
// screenshot. That is slow, it is flaky, and it cannot express "the frame two
// metres before the join" at all.
//
// With `?t=` the journey instead *seeks*: it steps its simulation from zero to
// the requested time in fixed increments and then holds there, so the same URL
// always produces the same pixels.
//
//   ?t=42.5          seek to 42.5s of journey time and freeze
//   ?dt=0.008        the seek's fixed timestep (default CONFIG.transport.seekDt, 1/60)
//   ?debug=1         overlay the live state, and publish it on window
//   ?hud=0           hide the chrome, for a clean plate
//   ?w=1600&h=900    exact backing-store size, ignoring dpr and the res setting
//   ?res=1           resolution scale override, 0.1..2
//   ?pointer=0.3,-0.2  hold the pan offset, to look somewhere other than ahead
//   ?tier=0          render as a device tier (0 phone, 1 mid, 2 desktop); a
//                    frozen ?t= frame is tier 2 unless this says otherwise
//   ?graph=1         the live graph overlay (𐕣/devtools); ?graph=uCam,uWalk
//                    only the channels starting with those prefixes
//   ?lod=0.5         hold the quality ladder (0..1) instead of letting the
//                    governor move it; a frozen frame is 1 unless this says
//   ?seam=6          slow the broadcast's seams by that factor (1..20), so a
//                    headless browser can catch one
//   ?checker=1       hold the checkerboard rung on (0 off) instead of letting the
//                    governor engage it; only a live frame, never a frozen one
//   ?premarch=1      hold the pre-march on (0 off), also in a frozen frame, where it
//                    is otherwise off, to measure it (docs/pipeline.md)
//   ?ktx2=1          the material library from its KTX2 pages, transcoded in a
//                    worker (?ktx2=main: on the main thread; ?ktx2=0: off), whatever
//                    CONFIG.quality.compressedMaterials says (𐕣/delta/gl)
//   ?budget=240      the frame rate the governor holds, instead of the setting's
//                    (240 makes any machine over budget and the governor walk
//                    the scale down; 1, under it and walk it up): to watch it move
//
// The fixed timestep is the load-bearing part. A journey that integrates
// (natatorium advances `dist += speed * dt`, and speed depends on where you
// already are) does not land in the same place when it is fed a different
// sequence of deltas, so seeking with real frame times would drift between runs
// and between machines. A fixed dt makes the seek a pure function of t.

import { CONFIG } from '𐕣/config/config'


export const NO_DEBUG: DebugParams = {
  t:        null,
  dt:       CONFIG.transport.seekDt,
  debug:    false,
  hud:      true,
  w:        null,
  h:        null,
  res:      null,
  pointer:  null,
  tier:     null,
  lod:      null,
  checker:  null,
  premarch: null,
  ktx2:     null,
  budget:   null,
  diag:     false,
  seam:     1,
  graph:    null,
}

export interface DebugParams {

  /** Journey time to hold at, in seconds. null = run live. */
  t: number | null;

  /** Fixed timestep for the seek. Smaller is more faithful and slower. */
  dt: number;

  /** Show the debug overlay and publish window.__journeyDebug. */
  debug: boolean;

  /** Render the usual chrome (back link, title, buttons, FPS). */
  hud: boolean;

  /** Exact backing-store size, bypassing dpr and the resolution setting. */
  w: number | null;
  h: number | null;

  /** Resolution scale override. */
  res: number | null;

  /** Held pan offset, in the same units usePanControl produces. */
  pointer: [ number, number ] | null;

  /** Device tier to render as, overriding the detected one. */
  tier: 0 | 1 | 2 | null;

  /** The quality ladder, held. */
  lod: number | null;

  /** The checkerboard rung, held on or off (journeys that have it, live frames only). */
  checker: boolean | null;

  /** The pre-march, held on or off (journeys that have it; a frozen frame is otherwise without it). */
  premarch: boolean | null;

  /** The compressed material path: on in a worker, on on the main thread, or off; null leaves CONFIG to say. */
  ktx2: 'worker' | 'main' | 'off' | null;

  /** The frame rate the governor holds, overriding the settings'. */
  budget: number | null;

  /** How many times slower the broadcast's seams run; 1 is as authored. */
  seam: number;

  /** The raw `graph` parameter (𐕣/devtools/filter reads it); null when absent. */
  graph: string | null;

  /** Link every named build and report which did (journey/builds), drawing nothing. */
  diag: boolean;
}

/** What a frozen journey publishes for whatever is driving the browser. */
export interface JourneyDebugState {
  journey: string;
  time:    number;
  label:   string;
  seeking: boolean;

  /** True once the seeked frame has actually been drawn. */
  ready:  boolean;
  width:  number;
  height: number;
  fps:    number;
  paused: boolean;
  speed:  number;

  /** The look input the shaders receive as uPointer, x right and y up. */
  pan:      [number, number];
  uniforms: Record<string, number | number[]>;

  /** Live frames only: what the governor has decided, and what the device is taken for. */
  governor?: { scale: number, lod: number, checker: boolean, tier: number, software: boolean };
}

function num (raw: string | null, min: number, max: number): number | null {
  if (raw === null)
    return null

  const v = Number(raw)
  return Number.isFinite(v) && v >= min && v <= max ? v : null
}

function tierOf (raw: string | null): 0 | 1 | 2 | null {
  return raw === '0' || raw === '1' || raw === '2' ? Number(raw) as 0 | 1 | 2 : null
}

function ktx2Of (raw: string | null): DebugParams['ktx2'] {
  if (raw === '1' || raw === 'worker')
    return 'worker'
  if (raw === 'main')
    return 'main'
  return raw === '0' ? 'off' : null
}

function bool (raw: string | null, fallback: boolean): boolean {
  if (raw === null)
    return fallback
  return raw !== '0' && raw !== 'false'
}

/**
 * Parse a query string into debug parameters. A pure function of its input: the
 * app reads the query with Next's useSearchParams (hooks/use-debug-params) and
 * passes it in, and the bare harness passes location.search. Nothing here reads
 * the URL, so the engine and the renderers stay framework-free.
 */
export function readDebugParams (search: string | URLSearchParams): DebugParams {
  const q = new URLSearchParams(search)

  let pointer: [ number, number ] | null = null
  const rawPointer = q.get('pointer')
  if (rawPointer) {
    const [ px, py ] = rawPointer.split(',').map(Number)
    if (Number.isFinite(px) && Number.isFinite(py))
      pointer = [ px, py ]
  }

  return {
    t:        num(q.get('t'), 0, 1e6),
    dt:       num(q.get('dt'), 1 / 1000, 1) ?? CONFIG.transport.seekDt,
    // ?t= implies you want to see what you seeked to, so it turns the overlay on
    // unless it is explicitly switched back off.
    debug:    bool(q.get('debug'), q.has('t')),
    hud:      bool(q.get('hud'), true),
    w:        num(q.get('w'), 16, 8192),
    h:        num(q.get('h'), 16, 8192),
    res:      num(q.get('res'), 0.1, 2),
    pointer,
    tier:     tierOf(q.get('tier')),
    lod:      num(q.get('lod'), 0, 1),
    checker:  q.has('checker') ? bool(q.get('checker'), false) : null,
    premarch: q.has('premarch') ? bool(q.get('premarch'), false) : null,
    ktx2:     ktx2Of(q.get('ktx2')),
    budget:   num(q.get('budget'), 1, 1000),
    diag:     q.get('diag') === '1',
    seam:     num(q.get('seam'), 1, 20) ?? 1,
    graph:    q.get('graph'),
  }
}

declare global {
  interface Window {
    __journeyDebug?: JourneyDebugState;
  }
}

/**
 * Publish the frame's state on `window`, and mirror readiness onto <html> as a
 * data attribute. The attribute is what makes this usable from a driver: it can
 * be waited on directly rather than polled, and it appears exactly once the
 * seeked frame is on screen.
 */
export function publishDebugState (state: JourneyDebugState): void {
  if (typeof window === 'undefined')
    return

  window.__journeyDebug                         = state
  document.documentElement.dataset.journeyReady = state.ready ? '1' : '0'
}
