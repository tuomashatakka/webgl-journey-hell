// The engine under every journey page: everything that is not markup.
//
// Given a journey definition it owns the WebGL context and the renderer, the
// simulation and its clock, the transport and the pause, the adaptive
// resolution governor, the pipeline (scene target, film, output and the CRT) and
// the signal-loss caption, the loading state, and the one frame callback that ties them together. It is framework
// free: the React side (hooks/use-journey-runtime) only supplies an `EngineHost`
// — how to read settings, where the pan input is, where to report state — and
// forwards the frame loop's ticks. Data flows one way: the host's inputs go in,
// the frame comes out on the canvas, and what the UI needs to show comes back
// through the host's `on*` callbacks.
//
// Two paths through the frame:
//
//   live    — the transport observes and may move the clock; the simulation
//             steps on the speed-scaled delta unless paused or still loading;
//             the governor watches real frame times and moves the scene
//             target's scale (the canvas stays the display's); audio follows
//             the uniforms.
//   frozen  — `?t=`: seek once, then redraw that instant every frame. No
//             integration, no pan tween, no audio, no governor: the frame is a
//             pure function of the URL, which is the whole contract a
//             screenshot driver relies on.
//
// Loading, stage by stage, as the bar shows it (CONFIG.runtime.loading):
//
//   LOADING            the prerendered page, while the scripts arrive
//   COMPILING SHADERS  painted first; then the context and the renderer are
//                      built, the stretch that blocks the main thread
//   LOADING TEXTURES   while the renderer's `ready()` is false, by `progress()`
//   WARMING UP         a few frames drawn at t = 0, where lazily linked
//                      programs and first texture uploads land
//
// The clock holds at zero until the last of those, so a journey starts when it
// can be seen rather than wherever it had got to behind the bar.

import { CONFIG } from '𐕣/config/config'
import type { CrtDrawOptions } from '𐕣/gl/outputPass'
import { createContext, isSoftwareContext } from '𐕣/gl/context'
import { takeGlFailure } from '𐕣/gl/program'
import type { CustomUniforms, QualityHints } from '𐕣/gl/uniforms'
import { createGovernor } from '𐕣/quality/governor'
import type { Governor } from '𐕣/quality/governor'
import { detectDevice, markSoftware } from '𐕣/quality/device'
import type { GraphicsSettings } from '𐕣/quality/settings'
import { qualityForTier, scaleRange } from '𐕣/quality/tiers'
import { publishDebugState } from '𐕣/web/debugParams'
import type { DebugParams, JourneyDebugState } from '𐕣/web/debugParams'
import type { PanVector } from '𐕣/web/panControl'
import type { FrameLoopManager } from '𐕣/web/frameLoopManager'
import type { JourneyDefinition } from './definition'
import { createFrameListeners } from './frameListeners'
import type { FrameListener } from './frameListeners'
import { buildFrame } from './frame'
import type { JourneyFrame } from './frame'
import { labelText } from './label'
import type { SectionLabel } from './label'
import { createPipeline } from './pipeline'
import type { Pipeline } from './pipeline'
import { createRun } from './run'
import { seamDraw } from './seam'
import type { SeamLook } from './seam'
import { tapeLook } from './tape'
import type { JourneyRun } from './run'
import { seekSimulation } from './seek'
import type { SignalLoss } from './signalLoss'
import { createSignalOverlay } from './signalOverlay'
import type { SignalOverlay } from './signalOverlay'
import type { ReplayRequest, ReplayResult } from './replay'
import { createJourneyTransport } from './transport'
import type { JourneyTransport, TransportAction, TransportMode, TransportState } from './transport'
import type { TunedIn } from './tuneIn'
import type { JourneyMarks } from './types'


const { runtime } = CONFIG

/** What the prerendered page shows, before any script has run. */
export const LOADING_BOOT: JourneyLoading = {
  ...runtime.loading.boot,
  done:   false,
  failed: false,
}

/** The loading bar, as the engine reports it. */
export interface JourneyLoading {
  progress: number; /** 0..1. */
  status:   string;
  done:     boolean; /** Everything is up and the clock is running: the bar can go. */
  failed:   boolean; /** The journey cannot run here; the bar stays, saying why. */
  detail?:  string; /** With `failed`: the compiler's own words, when it gave any. */
}

/** The section to announce, and a key that changes whenever it does. The label is a snapshot: the run keeps filling its own. */
export interface SectionAnnouncement {
  label: SectionLabel | null;
  key:   number;
}

/** What the transport bar shows, pushed every live frame. */
export interface TransportView {
  mode:         TransportMode;
  paused:       boolean;
  loop:         number;
  section:      number;
  sectionCount: number;
  progress:     number;
  time:         number;
  label:        string;
}

/** What the UI hands the engine, and what the engine hands back. */
export interface EngineHost {

  /** Current graphics settings. */
  settings(): GraphicsSettings;

  /** Current debug query parameters. */
  debug(): DebugParams;

  /** The pan input: advance its tweens, read it, or pin it (`?pointer=`). */
  pan: {
    update(dt: number): PanVector;
    pointer(): PanVector;
    hold(x: number, y: number): void;
  };

  /** The soundtrack, once it has been built (null before the first unmute). */
  audio(): { update?(time: number, state: unknown): void; setPaused?(paused: boolean): void } | null;

  /** The "W×H · N FPS" readout element, written once a second. */
  stats(): HTMLElement | null;

  /** The transport bar, fed every live frame. */
  transportView(): { update(view: TransportView): void } | null;

  onLoading(loading: JourneyLoading): void;
  onSection(section: SectionAnnouncement): void;
  onPaused(paused: boolean): void;

  /**
   * Every live frame, with where the journey is (its marks: lap, section, how
   * long its signal has been going): how the broadcast knows its exit cue has
   * been reached and the next programme is to be offered. Read it, do not keep it.
   */
  onMarks?(marks: JourneyMarks): void;

  /**
   * The seam between two programmes while there is one (how far, and the cue it
   * leaves in): the CRT pass tears or flips the picture over it. Absent or null
   * outside the broadcast, and outside a seam.
   */
  seam?(): SeamLook | null;

  /**
   * How worn the tape is, 0..1, for the journey time `time` (𐕣/journey/tape):
   * the broadcast's, across the night. Absent outside it, where the tape is fresh.
   */
  wear?(time: number): number;

  /**
   * A journey's replay on its worker (src/journeys/replayWorker.ts), which a long
   * backward move waits for while the tape spins. Absent where no worker runs.
   */
  replay?(slug: string, request: ReplayRequest): Promise<ReplayResult>;
}

/** How a journey starts, when not from the top. */
export interface EngineOptions {

  /**
   * The simulation and the time to start from (𐕣/journey/tuneIn). Called
   * once when the engine is built, and again whenever it is re-attached, which
   * restarts it as a remount always has. Never under `?t=`: a frozen frame
   * replays its own simulation from zero.
   */
  start?: () => TunedIn;
}

export interface JourneyEngine {

  /** Build the context and renderer on `canvas`. Returns the teardown. */
  attach(canvas: HTMLCanvasElement): () => void;

  /** One frame-loop tick. */
  frame(manager: Pick<FrameLoopManager, 'deltaTime'>): void;

  /** The settings or the debug parameters changed. */
  inputsChanged(): void;

  readonly paused: boolean;
  togglePause(): void;

  /** The title card has started tearing away, or there is none: the clock may run. */
  begin(): void;

  act(action: TransportAction): void;
  skip(seconds: number): void;
  scrub(fraction: number): void;
  release(): void;

  /** Snapshot for the debug panel and `window.__journeyDebug`. */
  debugState(): JourneyDebugState;

  /** Called once per drawn frame (𐕣/journey/frameListeners). Returns the unsubscribe. */
  onFrame(listener: FrameListener): () => void;
}

interface Size {
  w: number;
  h: number;
}

/** The picture's size, and what the pipeline's targets are allocated at (it is a rectangle of them). */
interface Fit extends Size {
  alloc: Size;
}

const stage = (progress: number, status: string): JourneyLoading =>
  ({ progress, status, done: false, failed: false })

/** The governor for this device and renderer; `?budget=` overrides the frame rate it holds. */
const governorFor = (definition: JourneyDefinition, host: EngineHost): Governor =>
  createGovernor({ ...scaleRange(detectDevice()), targetFps: host.debug().budget ?? (host.settings().maxFrameRate || 60), checkerboard: definition.render.checkerboard })

/** The canvas's backing store is the display: its CSS box times the device's pixel ratio, capped. Under `?w=&h=` it is exactly that. */
function displaySize (debug: DebugParams, canvas: HTMLCanvasElement): Size {
  if (debug.w && debug.h)
    return { w: debug.w, h: debug.h }

  const dpr = Math.min(window.devicePixelRatio || 1, runtime.maxDpr)
  return {
    w: Math.max(1, Math.floor((canvas.clientWidth || window.innerWidth) * dpr)),
    h: Math.max(1, Math.floor((canvas.clientHeight || window.innerHeight) * dpr)),
  }
}

/**
 * The scene target's size: the display's times the scale. The governor's scale
 * (or the fixed resolution setting's) is in CSS pixels, as it always was; the
 * scene is never larger than the display, and under `?w=&h=` it is exactly it.
 */
function sceneSize (debug: DebugParams, settings: GraphicsSettings, governorScale: number, canvas: HTMLCanvasElement, display: Size): Size {
  if (debug.w && debug.h)
    return display

  const res   = debug.res ?? settings.resolution
  const scale = res === CONFIG.settings.autoResolution
    ? governorScale
    : Math.min(window.devicePixelRatio || 1, runtime.maxDpr) * res
  return {
    w: Math.min(display.w, Math.max(1, Math.floor((canvas.clientWidth || window.innerWidth) * scale))),
    h: Math.min(display.h, Math.max(1, Math.floor((canvas.clientHeight || window.innerHeight) * scale))),
  }
}

/** The display grade is the identity. */
function ungraded (s: GraphicsSettings): boolean {
  return s.brightness === 1 && s.contrast === 1
}

/** The quality ladder: held by `?lod=`, the governor's while resolution is AUTO, else all of it. */
function lodOf (d: DebugParams, s: GraphicsSettings, governed: number): number {
  return d.lod ?? (s.resolution === CONFIG.settings.autoResolution && d.res === null && !(d.w && d.h) ? governed : 1)
}

/** The checkerboard rung: held by `?checker=`, the governor's while resolution is AUTO, else off. */
function checkerOf (d: DebugParams, s: GraphicsSettings, governed: boolean): boolean {
  return d.checker ?? (s.resolution === CONFIG.settings.autoResolution && d.res === null && !(d.w && d.h) && governed)
}

/** The host's replay, asked for this journey. */
function bySlug (replay: NonNullable<EngineHost['replay']>, slug: string): (request: ReplayRequest) => Promise<ReplayResult> {
  return request => replay(slug, request)
}

/** What the transport bar shows for one live frame. */
function transportView (ts: TransportState, m: JourneyMarks, now: Pick<TransportView, 'paused' | 'time' | 'label'>): TransportView {
  return {
    mode:         ts.mode,
    paused:       now.paused,
    loop:         m.loop,
    section:      m.section,
    sectionCount: m.sectionCount,
    progress:     m.progress,
    time:         now.time,
    label:        now.label,
  }
}

/**
 * What the broadcast adds to the CRT's draw: the tape as worn at this point in
 * the night (only on the tube), and the tear or flip out of the programme.
 * Neither exists under `?t=`, which has no tube, nor outside the broadcast.
 */
function broadcast (host: EngineHost, time: number, tube: boolean, frozen: boolean): Pick<CrtDrawOptions, 'tape' | 'seam'> {
  const seam = frozen ? null : host.seam?.()
  return {
    tape: tube && host.wear ? tapeLook(host.wear(time)) : undefined,
    seam: seam ? seamDraw(seam) : null,
  }
}

export function createJourneyEngine (definition: JourneyDefinition, host: EngineHost, options: EngineOptions = {}): JourneyEngine {
  const begin = (): TunedIn => options.start?.() ?? { run: createRun(definition), time: 0 }

  // --- state ---------------------------------------------------------------
  let canvas: HTMLCanvasElement | null = null
  let pipeline: Pipeline | null        = null
  let overlay: SignalOverlay | null    = null
  let { run, time: iTime }             = begin()
  const life                           = { announced: '', disposed: false, seeked: null as number | null }
  let paused                           = false

  // The title card is tearing away (or there is none): the clock may run.
  let started                       = false
  let debugUniforms: CustomUniforms = {}
  let label                         = ''
  let size: Fit                     = { w: 0, h: 0, alloc: { w: 0, h: 0 }}
  let display                       = { w: 0, h: 0 }
  let resizeDue                     = true

  const load = { shown: LOADING_BOOT, done: false, warm: 0, since: 0 }
  let section: SectionAnnouncement = { label: null, key: 0 }

  const fps = { frames: 0, since: 0, value: 0 }

  // What the last live frame was drawn with — a paused frame that would come
  // out the same is not drawn again.
  const drawn = { x: NaN, y: NaN, time: NaN, w: 0, h: 0, cw: 0, ch: 0, held: false, settings: null as GraphicsSettings | null }

  // `?tier=` renders as another device; a frozen frame is tier 2 unless told,
  // so the same URL is the same pixels on a phone and on a desktop.
  const qualityOf          = (d: DebugParams): QualityHints => qualityForTier(d.tier ?? (d.t === null ? detectDevice().tier : 2))
  let governor: Governor   = governorFor(definition, host)

  // --- transport -------------------------------------------------------------
  const transport: JourneyTransport = createJourneyTransport({
    createSimulation: () => createRun(definition),
    adopt:            (next, time) => {
      run.dispose()
      run   = next as JourneyRun
      iTime = time
    },
    current: () => ({ sim: run, time: iTime }),
    advance: dt => {
      iTime += dt
      run.step(dt, iTime)
    },
    replay: host.replay && bySlug(host.replay, definition.meta.slug),
  })

  // --- loading ---------------------------------------------------------------
  /** Hand the bar a new state — whole percents only, React hears no more. */
  const report = (next: JourneyLoading) => {
    const prev = load.shown
    if (Math.round(next.progress * 100) === Math.round(prev.progress * 100) &&
      next.status === prev.status && next.done === prev.done && next.failed === prev.failed)
      return
    load.shown = next
    host.onLoading(next)
  }

  /** Once per live frame until done: where the renderer's assets are. */
  const pollLoading = (r: Pipeline) => {
    const ready                       = r.ready?.() ?? true
    const waited                      = (performance.now() - load.since) / 1000
    const { textures, warming, done } = runtime.loading

    if (!ready && waited < runtime.assetTimeoutSeconds) {
      report(stage(textures.from + textures.span * (r.progress?.() ?? 0), textures.status))
      return
    }
    if (!ready && load.warm === 0)
      console.warn(`${definition.meta.slug}: assets still loading after ${runtime.assetTimeoutSeconds}s; starting without them`)

    load.warm += 1
    if (load.warm < runtime.warmFrames) {
      report(stage(warming.progress, warming.status))
      return
    }
    load.done = true
    report({ ...stage(done.progress, done.status), done: true })
  }

  // --- resize ----------------------------------------------------------------
  // The canvas is laid out at the full viewport by CSS; its backing store is
  // matched to that box (times the device pixel ratio, capped). A ResizeObserver
  // only marks it due and the next frame applies it, just before drawing:
  // resizing clears the canvas, and between a frame and its paint is the one
  // moment a cleared canvas would be seen. The governor moves only the
  // rectangle of the scene target that a frame fills; the targets are
  // allocated at the largest it can be (`alloc`), which moves with the display.
  const fitScene = () => {
    if (canvas)
      size = { ...sceneSize(host.debug(), host.settings(), governor.scale, canvas, display), alloc: sceneSize(host.debug(), host.settings(), governor.max, canvas, display) }
  }

  const resize = () => {
    if (!canvas)
      return

    display = displaySize(host.debug(), canvas)
    if (canvas.width !== display.w || canvas.height !== display.h) {
      canvas.width  = display.w
      canvas.height = display.h
    }
    fitScene()
  }

  // --- per-frame helpers -----------------------------------------------------
  const announce = (label: SectionLabel) => {
    const text = labelText(label)
    if (text === life.announced)
      return
    life.announced = text
    section   = { label: { ...label, detail: undefined }, key: section.key + 1 }
    host.onSection(section)
  }

  /**
   * The CRT treatment and the display grade for this frame, or null when
   * nothing asks for them and the output is a plain copy. A frozen frame has no
   * tube (so it is the same pixels on every display) but keeps the signal going,
   * which is a pure function of the URL.
   */
  const crtOptions = (time: number, scrub: number, scrubMix: number, loss: SignalLoss, frozen: boolean): CrtDrawOptions | null => {
    if (!pipeline)
      return null

    const s    = host.settings()
    const tube = s.crt && !frozen
    const look = broadcast(host, time, tube, frozen)

    // The CRT setting governs the *display treatment*, not whether the story
    // beat happens: once the signal is going, the pass runs either way.
    if (!tube && ungraded(s) && Math.max(loss.level, scrubMix, look.seam?.progress ?? 0) <= 0.001)
      return null

    if (overlay && canvas && overlay.update(loss, canvas.width, canvas.height))
      pipeline.setOverlay(loss.level > 0.001 ? overlay.canvas : null)

    return {
      time,
      ...tube ? CONFIG.crt.idle : CONFIG.crt.bypass,
      scrub,
      scrubMix,
      signal:     loss.level,
      brightness: s.brightness,
      contrast:   s.contrast,
      ...look,
    }
  }

  /** FPS readout, written straight into the element once a second. */
  const countFrame = () => {
    const now = performance.now()
    fps.frames += 1
    if (fps.since === 0)
      fps.since = now
    if (now - fps.since < 1000)
      return

    fps.value  = Math.round(fps.frames * 1000 / (now - fps.since))
    fps.frames = 0
    fps.since  = now

    const el = host.stats()
    if (el)
      el.textContent = `${size.w}×${size.h} · ${fps.value} FPS`
  }

  const debugState = (): JourneyDebugState => ({
    journey:  definition.meta.slug,
    time:     iTime,
    label,
    seeking:  host.debug().t !== null,
    ready:    pipeline?.ready() ?? true,
    width:    size.w,
    height:   size.h,
    fps:      fps.value,
    paused,
    speed:    host.settings().speed,
    pan:      [ host.pan.pointer().x, host.pan.pointer().y ],
    uniforms: debugUniforms,
    governor: { scale: governor.scale, lod: governor.lod, checker: governor.checker, tier: detectDevice().tier, software: detectDevice().software },
  })

  // --- GL setup / teardown ----------------------------------------------------
  const setup = (target: HTMLCanvasElement): (() => void) | null => {
    // The host's debug parameters, current since the shell's last render (the
    // setup runs on attach, after mount). Context attributes cannot change
    // afterwards. preserveDrawingBuffer is what lets a driver read the frame back
    // at all, and costs a copy per frame — on only while something is debugging.
    const boot = host.debug()
    takeGlFailure()

    const fail = (status: string) =>
      report({ progress: 0, status, done: false, failed: true, detail: takeGlFailure() ?? undefined })

    const gl = createContext(target, { preserveDrawingBuffer: boot.debug || boot.t !== null })
    if (!gl) {
      console.error('webgl2 not supported')
      fail('NO SIGNAL · WEBGL2 UNAVAILABLE')
      return null
    }

    // A browser that would make the context only as software GL is a tier 0
    // device, whatever its GPU's name said: from the lite builds up.
    if (isSoftwareContext(gl) && !detectDevice().software) {
      markSoftware()
      governor = governorFor(definition, host)
    }

    resize()

    const built = createPipeline(gl, definition.render, boot)
    if (!built) {
      fail('NO SIGNAL · RENDERER FAILED')
      return null
    }
    pipeline = built
    overlay  = createSignalOverlay()

    // A rebuild after a lost context is not a load: the bar is long gone.
    if (!load.done) {
      load.since                  = performance.now()

      const { textures, warming } = runtime.loading
      report(built.loads ? stage(textures.from, textures.status) : stage(textures.from, warming.status))
    }

    const observer = new ResizeObserver(() => {
      resizeDue = true
    })
    observer.observe(target)

    return () => {
      observer.disconnect()
      overlay?.dispose()
      overlay = null
      built.dispose()
      pipeline = null
      // NOTE: never WEBGL_lose_context here. A canvas hands back the same
      // context on every getContext(), so losing it would poison the next
      // mount (StrictMode/HMR reuse the canvas) and every compile after it
      // would fail with a null info log.
    }
  }

  const attach = (target: HTMLCanvasElement): () => void => {
    canvas = target
    if (life.disposed) {
      ({ run, time: iTime } = begin())
      life.disposed = false
      life.seeked   = null
    }

    let teardown: (() => void) | null = null
    let timer: ReturnType<typeof setTimeout> | undefined

    // Say what is about to happen, and let it be painted before doing it: the
    // compile blocks the main thread, and a bar that sat at "loading" through
    // it would read as a hang. rAF then a task is "after the next paint".
    report(stage(runtime.loading.compiling.progress, runtime.loading.compiling.status))

    const raf = requestAnimationFrame(() => {
      timer = setTimeout(() => {
        teardown = setup(target)
      }, 0)
    })

    // A phone takes the context back when it wants the memory (another app,
    // a long spell in the background) and the canvas goes black for good
    // unless someone asks for it back: preventDefault is the asking. The
    // frame loop idles with no renderer, and everything is rebuilt on return.
    const onLost = (e: Event) => {
      e.preventDefault()
      teardown?.()
      teardown = null
    }
    const onRestored = () => {
      teardown?.()
      teardown = setup(target)
    }
    target.addEventListener('webglcontextlost', onLost)
    target.addEventListener('webglcontextrestored', onRestored)

    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      target.removeEventListener('webglcontextlost', onLost)
      target.removeEventListener('webglcontextrestored', onRestored)
      teardown?.()
      transport.dispose()
      run.dispose()
      life.disposed = true
      canvas   = null
    }
  }

  // --- the frame ---------------------------------------------------------------
  /** `?t=`: seek once, then redraw that instant. A pure function of the URL. */
  const frozenFrame = (r: Pipeline, d: DebugParams, s: GraphicsSettings, t: number) => {
    if (life.seeked !== t) {
      seekSimulation(run, t, d.dt)
      iTime  = t
      life.seeked = t
    }
    if (d.pointer)
      host.pan.hold(d.pointer[0], d.pointer[1])

    const frame = buildFrame(run, t, { pointer: host.pan.pointer(), heavy: s.heavyEffects ? 1 : 0, lod: d.lod ?? 1, quality: qualityOf(d), checkerboard: false, premarch: d.premarch === true, pinned: true })
    r.draw(frame, { scene: size, max: size.alloc, crt: crtOptions(t, 0, 0, frame.signal, true) })
    frames.notify(t, true, frame)

    debugUniforms = frame.custom
    label         = frame.text
    countFrame()
    if (!load.done)
      pollLoading(r)

    // Published after draw() returns: "the seeked frame is on the canvas".
    publishDebugState({ ...debugState(), seeking: true, ready: r.ready() })
  }

  // The frame listeners, told after each draw (𐕣/journey/frameListeners).
  const frames = createFrameListeners()

  /** The transport, the pan and the clock, before a frame is drawn. */
  const advance = (s: GraphicsSettings, deltaTime: number) => {
    // Log where we are *before* moving, so every boundary ever crossed has a
    // recorded time to go back to.
    transport.observe(iTime, run.marks(iTime))

    const ts = transport.tick(deltaTime)

    // Input is tweened on the real delta — the speed setting must not change
    // how the camera feels to move.
    const pan = host.pan.update(deltaTime)

    // The clock runs once the journey is up and revealed, and not while
    // paused. Jumps and scrubs move it either way: those are the transport's
    // own moves, made inside tick() and request().
    if (load.done && started && !paused && ts.mode !== 'scrub') {
      const dt = deltaTime * s.speed
      iTime += dt

      // Step before the draw, so the frame shows the state just integrated.
      run.step(dt, iTime)
    }
    return { ts, pan }
  }

  /**
   * Paused, and nothing it shows has moved: the last frame is still on the
   * canvas (an undrawn frame is not cleared), and the GPU gets to rest.
   */
  const idle = (ts: TransportState, pan: PanVector, s: GraphicsSettings, target: HTMLCanvasElement) =>
    paused && !host.seam?.() && load.done && ts.mode === 'play' && ts.scrubMix === 0 && unchanged(pan, s, target)

  /** The last frame drawn is the one this would draw. */
  const unchanged = (pan: PanVector, s: GraphicsSettings, target: HTMLCanvasElement) =>
    drawn.held && drawn.time === iTime && drawn.settings === s && drawn.w === size.w && drawn.h === size.h && drawn.cw === target.width && drawn.ch === target.height &&
    Math.abs(drawn.x - pan.x) < runtime.panEpsilon && Math.abs(drawn.y - pan.y) < runtime.panEpsilon

  /**
   * Resolution follows the frame rate when it is the governor's to decide —
   * from frames actually being made, so neither the load's hitches nor a
   * paused frame's idling skews it.
   */
  const governs = (d: DebugParams, s: GraphicsSettings) =>
    load.done && !paused && s.resolution === CONFIG.settings.autoResolution && d.res === null && !(d.w && d.h)


  /** The HUD's share of a live frame: the label, the heading, the transport, the stats. */
  const publishLive = (ts: TransportState, frame: JourneyFrame, d: DebugParams) => {
    const m       = frame.marks
    debugUniforms = frame.custom
    label         = frame.text
    if (ts.mode !== 'scrub')
      announce(frame.label)

    host.transportView()?.update(transportView(ts, m, { paused, time: iTime, label }))
    countFrame()
    host.onMarks?.(m)
    if (d.debug)
      publishDebugState(debugState())
  }

  const liveFrame = (r: Pipeline, d: DebugParams, s: GraphicsSettings, deltaTime: number) => {
    const { ts, pan } = advance(s, deltaTime)
    const target      = canvas!
    if (idle(ts, pan, s, target)) {
      countFrame()
      return
    }
    if (governs(d, s) && governor.sample(deltaTime))
      fitScene()

    const frame = buildFrame(run, iTime, { pointer: host.pan.pointer(), heavy: s.heavyEffects ? 1 : 0, lod: lodOf(d, s, governor.lod), quality: qualityOf(d), checkerboard: checkerOf(d, s, governor.checker), premarch: d.premarch === true, pinned: false })

    // A tape has no audio at speed, and a rewound clock makes a graph click.
    if (ts.mode === 'play' && !paused)
      host.audio()?.update?.(iTime, frame.state)

    r.draw(frame, { scene: size, max: size.alloc, crt: crtOptions(iTime, ts.scrub, ts.scrubMix, frame.signal, false) })
    frames.notify(iTime, false, frame)
    Object.assign(drawn, { x: pan.x, y: pan.y, time: iTime, w: size.w, h: size.h, cw: target.width, ch: target.height, held: paused, settings: s })
    if (!load.done)
      pollLoading(r)
    publishLive(ts, frame, d)
  }

  const frame = (manager: Pick<FrameLoopManager, 'deltaTime'>) => {
    if (!pipeline)
      return

    if (resizeDue) {
      resizeDue = false
      resize()
    }

    const d = host.debug()
    const s = host.settings()
    if (d.t !== null)
      frozenFrame(pipeline, d, s, d.t)
    else
      liveFrame(pipeline, d, s, manager.deltaTime)
  }

  return {
    attach,
    frame,

    inputsChanged () {
      resizeDue = true
      governor.setTarget(host.debug().budget ?? (host.settings().maxFrameRate || 60))
    },

    get paused () {
      return paused
    },

    begin () {
      started = true
    },

    togglePause () {
      paused = !paused
      host.onPaused(paused)
      host.audio()?.setPaused?.(paused)

      // A held frame draws nothing, so nothing else would tell the debug readout.
      if (host.debug().debug)
        publishDebugState(debugState())
    },

    act:     action => transport.request(action),
    skip:    seconds => transport.skip(seconds),
    scrub:   fraction => transport.scrub(fraction),
    release: () => transport.release(),
    debugState,
    onFrame: listener => frames.add(listener),
  }
}
