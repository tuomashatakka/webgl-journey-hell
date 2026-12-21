// The one config file: every tunable, path, default and feature flag.
//
// Pure data, no imports, no side effects, so it can be read from anywhere:
// the packages, the React app, next.config.ts and the CLI tools.
//
// The boundary. What lives here is anything a person might reasonably want to
// turn: deployment paths, quality and frame-pacing budgets, input feel, timings
// of the title card, the transport and signal loss, settings defaults, per-journey
// signal-loss laps and the tools' defaults. What stays beside the code that owns
// it is authored content, not settings: a journey's route table, its simulation's
// physical constants, its audio patches, GLSL constants inside a shader, and the
// delta asset manifest. Those are the work itself; changing one changes the piece.

/** The resolution value that hands the render scale to the adaptive governor. */
const AUTO_RESOLUTION = 0

export const CONFIG = {
  site: {

    /**
     * The deployment sub-path (GitHub Pages). Next rewrites it into next/link and
     * imported assets, but not into runtime URL strings: those go through
     * assetUrl, which reads it from NEXT_PUBLIC_BASE_PATH, set from here.
     */
    basePath:    '/webgl-journey-hell',
    title:       'webgl-journey-hell',
    description: 'An index of WebGL shader journeys into the abyss.',
  },

  pan: {

    /** Ordinary-motion follow rate, 1/s. Higher = tighter tracking of the pointer. */
    followRate: 16,

    /** Target deltas beyond this (in -1..1 units) are treated as a jump and tweened. */
    jumpDistance: 0.3,

    /** Jump tween duration = distance × this, clamped to the bounds below. */
    jumpSecondsPerUnit: 0.35,
    jumpMinSeconds:     0.16,
    jumpMaxSeconds:     0.5,

    /** Tilt (degrees, from the calibration pose) that maps to a full-scale ±1 pan. */
    gyroRangeDeg: 35,

    /** Tilt below this is ignored, so a hand-held device doesn't jitter the camera. */
    gyroDeadzoneDeg: 1.5,

    /** Smoothing applied to raw orientation readings, 1/s. */
    gyroFollowRate: 6,

    /** Largest frame delta the tweens integrate, so a stalled tab doesn't snap. */
    maxDelta: 0.1,
  },

  /**
   * The keyboard. Codes are physical keys (KeyboardEvent.code), so the layout
   * does not matter. Meta+Arrow is checked before the plain arrows.
   */
  keys: {

    /** Seconds one arrow press seeks. */
    seekSeconds: 5,

    /** Space. */
    pause: [ 'Space' ] as string[],

    /** Arrow → direction of the seek. */
    seek: { ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>,

    /** With Meta held: previous / next loop (the lap, in the transport's terms). */
    loop: { ArrowLeft: 'prev-lap', ArrowRight: 'next-lap' } as Record<string, 'prev-lap' | 'next-lap'>,

    /** Digit → playback speed; the same values the settings panel offers. */
    speed: { Digit1: 0.5, Digit2: 1, Digit3: 1.5, Digit4: 2 } as Record<string, number>,

    /** G → the graph overlay (src/packages/devtools), shown when ?graph= asks for it. */
    graph: 'KeyG',

    /** [ and ] → the overlay's previous and next page of channels. */
    graphPage: { BracketLeft: -1, BracketRight: 1 } as Record<string, number>,

    /** WASD → direction of the look offset, x right and y up. */
    look: { KeyW: [ 0, 1 ], KeyA: [ -1, 0 ], KeyS: [ 0, -1 ], KeyD: [ 1, 0 ]} as Record<string, readonly [number, number]>,

    /** How far held keys push the view, in the -1..1 pan range. */
    lookLimit: 0.55,

    /** 1/s: how fast the offset builds while a key is held. */
    lookPushRate: 7,

    /** 1/s: how fast it eases back once released. */
    lookReturnRate: 4,
  },

  frameLoop: {

    /** How early (ms) a capped frame may arrive and still run. */
    jitterMs: 1.5,

    /** Longest delta ever delivered. */
    maxDeltaMs: 100,
  },

  signal: {

    /** Seconds in the ending before the picture starts to go. */
    graceSeconds: 8,

    /** ...and how long it then takes to arrive, once it has started. */
    rampSeconds: 15,

    /**
     * Seconds of *active* loss before the dB meter appears.
     *
     * Zero: the readout comes up with the caption, not after it. The two are one
     * instrument panel, and a panel that arrives in two instalments reads as two
     * separate events rather than as one receiver giving up.
     */
    meterDelaySeconds: 0,

    /**
     * How long the meter takes to fade in once it is due.
     *
     * Long — most of the ramp. It is doing the work the delay used to do: the
     * readout is *there* from the first frame of the loss and simply cannot be read
     * yet, which is a slower and much less announced arrival than waiting eight
     * seconds and then cutting it in over two.
     */
    meterFadeSeconds: 12,

    /**
     * Never 1.
     *
     * The signal is weak and unwatchable, not absent. A transmission that reaches
     * zero is a blank screen, and a blank screen is indistinguishable from a crash —
     * there has to be enough left to see that something is still down there.
     */
    peak: 0.86,

    /** Reception in dB at onset, and where it settles. */
    dbStart: -12,
    dbFloor: -68,
    overlay: {

      /** Redraws a second. The caption is static and the trace does not need 60. */
      tickHz: 12,

      /** Seconds of history the dB trace shows. */
      windowSeconds: 12,

      /** The readout's vertical range. */
      dbTop:    -4,
      dbBottom: -76,

      /** Cap on the drawing surface. Past this the text is already past crisp. */
      maxWidth: 1600,
    },

    lossLaps: {

      /**
       * The lap at which the route has stopped going anywhere and the signal starts to
       * go with it. This journey has no ending to reach, so the count stands in for
       * one. See 𐕣/journey/signalLoss.
       */
      loopLine: 5,

      /**
       * The lap after which the city goes up.
       *
       * Two rather than the five every other looping journey uses, because here the
       * signal loss is not the point — it is the *consequence*. The lap-three
       * boundary is a detonation on the horizon (glsl/blast.ts), and an event that
       * only fires after nine minutes of running is an event nobody sees. Two laps
       * is about three and a half minutes: long enough that the run has settled
       * into a rhythm, short enough that breaking it lands.
       */
      skybridges: 2,

      /**
       * Three laps, then the signal. Once the lap counter reads this the fourth lap
       * begins on the county road at night and the picture starts to go eight
       * seconds in — counted here, inside step(), never by the shell, because a
       * ?t= seek replays this simulation from zero without anyone watching.
       */
      scenicRoute: 3,

      /**
       * The lap at which the route has stopped going anywhere and the signal starts to
       * go with it. This journey has no ending to reach, so the count stands in for
       * one: by here its own decay has saturated and another lap says nothing new.
       * See 𐕣/journey/signalLoss.
       */
      natatorium: 5,
    },

    /**
     * Seconds the ending plays at full picture before the journey's signalAge
     * starts counting (and so before the signal goes, graceSeconds after that).
     *
     * Skybridges: the lap-two boundary is the detonation, and the cloud it raises
     * needs most of a minute to climb. With 40 here the picture starts failing
     * 48 s into it and is gone by 63 s, the cloud still rising.
     */
    holdSeconds: {
      skybridges: 40,
    },
  },

  broadcast: {

    /**
     * The night's running order (docs/refactor-plan.md, "the late broadcast"):
     * up through the surface to the sky, then down without stopping to the sea,
     * and out of the sea under a sky that has torn.
     * Only the order is here. Where each programme is tuned in, when its way on
     * is offered and how the seam out of it looks are the journey's own `cues`
     * (src/journeys/<slug>/journey.ts); about two to five minutes each.
     */
    programmes: [
      'loop-line',
      'scenic-route',
      'skybridges',
      'switchback',
      'foundry',
      'stairwell',
      'liminal',
      'hollow-orchard',
      'natatorium',
      'stillwater-service',
      'veilbreak',
    ],

    /**
     * Seconds into the signal going (past `signal.graceSeconds`) before the way
     * on is offered. Nothing moves on by itself: the programme runs on, failing,
     * until the viewer takes the offer.
     */
    offerAfter: 4,

    /**
     * The seam out of a programme, by the shape of the cue (a journey's
     * `cues.seam.shape`), in ms. A tear (horizon, water) is a band rolling
     * through the picture and takes longer; a channel flip (void, doorway) is a
     * roll, a blank and a burst of snow. `?seam=` multiplies both, for the tools.
     */
    seam: {
      tearMs: 1800,
      flipMs: 1300,
    },

    /**
     * The wearing tape. The CRT's idle parameters ramp from fresh to worn across
     * the night: `wear` is (programme index + time on air / `programmeSeconds`)
     * over the programme count, a pure function of where the night is, and each
     * parameter is lerp(fresh, worn, wear ** curve). Noise is the idle snow's
     * amplitude; wobble the tracking (lines swaying, the foot of the frame
     * jittering); bleed the chroma smeared sideways; headSwitch the torn strip
     * at the foot of the frame (its height and its tearing); dropouts how often
     * a short white dash is lost from a line.
     */
    tape: {
      programmeSeconds: 240,
      noise:            { fresh: 0, worn: 0.2, curve: 1.5 },
      wobble:           { fresh: 0, worn: 1, curve: 1.2 },
      bleed:            { fresh: 0, worn: 1, curve: 1 },
      headSwitch:       { fresh: 0, worn: 1, curve: 1.6 },
      dropouts:         { fresh: 0, worn: 1, curve: 2 },
    },

    /**
     * One shared audio bus for the night (𐕣/audio/broadcastBus). `crossfadeMs`
     * is how long a programme's sound takes to come up, and to go when its page
     * is taken down. The shared reverb sits at `rest` between seams and is
     * retuned to the room of the seam's shape for the length of one, over
     * `retuneMs`.
     */
    audio: {
      crossfadeMs: 1400,
      retuneMs:    900,

      /** Where the programme on air is thinned to over a seam, of its level. */
      seamLevel: 0.5,
      rest:      { time: 0.05, fb: 0.35, damp: 5000, wet: 0.06 },
      rooms:     {
        void:    { time: 0.11, fb: 0.55, damp: 2400, wet: 0.22 },
        doorway: { time: 0.03, fb: 0.4, damp: 4200, wet: 0.18 },
        horizon: { time: 0.14, fb: 0.3, damp: 7000, wet: 0.14 },
        water:   { time: 0.07, fb: 0.62, damp: 1500, wet: 0.3 },
      },
    },
  },

  settings: {

    /** The resolution value that hands the render scale to the adaptive governor. */
    autoResolution: AUTO_RESOLUTION,
    storageKey:     'journey-graphics-settings-v2',
    // Earlier keys, read once so existing users keep their config. v1 saved its
    // defaults on first visit, so a v1 resolution of 0.5 and heavy effects on are
    // what nobody chose: those migrate to the new defaults (AUTO, and heavy
    // effects only where the device can afford them).
    v1Key:          'journey-graphics-settings-v1',
    legacyKey:      'liminal-graphics-settings-v1',

    /** Static defaults: what the prerender and a desktop get. */
    defaults: {
      resolution:   AUTO_RESOLUTION,
      speed:        1,
      heavyEffects: true,
      brightness:   1,
      contrast:     1,
      maxFrameRate: 60,
      gyroscope:    true,
      crt:          true,
      // (an AudioContext needs a gesture: the sound starts off until the viewer turns it on)
      audio:        false,
    },

    /** Allowed discrete choices surfaced in the settings UI. */
    resolutionChoices: [ AUTO_RESOLUTION, 0.15, 0.33, 0.5, 0.75, 1 ] as const,
    speedChoices:      [ 0.5, 1, 1.5, 2 ] as const,
    frameRateChoices:  [ 30, 60, 120, 0 ] as const, // 0 = Unlimited
  },

  governor: {

    /**
     * A measurement window is a stretch of time, not a count of frames: it
     * closes after this many seconds of real frames, whatever the rate.
     */
    windowSeconds: 0.5,

    /**
     * When the window so far is over budget by more than `farOver`, it closes
     * after this long instead (with at least `minFrames` in it), and the step
     * down may be as hard as `farStepMin` of the scale. Near the budget the
     * step is at most `stepMin` of it, after a whole window.
     */
    fastSeconds: 0.25,
    farOver:     1.5,
    minFrames:   4,
    stepMin:     0.72,
    farStepMin:  0.55,

    /** Frames kept for a window: one that fills (a very high rate) closes at this many. */
    maxFrames: 128,

    /** Frames after a move that are not counted: they are still paying the old price. */
    settleFrames: 2,

    /** Scale steps are quantised so the picture is never resized for a rounding error. */
    scaleQuantum: 0.05,

    /** Over budget by more than this fraction → step down. */
    overBudget: 1.2,

    /** Within this fraction of budget → the window counts as "holding". */
    holdBudget: 1.06,

    /** Holding windows before the first probe up, and its ceiling after backoff. */
    probeAfter:    4,
    probeAfterMax: 32,
    probeStep:     1.1,

    /**
     * One rung of the quality ladder below the scale's floor: `lod` drops by
     * this when even the floor runs over, and climbs back by it, before the
     * scale does, once frames hold.
     */
    lodStep: 0.25,
  },

  quality: {

    /** What the prerender assumes, where there is no device to ask. */
    serverProfile: { mobile: false, dpr: 1, tier: 2, lite: false, gpu: '', software: false },

    /**
     * Renderer-string patterns (case-insensitive regular expressions) that cap
     * the device tier: a GPU named here is never trusted with more, whatever the
     * CPU says. Unnamed GPUs keep the CPU's verdict. See 𐕣/quality/gpu.
     */
    gpu: {

      /** Software rasterizers: tier 0, and the lightest builds first. */
      software: [ 'SwiftShader', 'llvmpipe', 'softpipe', 'Software Rasterizer', 'Microsoft Basic Render' ],

      /** Phone GPUs a raymarch is too much for, and the old integrated ones. */
      low: [
        'Mali-(400|450|T6|T7|T8|G31|G51|G52|G57|G68)',
        'Adreno \\(TM\\) (3\\d\\d|4\\d\\d|5\\d\\d|60\\d|61\\d|62\\d)',
        'PowerVR', 'GE8\\d\\d', 'Vivante', 'VideoCore',
        'Intel.*\\bHD Graphics( [2-5]\\d{3}| [45]\\d\\d\\b|\\s*$)', 'Intel.*GMA',
      ],

      /** Capable phones and plain integrated laptops: tier 1 at most. */
      mid: [
        'Adreno \\(TM\\) (6[3-9]\\d|7\\d\\d)', 'Mali-G(7\\d|71\\d|72\\d)', 'Immortalis',
        'Intel.*(UHD|HD Graphics 6\\d\\d)', 'Radeon\\(TM\\) (R[2-7]|Vega [3-8]\\b)',
      ],
    },

    /** What a renderer may spend at each device tier (0 phone .. 2 desktop). See QualityHints. */
    tiers: [
      { msaa: 0, bloomLevels: 3, shadowMap: 512, materialSize: 256, parallax: false, mirrorEvery: 3, foliage: 0.45 },
      { msaa: 2, bloomLevels: 4, shadowMap: 1024, materialSize: 512, parallax: true, mirrorEvery: 1, foliage: 0.75 },
      { msaa: 4, bloomLevels: 5, shadowMap: 2048, materialSize: 512, parallax: true, mirrorEvery: 1, foliage: 1 },
    ],

    /**
     * Load the material library as KTX2 (ETC1S, transcoded to the GPU's block
     * format: 𐕣/delta/compressed) where the GPU has one, instead of the JPEG
     * strips. Full-size layers only; a tier-0 device keeps the JPEG path. The
     * default and the measurements are in docs/asset-library.md.
     */
    compressedMaterials: false,

    /** Highest dpr the render scale is ever derived from. */
    maxDpr: 2,

    /**
     * Render-scale bounds for the adaptive governor, in multiples of CSS pixels:
     * `maxOfDpr` is a fraction of the (capped) dpr, `maxCap` an absolute ceiling.
     *
     * A desktop starts at `startOfMax` of its ceiling, below it, and probes up
     * (a start that is the ceiling would never find out whether it was too
     * much until frames ran over; one below it costs a few seconds of a softer
     * picture on a GPU that can do more). `start` is where a phone starts
     * (the lower of it and `startOfMax` of the ceiling is used). A
     * phone starts well under its CSS resolution (a 390-wide screen at 0.6x is
     * still 234 columns of a picture that is soft by design) and is never asked
     * for more than its CSS pixels.
     */
    scale: {
      phoneLow:   { min: 0.3, maxOfDpr: 0.6, maxCap: 1, start: 0.55, startOfMax: 1 },
      phone:      { min: 0.35, maxOfDpr: 0.7, maxCap: 1, start: 0.7, startOfMax: 1 },
      desktopMid: { min: 0.4, maxOfDpr: 0.6, maxCap: Infinity, start: 0.85, startOfMax: 0.8 },
      desktop:    { min: 0.5, maxOfDpr: 0.75, maxCap: Infinity, start: 1, startOfMax: 0.8 },
    },
  },

  transport: {

    /** Upper bound on seek iterations (an hour and a half at the seek step), so `?t=1e9` cannot hang the tab. */
    maxSeekSteps: 324_000,

    /** Forward search step: coarse, because it may cover minutes in one frame. */
    searchDt: 1 / 20,

    /** Journey-seconds a single forward move may cover before giving up. */
    forwardBudget: 900,

    /**
     * The fixed step every seek walks (`?t=`, the harness, the transport's
     * backward moves), then one remainder step to land on `t`. The state at `t`
     * is a pure function of `t`, and a snapshot taken at any whole number of
     * these steps is reusable by every later seek.
     */
    seekDt: 1 / 60,

    /** Seconds of journey time between snapshots on the seek schedule: a backward seek replays at most this much. */
    snapshotEvery: 30,

    /** Snapshots kept per journey; over it, every other one is dropped (the spacing doubles), so memory is bounded and the replay stays short. */
    maxSnapshots: 240,

    /**
     * A move (a seek, a chapter, a lap) shuttles there instead of cutting: it
     * takes min + perRootSecond * sqrt(journey seconds moved) of real time, at
     * most max (a 5 s seek about 0.9 s, a minute about 1.5 s).
     */
    shuttle: { min: 0.6, max: 1.6, perRootSecond: 0.13 },

    /** How long you must be *into* a section (or lap) before going back restarts it. */
    graceSection: 1.5,
    graceLoop:    3,
    flashSeconds: 0.28,

    /** A progress sample is kept every this much of the lap. */
    sampleStep: 0.0025,

    /**
     * A backward move whose replay is estimated to take longer than this many
     * milliseconds (the steps still to walk, times the cost of a step) runs on the
     * journey's worker (src/journeys/replayWorker.ts), and the tape spins while it
     * does. A shorter replay runs here.
     */
    workerReplayMs: 30,

    /**
     * Milliseconds a replay step costs, before this page has replayed the journey
     * and measured it. The measure takes over after the first replay here.
     */
    replayStepMs: 0.02,
  },

  titleCard: {

    /** Seconds: fade in until IN, hold until HOLD, torn out by OUT. */
    fadeInAt:  1.15,
    holdUntil: 2.75,
    tornOutBy: 4,
    calm:      {
      fadeInAt:  0.8,
      holdUntil: 2.2,
      tornOutBy: 3,
    },

    /** Byte-corrupted variants, from barely damaged to wrecked. */
    variants: 6,

    /** The glitch picks a new pattern this many times a second, like a frame rate. */
    glitchFps: 24,
  },

  crt: {

    /** The idle look. Subtle by design — every journey already grades its own image. */
    idle: {
      curve:      0.055,
      aberration: 0.0022,
      scanline:   0.045,
      vignette:   0.22,
    },

    /**
     * The tube switched off, for when the CRT setting is off but the pass still has
     * to run — for the signal loss, which is a story beat rather than a display
     * treatment, or for the display grade. Curvature and scanlines go; the
     * caption, the tearing, the snow and the grade stay.
     */
    bypass: {
      curve:      0,
      aberration: 0,
      scanline:   0,
      vignette:   0,
    },
  },

  /** The shared frame (𐕣/journey/pipeline): film and output pass. */
  pipeline: {

    /** The output pass's RCAS-style sharpen when it upscales, in stops below full (0 = full, higher = softer). */
    sharpenStops: 0.4,

    /**
     * The first device tier that upscales with EASU (edge-adaptive, 12 taps)
     * instead of Catmull-Rom (5 bilinear taps): 3 keeps Catmull-Rom everywhere.
     * Tier 0 pays for the fewer taps. EASU's own edges are crisper, so its
     * sharpen is softer: `easuSharpenStops`. Measured in docs/pipeline.md,
     * "The output pass and resolution".
     */
    edgeAdaptiveFromTier: 1,
    easuSharpenStops:     1,

    /** The film's bloom chain is never shallower than this, whatever the tier says. */
    minBloomLevels: 2,

    /**
     * The pre-march (𐕣/gl/premarch, docs/pipeline.md): a coarse pass whose
     * distances seed each raymarcher's primary march. `cell` is the coarse
     * pixel's size in pixels on each axis; `safety` multiplies the cone the
     * seed must keep clear (1 is the geometry's own bound); `step` is the
     * coarse ray's step in the clear distance, under 1 so that the balls it
     * clears overlap enough to cover the cone.
     */
    premarch: {
      cell:   4,
      safety: 1.25,
      step:   0.5,
    },
  },

  gl: {

    /**
     * Defaults tuned for a full-screen raymarch: no depth, no MSAA, opaque, and
     * the discrete GPU where a laptop has two (a journey is a heavy shader).
     */
    contextAttributes: {
      alpha:           false,
      antialias:       false,
      depth:           false,
      powerPreference: 'high-performance' as WebGLPowerPreference,
    },
  },

  runtime: {

    /** Loading bar progress at each stage, and what it says. */
    loading: {
      boot:      { progress: 0.04, status: 'LOADING' },
      compiling: { progress: 0.15, status: 'COMPILING SHADERS' },
      textures:  { from: 0.6, span: 0.32, status: 'LOADING TEXTURES' },
      warming:   { progress: 0.94, status: 'WARMING UP' },
      done:      { progress: 1, status: 'SIGNAL ACQUIRED' },
    },
    maxDpr:              2, // Backing-store cap for the fixed resolution choices, as before AUTO (and the preview canvas).
    warmFrames:          3, // Frames drawn at t = 0 once the assets are in, before the clock starts.
    assetTimeoutSeconds: 20, // Seconds to wait on a renderer's assets before starting without them.
    panEpsilon:          1e-4, // Pan movement too small to be worth redrawing a paused frame for.
  },

  ui: {
    debugPanelSampleMs: 200,

    /** The typeface the canvases set type in, light: the CSS's --font-ui. */
    typeface: '"Montserrat", "Helvetica Neue", Helvetica, Arial, sans-serif',

    /** How long the bar takes to fade once loaded; the shell unmounts it after. */
    loaderFadeMs: 450,

    /** Arrow-key scrub step, as a fraction of the lap. */
    transportKeyStep: 0.02,

    /** In fullscreen, how long the chrome and the cursor stay after the pointer last moved. */
    fullscreenWakeMs: 2200,
  },

  /** The index page: a CRT in a dark room, tuned to one journey at a time. */
  index: {

    /** Backing pixels per CSS pixel, by device tier (0 = weakest), before the DPR cap. */
    renderScale: [ 0.45, 0.65, 0.85 ],
    maxDpr:      1.5,

    /** The channel's picture: a 4:3 texture the preview shader draws into. */
    pictureWidth:  384,
    pictureHeight: 288,

    /** Snow between channels, the dolly into the tube, and the glitch held at its end. */
    staticMs:     380,
    zoomMs:       1100,
    glitchHoldMs: 420,

    /** localStorage key of the channel last watched. */
    channelKey: 'wjh-index-channel',

    /**
     * Channel previews compile in idle callbacks, nearest channel first: at most
     * `previewsInFlight` handed to the driver at once, a new one started only
     * with `idleBudgetMs` of the callback left, and a callback forced after
     * `idleTimeoutMs` if the page never goes idle.
     */
    previewsInFlight: 2,
    idleBudgetMs:     4,
    idleTimeoutMs:    500,
  },

  tools: {

    /**
     * How long a tool waits for a journey's first frame before it calls the page
     * hung. It is a compile and a draw: veilbreak's is 55 s of software GL, most of
     * it on one thread, so a slower clock is all it takes to pass a minute.
     */
    readyMs: 300_000,

    /** Where `bun run dev` serves, before the base path. */
    devOrigin: 'http://localhost:3000',

    /** Port of the standalone bare harness. */
    harnessPort: 4173,

    /** Port of the dev harness (`wjh dev`, tools/harness/dev). */
    devPort: 4174,

    /**
     * The dev panel (tools/harness/dev/panel.ts): the scrubber's range in seconds,
     * the play rate in journey seconds per wall second, and how often the URL is
     * rewritten while playing (the state a reload comes back to).
     */
    dev: { scrubSeconds: 300, playRate: 1, urlEveryMs: 250 },

    /**
     * The perf lab (tools/harness/perf, `wjh perf-lab`): the port it serves on,
     * the sizes every journey is timed at, the frames in each timed batch and the
     * warm-up frames before it. A phone's run is the same run: the sizes are the
     * same on every device, so the files compare.
     */
    perf: { port: 4175, sizes: [[ 640, 360 ], [ 1280, 720 ]], batch: 30, warmup: 5, timeoutMs: 120_000 },

    /**
     * Small by default: journey.mjs frames are measurements, not portfolio shots,
     * and a 320x200 buffer resolves a popping wall just as well as a 4K one while
     * running ~40x faster. Override with --w/--h when the eye is the instrument.
     */
    defaultWidth:  320,
    defaultHeight: 200,

    /**
     * The committed probe baseline for each journey (`baselines/probe/<slug>.json`):
     * the instants `journey.mjs probe <slug> --bare --check` compares against.
     * 0–120 s every 8 s reaches every journey's first sections; a journey whose
     * ending matters to a change is probed across it by hand as well.
     */
    probe: { from: 0, to: 120, step: 8 },

    /**
     * `wjh probe --evals --check`: an instant fails when its mean scene
     * evaluations per pixel (baselines/evals/<slug>.json) grow by more than
     * `margin` of the baseline's. Counts are exact on one machine and move by a
     * step here and there across GPUs, so the margin is a few percent.
     */
    evals: { margin: 0.05 },

    /** The DOM overlays `journey.mjs hud` measures. */
    hudIds: [ 'back-btn', 'fullscreen-btn', 'audio-btn', 'settings-btn', 'fps-display' ],

    /**
     * The continuity check (src/packages/journey/continuity): a simulation is
     * walked for `seconds` at `dt`, and each channel's worst per-step change is
     * held to its median. A 'C1' channel is bounded by `bound`, a 'C0' one (may
     * kink) by `kinkBound`. The median is never taken below `floor` of the
     * channel's own range, so a plateau that moves in float noise is not motion.
     */
    continuity: { seconds: 300, dt: 1 / 60, bound: 400, kinkBound: 4000, floor: 1e-6 },

    /**
     * `wjh sweep`'s page (tools/wjh/sweep-page.ts): the plot's width in pixels
     * (each column keeps the min and max of its samples, so the file grows with
     * the width, not the duration), a channel's row height and the label column.
     */
    sweep: { plotWidth: 640, rowHeight: 34, labelWidth: 190, noteWidth: 170 },

    /**
     * The live graph overlay (`?graph=`, src/packages/devtools). Each row shows
     * the precomputed sweep for its channel around the current time (`windowSeconds`
     * wide, the playhead `playhead` of the way across) and the values the engine
     * actually used on each frame over it. `precomputeSeconds` is the least the
     * headless walk covers; it is extended on demand past the window, a slice of
     * `idleBudgetMs` at a time between frames. `agreeEpsilon` is how far apart live
     * and precomputed may be, as a fraction of the channel's own range, before the
     * row is marked (a determinism or seek bug). `capacity` frames of live history
     * are kept per channel, and `redrawHz` caps how often the overlay is painted.
     */
    graph: {
      windowSeconds:     30,
      playhead:          2 / 3,
      rowHeight:         30,
      labelWidth:        150,
      readoutWidth:      120,
      mapHeight:         14,
      redrawHz:          30,
      precomputeSeconds: 300,
      idleBudgetMs:      16,
      capacity:          4096,
      maxSeries:         128,
      agreeEpsilon:      0.02,
    },

    posters: {

      /** Where the landing-grid stills live; each journey's meta.ts imports its own. */
      dir:     'assets/posters',
      quality: 82,

      /** 16:10, the card's aspect ratio. */
      width:  1280,
      height: 800,

      /** The section each live shot waits for, and optionally the instant to seek to. */
      shots: [
        { slug: 'liminal', section: 'CRYSTAL CAVE' },
        { slug: 'stairwell', section: 'PROTEAN WEATHER BRIDGE' },
        { slug: 'skybridges', section: 'THE CURTAIN WALL' },
        { slug: 'foundry', section: 'FURNACE FLOOR|GEARWORKS' },
        { slug: 'scenic-route', section: 'THE FALL', t: 103.2 },
        { slug: 'hollow-orchard', section: 'THE NURSERY' },
        { slug: 'natatorium', section: 'TILE CORRIDOR' },
        { slug: 'switchback', section: 'THE BOARDING PLATFORM' },
        { slug: 'loop-line', section: 'THE VIADUCT', t: 87 },
        { slug: 'stillwater-service', section: 'THE LESSON POOL', t: 23.4 },
        { slug: 'veilbreak', section: 'THE CABLES UNCLASP THEIR HANDS', t: 272 },
      ],

      /** Instants the bare harness shoots at, for the journeys it is used for. */
      bare: { 'loop-line': 87, 'stairwell': 24, 'skybridges': 30, 'foundry': 140, 'stillwater-service': 23.4, 'veilbreak': 272 },

      /** Seeded into localStorage: cheap settings, because software GL runs at ~1 fps. */
      settings: {
        resolution:   0.75,
        speed:        4,
        heavyEffects: false,
        brightness:   1,
        contrast:     1,
        maxFrameRate: 60,
        gyroscope:    false,
        crt:          false,
      },

      /** Hide the chrome before the capture. */
      hideHud: '.hud, #settings-btn, #journey-loader, #journey-title-intro, #journey-section-heading, nextjs-portal { display: none !important; }',

      /** Seconds to wait for a section, and the settle after it is reached. */
      sectionTimeoutMs: 240_000,
      settleMs:         4000,
    },

    /** tools/shoot-gifs.mjs: a film of every journey, archived once a run. */
    gifs: {

      /** One folder a run under here, named <yyyymmdd><noon|eve>. */
      dir: 'assets/archive',

      /** The hour, on the machine's own clock, from which a run is the evening's. */
      eveFromHour: 15,

      /** Small: a film records what a journey looked like that day, and it is committed. */
      width:  240,
      height: 150,

      /** A frame every this many seconds of journey time, thinned to at most maxFrames. */
      everySeconds: 2,
      maxFrames:    240,

      /** The film runs through the signal's whole ramp, then this much longer on the dead channel. */
      holdSeconds: 3,

      /** How long each frame is shown, and how many colours the film's palette has. */
      frameMs: 100,
      colours: 128,

      /** A journey whose signal has not started to go by here is taken to start losing it here. */
      maxSeconds: 1500,
    },

    /**
     * The plates: the grey thumbnail of each archived frame, before quantisation,
     * written beside each film (`<slug>.plates.json`) for `wjh film-diff`.
     */
    plates: {

      /** A plate is size x size pixels. */
      size: 48,
    },

    filmDiff: {

      /**
       * Mean grey-level difference per plate pixel above which a frame counts as
       * changed. Deterministic code gives exactly zero for an unchanged frame, so
       * this only has to clear the difference between two backends.
       */
      threshold: 0.5,
    },
  },
} as const
