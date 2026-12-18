# Runtime behaviour

What the page does around a journey: input, frame rate, chrome, the opening, the transport, the CRT pass and the signal going. The code is `src/packages/journey/engine.ts` (framework-free) behind `src/hooks/use-journey-runtime.ts`.

## Looking around

Every journey steers its camera from one normalized `uPointer` (-1..1, y up),
fed by `src/packages/web/panControl.ts`:

* **pointer / touch** — absolute position over the viewport.
* **gyroscope** — device orientation is summed on top wherever the device
  reports it, so a phone pans by tilting as well as dragging. Tilt is measured
  against the pose you were holding when the readings started (and re-zeroed on
  rotation or when the tab comes back), and mapped through the screen
  orientation so "right" is right in landscape too. iOS only hands out
  orientation after a permission prompt. Gyroscope look can be enabled or
  disabled in **GRAPHICS & CONTROLS**; enabling it requests permission directly,
  while the default-on first visit still requests once on the first page tap.
* **tweening** — small moves follow the pointer immediately; a *jump* (a tap
  landing far from the last touch, a finger lifted and re-planted) is eased over
  a distance-scaled 0.16–0.5 s instead of teleporting the camera.

## Phones, and frame rate

The journeys are fragment-bound raymarches and HDR rasterizers, and a phone's GPU
is a tenth of a desktop's driving a screen with as many pixels, so the render
scale is not a constant (`src/packages/quality`):

* **AUTO resolution** (the default) hands the picture's scale to a governor (the canvas stays at display size, and the output pass upscales it with a sharp filter: `docs/pipeline.md`; the targets are allocated once, so a move costs nothing).
  It measures windows of real frame times, a window being a stretch of **time**
  (`CONFIG.governor.windowSeconds`, 0.5 s, whatever the frame rate; a count of
  frames took a second and a half to notice a slideshow). It steps the scale down
  by √(budget / frame time) when a window runs over (fragment cost is
  proportional to pixel count), at most to 0.72 of it, and **sooner when far
  over**: once the window so far is more than 1.5x the budget it closes after
  0.25 s (with at least four frames in it) and may step to 0.55, so a hopeless
  start is mended in a quarter of a second and a slightly slow one after half
  a second, gently. Between 1.06x and 1.2x of the budget nothing is done, and
  the first two frames after a move are not counted (they still pay the old price).
  A move costs nothing to make (the targets are kept, `docs/pipeline.md`), so how
  often it moves is only a question of how well it measured. It probes back up 10%
  at a time once frames have held the budget for four windows (two seconds). A probe
  that costs more than there was is reverted (at once, when it is far over: a probe
  that misses a vsync reads as twice the budget) and the next waits twice as long, up
  to 32 windows, so a device exactly at its limit settles instead of hunting. The
  tests step it through synthetic frame-time traces (`governor.test.mjs`): a GPU a
  quarter too slow, one exactly at its limit, one with headroom, a hitch, a hidden tab.
  **A desktop starts below its ceiling** (`startOfMax`, 0.8 of the largest scale;
  a phone starts where it always did, `start`) and probes up: a start at the
  ceiling would never find out it was too much until frames ran over, one below it
  is a few seconds of a softer picture on a GPU that can do more. `?budget=N`
  (`DebugParams.budget`) sets the frame rate the governor holds in place of the
  setting's, to watch it: `?budget=240` makes any machine over budget and the scale
  walks down, `?budget=1` the other way; with `?debug=1`, `window.__journeyDebug.governor`
  carries `scale`, `lod`, `checker`, `tier` and `software`.
* **Device tiers** set the starting point and the knobs a renderer reads from
  `frame.quality`: on a phone the scale starts around half of CSS resolution, MSAA
  is off and the bloom chain is three levels deep; heavy effects default off, and
  so does the 60 fps cap (tier 0 is capped at 30, so the governor keeps more
  resolution and frames arrive evenly). The tier is the CPU's and the browser's
  verdict capped by **the GPU's own name** (`𐕣/quality/gpu`, patterns in
  `CONFIG.quality.gpu`), read once from a throwaway context: a Mali-G52 or an
  Adreno 610 is tier 0 however many cores the phone has, an Intel HD 4000 laptop
  is tier 0 and starts at the lite builds, a software rasterizer is tier 0 (by its
  name, or because the browser would make the context only without the
  performance caveat: `𐕣/gl/context` asks for `failIfMajorPerformanceCaveat`
  first and makes it again without if that fails, marking the context
  `isSoftwareContext`; the engine then takes the device for tier 0 with the lite
  builds, `markSoftware`, and `debugState().governor.software` says so). The
  lite builds start wherever the device is a phone or its GPU is tier 0; a frozen
  `?t=` frame starts at the full build everywhere unless `?tier=0` says otherwise.
  Journeys ask for the discrete GPU (`powerPreference: 'high-performance'`).
* **The frame loop** delivers real elapsed time even when capped — it used to
  hand a fixed 1/fps step to every frame, so a device managing 20 fps under a 60
  cap played every journey at a third of its speed — and tolerates rAF jitter, so
  a 60 cap on a 60 Hz display no longer drops frames that arrive 0.1 ms early.
* **Nothing composites that need not.** The display grade rides on the CRT pass
  instead of a CSS filter on the canvas (a full-screen compositing pass per frame
  at native resolution); a section heading's canvas is unmounted once it has torn
  out; the scanline layer is left off on a low-tier phone; the transport bar and
  the FPS readout write to the DOM directly instead of re-rendering React sixteen
  times a second; and a paused journey stops drawing until something it shows
  actually changes (the last frame stays on the canvas).
* **Below the floor, quality goes before frames do.** When the scale is at the
  governor's floor and frames still run over, a renderer that has the checkerboard
  (`raymarch`'s `checkerboard`: liminal and skybridges) takes that rung first
  (`governor.checker`: half the pixels march each frame and the rest are moved
  from the last, `docs/pipeline.md`); then, if frames still run over, it lowers
  `lod` (0..1, a rung of `CONFIG.governor.lodStep` per window); once frames hold it
  climbs back, `lod` first, then the checkerboard, then the scale. A probe that
  costs too much is reverted, whichever rung it was. Every frame carries it (`FrameUniforms.lod`, the
  `uLod` uniform, `𐕣/glsl/lod`): each raymarcher spends it on its march
  budget (`lodSteps`, under half the steps at 0; liminal and the orchard, which
  step short, keep more with `lodShare`), and liminal on its shadow and its two
  reflection marches, which a cut makes a miss rather than a surface. At 1 the
  frame is exactly what it was. `?lod=` holds it, for the tools; a frozen `?t=`
  frame is at 1, and never a checkerboard (`?checker=1|0` holds that rung on a live page).
* **The heaviest shader has a light build.** Phone compilers inline every call
  and unroll every short loop, so the liminal raymarcher, whose `map()` is
  reached from thirty-odd places once its normals, AO taps and two reflection
  marches are counted, came out too big for some of them to build at all (a
  black screen on Chrome for Android). Phones get its `LITE` build: the march
  only as long as heavy-effects-off already made it, three AO taps shared by
  every lit branch, and reflections taken from the room's own colour instead of
  marched for. About eight copies of `map()`, and three times the frame rate.
  Anything else builds the full shader and falls back to `LITE` if its compiler
  refuses.
* **Programs compile side by side.** Every program a renderer draws with is
  handed to the driver before any is waited on (`createProgramSet` in
  `src/packages/gl`, with `KHR_parallel_shader_compile` enabled on every
  context), so a driver that compiles in parallel builds the scenic route's
  twenty-five at once instead of one after another; a set that fails leaves
  none of them behind.
* **A shader that will not compile says so.** The loading bar shows the
  compiler's own first line (`src/packages/gl`'s `takeGlFailure`), selectable, so a phone
  with no console can still say what went wrong.
* **A lost context comes back.** A phone takes the GL context back when it wants
  the memory; the runtime asks for it back and rebuilds the renderer when it
  returns, instead of leaving the canvas black.

## The page

The canvas is always the viewport — `100vw` × `100vh` (the dynamic height where a
browser has one, so a phone's toolbars never cover it) — and a `ResizeObserver`
re-fits the backing store (display size: CSS size times the capped device pixel ratio) whenever that box changes: a rotation, a resized window,
fullscreen. The resize is applied by the next frame, just before it draws, since
resizing clears the canvas and a cleared canvas between a frame and its paint is a
flash.

**Fullscreen is the picture alone**: every piece of chrome (`.hud`) fades out and
stops taking the pointer, which is for looking around. Keyboard focus brings a
control back; Esc brings them all back.

**Panning is the same everywhere**, the way the poolrooms always did it: the view
swings away from the pointer sideways (pointer or phone to the right, and it turns
left) and follows it up and down. The shaders all look *toward* `uPointer`; the
one inversion is in `use-journey-runtime`.

**Pause** (❚❚ on the transport, or space anywhere but a text field) holds the
clock: the simulation stops stepping, the audio context is suspended where it
is, and the frame stays up — it can still be looked around, and the transport
still jumps and scrubs while paused.

## The query string

The debug parameters (`docs/tooling.md`, "Where the parameters are read") come
from Next's `useSearchParams`, so every page that reads them is under a
`<Suspense>` boundary: under the static export the prerender cannot see the
query, and the boundary's fallback is what the HTML shows until the page is live
(the loading bar on a journey and the broadcast, the index's room on the index).
Nothing below the React layer reads `location.search`.

The query string travels with every in-app navigation. A journey's back link, the
index's ENTER and menu navigation and the asset library's back link all append the
current query (`useQueryHref`, `useQueryNavigate`), so `?debug=1&tier=0&hud=0` set
once on the index stays on in the journey it opens and on the way back.

## The opening, and the headings

A journey's page opens in three beats, none of them under `?t=` or `?hud=0`:

1. **the loading bar** (`src/components/JourneyLoader`). It is in the prerendered
   HTML, so it is up before any script has run, and it moves by stage — the
   scripts, then *compiling shaders* (painted first, then the context and the
   renderer are built: the stretch that blocks the main thread, which is why a
   highlight sweeps the bar as a compositor-only animation), then *loading
   textures* by the renderer's `progress()` while its `ready()` is false, then a
   few frames *warming up* at t = 0. The journey's clock holds at zero until then,
   so it starts when it can be seen.
2. **the title card** (`src/components/GlitchTitle`, `src/packages/web/glitchTitle.ts`): the name fades
   up out of black with the tagline under it, holds, and then the signal carrying
   it fails — the black tears away in bands, the title's channels separate and its
   slices slide sideways, and its bytes go bad (copies at offsets that are not
   multiples of four rotate the channels, rows smear, bits flip, 8×8 blocks
   posterise like a codec that lost its residuals). The corrupted variants are
   built one per frame during the hold, so the card never stalls a frame, and its
   clock is its own frames. A tap or a key skips to the tear-out; reduced motion
   gets a plain fade.
3. **the journey**, with a **section heading** each time the section changes —
   the same type and the same failure, smaller and quicker, with no black behind
   it: the section's name, and its lap under it as the tagline. It is announced on
   play and on a jump, never mid-scrub, and once it has torn out it is gone from
   the middle entirely; the section stays named on the transport, next to the play
   state.

## Keyboard

Bound on `window` by `JourneyKeys` (`src/hooks/use-journey-keys.ts`) while the journey is live (not under `?t=`, and not during the opening). The key map is `CONFIG.keys` (physical key codes); what a press means is `𐕣/web/keymap`. A key whose target is a field, a slider or an open dialog is left alone; every key that is handled is `preventDefault`-ed.

| key | does |
| --- | --- |
| Space | pause / resume (acts on keydown; keyup is swallowed so a focused button is not clicked too) |
| ArrowLeft / ArrowRight | seek back / forward `CONFIG.keys.seekSeconds` (5 s) |
| Meta + ArrowLeft / ArrowRight | previous / next loop. "Loop" is the transport's lap (`prev-lap` / `next-lap`). Checked before the plain arrows |
| 1 2 3 4 | playback speed 0.5, 1, 1.5, 2 (the same values the settings panel offers) |
| W A S D | look around: up, left, down, right |
| G | show or hide the graph overlay (`?graph=`, see `docs/tooling.md`) |
| [ ] | the overlay's previous / next page of channels |

Seeking forward steps the live simulation; seeking back replays a fresh one from the nearest snapshot (`transport.skip`), like every other jump. Looking is a third input to the pan control beside the pointer and the gyroscope: held keys push the offset toward `CONFIG.keys.lookLimit` at `lookPushRate` and it eases back at `lookReturnRate` on release. The offset is added in output space, so D looks right regardless of the pointer inversion.

`?debug=1` publishes `window.__journeyDebug` every live frame with `time`, `paused`, `speed` and `pan` (the look input as the shaders receive it), which is how every binding is checked from a driver.

## Frame listeners

The engine tells its observers what it drew: `engine.onFrame(listener)` calls the
listener once after every drawn frame, live or frozen (`?t=`), and returns the
unsubscribe. A frame that is held (paused, and nothing moved) draws nothing and
tells no one. The listener gets one `FrameTick` (`time`, `frozen`, the frame's
`custom` uniforms and `marks`) that the engine rewrites each frame, so a listener
that keeps anything copies it. The graph overlay is the one listener; it records
into its own rings and paints at most 30 times a second. Nothing else in the
engine is read through this hook, and it allocates nothing per frame.

## The toolbar and the settings panel

The top bar (`JourneyToolbar`) holds the back link, mute (journeys with a soundtrack), fullscreen and settings, then the FPS readout. Every button is an inline SVG icon with an `aria-label` and a tooltip (`ToolbarButton`): a manual popover anchored to the button with CSS anchor positioning where the browser supports it, a plain CSS tooltip otherwise. It shows on hover and on keyboard focus. The bar is `.hud`, so fullscreen hides it (and the cursor) and keyboard focus brings it back, as does moving the pointer, for `CONFIG.ui.fullscreenWakeMs` after it last moved or while it rests on the chrome (`hooks/use-chrome-wake`). The mute button turns `settings.audio`, kept with the other settings (and in the settings panel as SOUND), and a journey starts with its sound as that says (the broadcast carries its own across seams); at phone width the buttons keep a 40 px hit area and the bar respects the safe-area insets.

The settings panel is an `<aside role="dialog">` fixed to the right edge over a fixed full-viewport backdrop, portalled to the body so nothing on the page can sit above it. A click on the backdrop closes it, Esc closes it, focus moves in on open, Tab is trapped inside it and focus returns to the gear (`use-dialog-focus`).

## The transport, and the CRT

Every journey carries a tape deck (`src/components/JourneyTransport`), driven by
`src/packages/journey/transport.ts`:

* **❚❚** — pause / play (space does the same). The line beside the buttons reads
  the state and the section: `▶ PLAY  LAP 2 · THE VIADUCT`.
* **◀◀ / ▶▶** — previous / next *chapter*: the start of the section. ◀◀ restarts
  the chapter you are in, or goes one further if you have only just entered it.
* **every move shuttles** — a chapter, a lap and the ←/→ seek run the playhead to
  where they are going over `CONFIG.transport.shuttle` (0.6 s plus 0.13 s per
  root second moved, at most 1.6 s), eased, with the tape spinning and the clock
  held, and settle with the flash. The destination is known first (behind, from
  the log; ahead, from a probe simulation made from the live one's snapshot). A
  seek pressed again while one runs carries it on.
* **⏮ / ⏭** — the start of this lap / the next lap.
* **the bar** — press, drag, or tap anywhere on it to scrub through the lap; arrow
  keys step it when focused. The ticks are the section boundaries.

The hard part is that a journey is an *integrator*, not a timeline — `z += speed(z)
* dt`, with speed depending on where you already are — so a time cannot be jumped
to, only replayed (`seekSimulation`, `src/packages/journey/seek.ts`). The transport decides
which `t` to replay to, and forward and backward are asymmetric on purpose:

* **forward** — the destination is not known in advance, so the live simulation is
  stepped fast, in one frame, while the run's marks are watched until it gets there.
* **backward** — the destination *is* known, because time only ever starts at
  zero. Everything behind the playhead was watched on the way out: a log of when
  each section began, and a track of where along the lap every instant was. Going
  back reads the log (or interpolates the track, for a scrub) and replays a fresh
  simulation to that time.

A cut lands on exactly the timestamp it left from, because every seek walks the
same fixed schedule: whole steps of `CONFIG.transport.seekDt` (1/60, the same step
`?t=` takes), then one remainder step that lands on `t`, rather than stepping
until it overshoots. That schedule is also what makes going back cheap. Every
simulation can `snapshot()` and `restore()` its state as plain data (the run adds
its ending clock), and each replay leaves a snapshot every
`CONFIG.transport.snapshotEvery` (30) seconds behind it in a `SnapshotCache`; the
next backward move or scrub restores the nearest one at or before its target and
replays at most that much, whatever the time (to the one-hour mark and back to
the half-hour is milliseconds, not seconds). At most `maxSnapshots` are kept
(over it every other one goes and the spacing doubles), and the result is the
walk from zero bit for bit: `src/journeys/contract.test.mjs` checks it for every
journey. A scrub applies at most once per frame, the latest pointer position
winning, so a fast drag never queues replays.

**A long replay runs on a worker.** A backward move estimates its replay: the
steps still to walk from the snapshot, times the cost of a step (`replayStepMs`,
20 µs to start; then the measure, an average of this page's own replays). Above
`CONFIG.transport.workerReplayMs` (30 ms) the replay goes to the journey's worker
instead: `src/journeys/replay.worker.ts` loads the journey by slug and runs
`src/packages/journey/replay.ts`, the same function the main thread would run
from the same snapshot, and returns the state at `t` and the snapshots it left
(`replayOnWorker`, `src/journeys/replayWorker.ts`). The transport does not wait
on the main thread while it works: it shows the tape spinning (`scrub` mode, so the
engine holds the clock and the audio is silent), ignores moves until the state
lands, then adopts it. A failed or absent worker replays on the main thread, so
the move happens either way. The worker's state is restored with
`restore()` and is the walk's own state bit for bit (`src/journeys/replay.test.mjs`
checks it for every journey with a simulation, from a snapshot and from zero, and
the frame it shows). A short move never leaves the thread.

Checked in the static build (`next build`, headless Chromium on SwiftShader,
loop-line, `debug=1` at tier 2): from 0 s, 120 right-arrow presses to 601.9 s, then
116 left-arrow presses back to 21.9 s (a 5 s step, so 20 s is not on the grid
from here). Of those moves, one was a worker job (596.9 s, from zero, the first
move); the rest replayed from snapshots on the main thread. The paused frame's
uniforms JSON at 21.90000000000032 s is identical to a fresh `?t=21.90000000000032`
load.

`src/packages/gl/outputPass.ts` is the last pass of the pipeline, shared by every journey: it samples the finished picture directly (the film's result, or the scene itself) and draws it to the canvas. Plain, it is a copy (same size) or a sharp upscale (Catmull-Rom plus an RCAS-style sharpen); with the CRT it adds tube curvature, chromatic offset, aperture mask, vignette, the tape treatment the transport plays over the top, and the display grade (brightness, contrast), so the canvas never needs a CSS filter. Nothing draws to the default framebuffer and nothing is copied from it: the pass reads a texture. The shader is GLSL ES 3.00 in the one WebGL 2 context.

The tube is suppressed under `?t=` (the output is then a 1:1 copy), so `tools/journey.mjs` stays
deterministic. The CRT can be switched off in Settings; the pass still runs, as a copy or an upscale, for the display grade and the signal going.

## The signal going

Every journey now either ends somewhere it never leaves — the stairwell's
purgatory, the switchback's fall, liminal's abyss, the orchard's compost — or laps
until the lapping has stopped meaning anything. All of them used to just continue
at full picture quality, which reads as "the demo is still running" rather than as
the end of something. `src/packages/journey/signalLoss.ts` is what marks it.

Eight seconds into that state the picture starts to fail; it takes fifteen more to
arrive; and it never recovers, settling at a weak, torn, colourless signal rather
than at black. A warning caption fades up, and eight seconds later a dB meter
drops in under it with the reception falling away.

Three things about it are worth knowing before touching it.

**The caption is composited in GL, not DOM.** `src/packages/gl/outputPass.ts` draws the picture
warped, so anything in DOM ends up flat and square
on top of a curved, torn, fringed picture — which gives the whole effect away in
one frame. `src/packages/journey/signalOverlay.ts` draws to a 2D canvas instead, and the pass samples
it at the same warped uv and through the same chromatic offset as the scene. It
takes only a third of the tearing and none of the lost vertical lock, because a
warning is generated at the receiver rather than transmitted, and at full amplitude
the words stop being words.

**Everything is a pure function of simulation state, because `?t=` is.** The
obvious implementation — a wall-clock accumulator in the shell — cannot work:
`seekSimulation` replays a simulation from zero without the shell observing, so the
loss would vanish on every seek. Instead the run's `EndingClock` (`src/packages/journey/ending.ts`) counts the seconds
in the ending, on the one clock every journey is stepped by (the settings-scaled `dt`, not a step a
simulation caps for itself), wherever the simulation is stepped, and they arrive as `JourneyMarks.signalAge`; the dB trace is
sampled from `dbAt()` per column rather than kept as a scrolling history for the
same reason. Two `shot`s of the same `?t=` are byte-identical, graph included.

**It is not behind the CRT setting.** The pass runs whenever the signal is going,
with the tube's curvature and scanlines zeroed (`CRT_BYPASS`) if the setting is
off. The setting governs a display treatment; this is a story beat.

Which journeys, and when: each declares its `ending` in its timeline. A `section` ending (stairwell, switchback, liminal) triggers on entering the section it never leaves; an `event` ending (foundry, the orchard) when the simulation says `ended()`; a `laps` ending on a per-journey lap count in
`CONFIG.signal.lossLaps` (loop line 5, skybridges 2 after a 40 s hold, scenic route 3, natatorium 5, stillwater 3)
standing in for an ending they do not have. The veilbreak's is a `laps` ending too, three with a 12 s hold, declared in its own
timeline with `stops: true`: the walk stops where the third lap ends, and the hold is the unravelling: the picture coming apart before the signal's clock starts.

One trap, already paid for: anything that hashes on time must wrap the clock
first (`tickAt` in `src/packages/gl/outputPass.ts`). These journeys run for an hour, and `hash()` takes
`sin()` of a dot product — feed it an unwrapped clock and the argument runs past
what a highp float carries, `sin()` stops varying, and the noise freezes into a
constant. A constant offset does not read as noise; at signal-loss amplitudes it
subtracts the entire picture.

## The index, and its channels

`/` is a CRT in a dark room (`src/packages/web/crtRoom.ts`, its picture in `crtRoomShader.ts`; the React side is `components/CrtIndex.tsx` and `hooks/use-crt-room.ts`). Each channel shows its journey's `meta.preview`, a self-driving ES 1.00 shader that reads only `iTime`, `iResolution` and `uPointer` (the lint holds it to that, `tools/glsl-lint.ts`) and draws into a 384 × 288 picture.

* **Compiled ahead, in idle time.** The room is created with every channel's preview queued. Idle callbacks (`requestIdleCallback`, forced after `CONFIG.index.idleTimeoutMs`, a timer where it does not exist) start them nearest channel first, around the ring from the one tuned, at most `previewsInFlight` at a time, and start a new one only with `idleBudgetMs` of the callback left. With `KHR_parallel_shader_compile` (enabled by `createContext`) the driver compiles them side by side and the callbacks poll `COMPLETION_STATUS_KHR`; without it a compile is one task, and runs in the callback that starts it. A linked preview is drawn once, one pixel wide, in the same idle time, so the driver's first real draw is not in a frame either.
* **Snow until it is ready.** A channel whose preview is still queued or compiling keeps the snow up (the static holds at full) until it links, then the snow decays as usual. A preview that fails to link draws black, as it always did.
* **The frame is never the compiler's.** The only work in a frame is the tuned preview's draw and the room's; `tune` only moves the channel and the snow.

## The late broadcast

`/broadcast` (channel 00 on the index, THE WHOLE NIGHT) plays every journey as
one night on the index's set, in the running order of `CONFIG.broadcast.programmes`:
up through the surface to the sky (the loop line, the scenic route, skybridges),
then down without stopping (the switchback, the foundry, the stairwell), and
under (liminal, the hollow orchard, the natatorium) to the sea the stillwater
service fades into, and out of the sea onto the road under the veilbreak's torn
sky, where the night ends in a white city whose sky tears. After the last, channel
one comes back.

* **The cues are the journey's.** `CONFIG.broadcast.programmes` is only the
  running order (slugs). Each journey's definition carries `cues`: `entry: { lap }`
  (where it is tuned in), `exit` (`'signal'`, or `{ section }`) and `seam: { colour,
  fog, shape }`; the broadcast reads them from the programme on air.
* **Tuned in late.** Each programme starts at the beginning of lap `cues.entry.lap`
  (`𐕣/journey/tuneIn` walks a fresh simulation there and hands the engine
  the simulation itself, so nothing is replayed twice), with the wear its laps
  have built up already on screen, and runs into its ending: two to five minutes
  each.
* **Nothing moves on by itself.** When a programme reaches its `cues.exit` (for
  `'signal'`: its signal has been going for `CONFIG.signal.graceSeconds +
  CONFIG.broadcast.offerAfter` seconds; for `{ section }`: its marks reach that
  section) the engine's marks say so (`EngineHost.onMarks`, every live frame), and the way on is offered: a button naming
  the next programme. The programme runs on, failing, for as long as the viewer
  leaves it. The offer also fetches the next programme's code and tunes it in,
  so the click costs only the swap: `𐕣/journey/warm` also builds its whole
  pipeline in a throwaway 16-pixel context (never on a phone) and draws one frame, so
  the real engine's compile finds its programs in the driver's cache. The button
  is not `.hud`: it stays in fullscreen, because nothing moves on without it.
* **The seam.** Taking the offer runs the CRT pass's seam (`𐕣/journey/seam`,
  `EngineHost.seam`, drawn by `𐕣/gl/outputPass` on the GPU over the same snow
  and tube; nothing in the DOM) in the shape of the outgoing programme's
  `cues.seam`, coloured and fogged by it, for `CONFIG.broadcast.seam` (ms):
  `horizon` and `water` are a **tear** (`tearMs`): a band of torn lines rolls through
  the picture, from the top down for the horizon and from the bottom up for
  water, and behind it the picture is gone into the cue's colour, fog and snow;
  `void` and `doorway` are a **channel flip** (`flipMs`): the picture rolls and
  tears with its chroma smeared, goes blank (the void in the cue's colour, the
  doorway collapsed to a slit of its light), and bursts into snow. Both end in
  snow in the cue's fog, which covers the swap: the next programme's page takes
  over then (its loading bar, its title card out of black, its sections). If the
  next programme is not ready by the seam's end the snow holds. `?seam=` slows
  the seam by a factor, for the tools.
* **The tape wears.** Across the night the CRT's idle tape parameters ramp
  from fresh to worn (`𐕣/journey/tape`, `CONFIG.broadcast.tape`): snow (`noise`),
  tracking `wobble` (lines swaying, the foot of the frame jittering), chroma
  `bleed`, the `headSwitch` strip torn along the foot of the frame, and `dropouts`
  (short white dashes lost from a line). `wear` is (programme index + seconds
  on air / `programmeSeconds`) over the programme count, a pure function of the
  programme and the journey time, so `?p=` gives the same tape on every load;
  each parameter is `lerp(fresh, worn, wear ** curve)`. The tube is off under
  `?t=` and so is the tape; with the CRT setting off, so is the tape (the seam
  is not: the swap still has to be covered).
* **Sound carries across.** A programme that follows one the viewer was
  listening to starts with its sound on (the click that took the offer is the
  gesture an AudioContext needs); a programme without a soundtrack passes the
  setting through untouched.
* **One audio bus for the night** (`𐕣/audio/broadcastBus`, `CONFIG.broadcast.audio`).
  The broadcast installs it for as long as the page is up; `JourneyAudio` then
  sends its master into a *lane* instead of the speakers (the programme's own
  context writes into a MediaStream, the bus's long-lived context carries it in).
  A journey's own graph is not changed (without a bus the master goes to
  `ctx.destination` as ever, and the audio gate's logs are identical). The
  lanes sum into one master, beside one shared reverb (`𐕣/audio/room`) that sits
  at `rest`. At a seam the programme on air is thinned (to `seamLevel`) over the
  seam and the reverb is retuned to the room of the seam's shape
  (`audio.rooms.<shape>`, over `retuneMs`); when the next programme's lane
  opens the reverb goes back to rest. A programme's lane fades in over
  `crossfadeMs` on an equal-power curve and, when its page comes down, fades
  out on the same one while the next fades in: its context is closed only after.
  `src/packages/audio/broadcastBus.test.mjs` records it on a fake context.
* **Addressing it.** `?p=3` starts the night at the third programme; `?t=`
  holds an instant of the programme on air exactly as on its own page (replayed
  from zero, never tuned in), so every tool works on it unchanged.

One programme is on the canvas at a time, in one context: a phone that can
hardly hold one journey's targets and textures is not asked to hold two. What
the plan called the second deck is the prefetch: the next programme's chunk is
loaded and its simulation walked while the offer is up.
