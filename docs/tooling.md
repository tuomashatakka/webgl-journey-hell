# Tooling

Everything that drives a journey from a shell is one command, `wjh`, in `tools/wjh/`
(`bun run wjh <command>`). It has one argument parser, one browser launcher, one
URL builder, one ready-wait and one pixel reader, and it validates every slug
against `src/journeys/catalog.ts`. `tools/journey.mjs` is a shim that forwards
to it, for the older notes that quote it.

## Debugging a journey

A journey is a clock, so everything interesting about it — which room you are in,
how flooded it is, how far a doorway has assembled — is a function of elapsed
time. Every journey therefore accepts a set of query parameters, honoured
centrally by the journey shell (`JourneyShell`), that let you ask for one exact moment:

| param | meaning |
| --- | --- |
| `?t=42.5` | seek to 42.5s of journey time and hold there |
| `?debug=1` | overlay the live state and publish `window.__journeyDebug` (on by default with `?t=`) |
| `?dt=0.008` | the seek's fixed timestep (default 1/60) |
| `?hud=0` | hide the chrome, for a clean plate |
| `?w=1600&h=900` | exact size of the canvas and of the scene target (the output is then a 1:1 copy), ignoring dpr and the resolution setting |
| `?res=1` | resolution scale override: the scene target's scale (the canvas stays at display size) |
| `?pointer=0.3,-0.2` | hold the pan offset, to look somewhere other than straight ahead |
| `?lod=0.5` | hold the quality ladder (0..1; the governor's below the resolution floor): the raymarchers' step budgets and liminal's shadow and reflections. A frozen `?t=` frame is at 1 unless this says otherwise; `wjh --lod=` forwards it |
| `?ktx2=worker` (or `1`), `?ktx2=main`, `?ktx2=0` | the material library from its KTX2 pages, transcoded in a worker, on the main thread, or not at all, whatever `CONFIG.quality.compressedMaterials` says (`docs/asset-library.md`); `wjh --ktx2=` forwards it |
| `?seam=6` | slow the broadcast's seams (`/broadcast`) by that factor, 1 to 20, so a slow headless browser can catch one (`docs/runtime.md`, "The late broadcast") |
| `?checker=1` | hold the governor's checkerboard rung on (0 off) on a live page of a journey that has it (liminal, skybridges); a frozen `?t=` frame is never a checkerboard (`docs/pipeline.md`) |
| `?tier=0` | render as a device tier (0 phone, 1 mid, 2 desktop): its MSAA, bloom depth and the renderers' tier branches. A frozen `?t=` frame is tier 2 unless this says otherwise, so a URL is the same pixels on every machine |
| `?graph=1` or `?graph=uCam,uWalk` | the live graph overlay (see **Graph overlay** below): every channel that fits, or only the channels whose label starts with one of the prefixes. `G` toggles it, `[` and `]` turn its pages |
| `?diag=1` | link every named build of a shader and say which did, drawing nothing (`docs/pipeline.md`) |

```
/journeys/natatorium?t=30&w=1200&h=760          # the frame 7m before a join
/journeys/natatorium?t=30&hud=0&debug=0         # ...as a clean plate
```

`?t=` **seeks rather than jumps**, replaying the simulation from zero in fixed
increments (whole steps of `?dt=`, default `CONFIG.transport.seekDt`, 1/60, then
one remainder step that lands on `t`; the transport takes the same steps, from
the nearest snapshot). An integrating journey cannot be jumped — natatorium advances
`dist += speed * dt` and its speed depends on how deep the water is where it
already is — so the only way to know where `t` seconds puts you is to walk it,
and a fixed `dt` is what makes walking it reproducible. The same URL renders
byte-identical pixels across reloads and machines.

`document.documentElement.dataset.journeyReady` flips to `"1"` only once the
seeked frame is actually on the canvas, so a driver can wait on it instead of
sleeping and hoping:

```js
await page.goto(url)
await page.waitForSelector('html[data-journey-ready="1"]')
await page.screenshot({ path: 'shot.png' })
```

The overlay prints the uniforms grouped as the `vec4`s they are uploaded as,
which is usually the fastest way to find out that a value you believed was
varying is in fact pinned.

### Where the parameters are read

The app reads the query with Next's `useSearchParams`, in `src/hooks/use-debug-params.ts`,
and parses it with `readDebugParams(search)` in `src/packages/web/debugParams.ts`. That
parser is a pure function of its argument: it never reads the URL. The runtime
hands the result to the engine as the host's `debug()`; the engine passes it to
the pipeline, and a renderer's `create(gl, debug, …)` and `createMaterialArrays(gl, debug)`
take it as an argument. The bare harness (`tools/harness/entry.ts`) passes
`location.search` itself. A route that reads the query is under a `<Suspense>`
boundary, because the static export prerenders the page without one: the fallback
is the loading bar (a journey, the broadcast) or the index's room, so the prerendered
HTML is the same as it was. `?diag=1` is a parsed field, read the same way.

### The query travels with every page

Every in-app navigation carries the current query string along: the journey's
back link, the index's ENTER and menu navigation, and the asset library's back
link go through `useQueryHref` and `useQueryNavigate` (`src/hooks/use-query-href.ts`,
`src/hooks/use-query-navigate.ts`; the link is `components/QueryLink`). So a query set
once stays on for the whole visit:

```
/                       ?debug=1&tier=0&hud=0   the index
/journeys/switchback    ?debug=1&tier=0&hud=0   ENTER: the journey, same query
/                       ?debug=1&tier=0&hud=0   the back link
```

The one page that ignores the debug parameters is the asset library's canvas,
which lays its spheres out at the device's own tier; its links still carry the query.

## The `wjh` commands

`bun run wjh --help` lists them. Every journey command takes a slug from the
catalog (or `previews`, the landing page's preview shaders) and these flags:

* `--bare` (the default) bundles the journey's own renderer and simulation and
  serves them on a plain canvas with no dev server (see below). `--dev` seeks the
  Next dev server on `localhost:3000` instead (`bun run dev` first).
* `--gl=gpu|swiftshader` picks the GL backend. The default is SwiftShader on
  Linux, where the tools almost always run in a container with no GPU; `JOURNEY_GL`
  does the same from the environment.
* `--mobile` opens every page as a phone: Playwright's `isMobile`, touch, a phone
  user agent and a 390×844 viewport. It is the browser's phone, not the journey's
  phone build: that is `--tier=0`.
* `--w=` and `--h=` set the backing store (default 320×200, `CONFIG.tools`).
* `--u.name=value` overrides a uniform on the bare harness.
* `--def.NAME=value` adds `#define NAME value` to every fragment shader the page builds, and `--build=N` keeps only a renderer's Nth build (heaviest first). See the dev harness below.

```
bun run wjh shot    natatorium --t=30 --out=/tmp/a.png [--full]
bun run wjh film    natatorium --from=26 --to=34 --step=0.5
bun run wjh checker liminal --at=30,100 --seconds=3 --fps=30 --w=320 --h=180 --out=/tmp/c   # the checkerboard rung against whole frames
bun run wjh upscale liminal --at=40,100 [--k=2]            # Catmull-Rom against EASU, measured against the full-size frame
bun run wjh scale   liminal --t=40 [--scales=1,0.75,0.5,0.62,0.9,0.35,1]   # the governor's moves: no reallocation, the same picture as a fresh allocation
bun run wjh probe   natatorium --from=0 --to=60 --step=2 [--json]
bun run wjh probe   natatorium --check            # against baselines/probe; exit 1 on any change
bun run wjh probe   natatorium --update           # rewrite that baseline
bun run wjh probe   natatorium --evals [--from --to --step] [--out=dir]   # scene evaluations per pixel + heatmaps
bun run wjh probe   natatorium --evals --check    # against baselines/evals; exit 1 on growth
bun run wjh scan    natatorium --from=4 --to=24 --step=0.4 [--json[=path]]
bun run wjh uv      natatorium --t=30
bun run wjh hud     natatorium --from=0 --to=60 --step=2 [--json]
bun run wjh fps     natatorium --at=11,24,48 --w=1200 --h=760
bun run wjh contact loop-line --at=10,40 --cols=4 --out=/tmp/sheet.jpg
bun run wjh glsl    stairwell                     # exit 1 on any shader error
bun run wjh glsl    previews
bun run wjh glsl    dump [--out=/tmp/wjh-glsl]    # every build's assembled GLSL, one file each, no browser
bun run wjh stats   [--check]                     # shader sizes and map() call sites
bun run wjh film-diff loop-line [--since=20261112eve]
bun run wjh posters [slug…] [--dev]               # assets/posters/<slug>.jpg
bun run wjh ui                                    # assets/screenshots/app-*.png (needs bun run dev)
bun run wjh gifs    [slug…] [--all] [--stamp=…]   # the archive, see below
bun run wjh sweep   <slug> [--to=300] [--dt=1/60] [--json]   # uniforms and marks over time, see below
bun run wjh dev     <slug> [--port=4174]          # the dev harness: watch, hot-swap, panel (see below)
bun run wjh perf-lab [--lan]                      # the perf lab for a device (see below)
bun run wjh perf-lab --auto --out=<file.json>     # the same, headless: the proof run
bun run wjh new     <slug> --title="NAME"         # a whole scaffold journey (docs/adding-a-journey.md)
```

`node tools/journey.mjs <same arguments>` still works: it forwards to `wjh`.

**`--bare` needs no dev server.** `tools/harness/serve.mjs` bundles the
journey's own renderer and simulation with bun (the `𐔆` and `𐕣` aliases resolve, Δ's images go through bun's file loader) and serves them on a plain
canvas that speaks the same protocol — `?t=&w=&h=&pointer=&dt=`, `window.__journeyDebug`,
`data-journey-ready` — so every command works against it unchanged. It starts
in about a second where a Next dev server compiles for a minute, and the bundle
is rebuilt on every page load, so an edited shader is in the next shot. It
covers every journey — it runs the same definitions the pages do — plus
`previews`, which compiles every landing-page preview shader. `bun
tools/harness/serve.mjs` runs it standalone for a browser.

The page is held for the whole run, and each further instant is asked of it
(`window.__harnessSeek`), so a shader compiles once rather than once per instant.
`--dev` reloads the page for each instant.

* **contact** is the cheap way to *look*: many instants in one image, each tile
  labelled with its time and section. Twelve 320×180 tiles cost about what one
  full-size screenshot does, and answer "does every section read as itself" in
  a glance.
* **glsl** loads one instant and reports every error raised while building the
  programs — a shader that fails to compile still leaves a black frame, so
  pixels cannot tell you — and exits 1 on any, so it can gate a commit.
* **probe** prints mean luminance, the fraction of pure-black pixels and the
  fraction of blown-out ones per timestamp. `blown` is the one to watch: a wall
  that clips to white has lost its grout, its mosaic course and its cracks, and
  the number says so long before the eye admits it. `--check` compares against
  `baselines/probe/<slug>.json` over `CONFIG.tools.probe` (0–120 s every 8 s).
  **`probe --evals`** counts instead: every raymarcher puts `EVAL_TICK`
  (`𐕣/glsl/evals`) first in its map, the harness (`?evals=1`) compiles the
  counting twin of each program and reads the scene target raw, before the
  effects and the film (`raw` in the pipeline's view), and each pixel's
  R * 256 + G is how many times it evaluated the scene. It prints the mean, p95
  and max per instant and writes a heatmap PNG per instant (to
  `$TMPDIR/wjh-evals/<slug>/`, or `--out=`; one colour scale per run). A journey
  with no tick says so. `--update` writes `baselines/evals/<slug>.json` over the
  probe's instants; `--check` exits 1 when an instant's mean grows by more than
  `CONFIG.tools.evals.margin` (5%) and prints the rows. It is the cost that
  does not depend on the machine: use it before and after any change to a map.
* **scan** walks time finely and reports where the image *jumps* between
  neighbouring frames, normalised against the median so it reads as a multiple
  of the journey's own baseline motion. Turning a corner at 5 m/s legitimately
  changes most of the frame, so absolute deltas mean nothing — the multiple is
  what separates "sharp turn" from "something popped".
* **uv** reports horizontal against vertical detail, for the class of bug where
  the image is stable but wrong: a surface that picked the wrong projection axis
  smears into stripes and one of the two collapses.
* **hud** measures the DOM overlays instead of the canvas, printing each one's
  box per timestamp and flagging any that moves. The overlays are the app's
  chrome, which the bare harness does not draw, so `hud` seeks the dev server
  (`bun run dev` first) unless `--bare` is given. Chrome is laid out by CSS and
  CSS is not on the journey's clock, so this is the only reliable way to tell an
  overlay that is genuinely drifting from one that merely looks like it because
  the picture behind it changed. "The overlays jump on each section change" was
  settled this way in a minute: every box pinned to the pixel, every label — so
  the thing moving was a *shader* overlay, the lamp halos, still being evaluated
  in the camera's section while pointing anywhere.
* **fps** holds an instant and counts frames. The journey caps itself at 60, so
  pass `--w/--h` above the default resolution to measure what the shader
  actually costs; a locked 60 tells you it is affordable but not by how much.
  The bare harness is asked for `?loop=1`, which draws the held frame
  again on every tick: without that the harness draws once and the count is the
  display's rate, whatever the shader costs. On a container's software GL the
  number is seconds per frame and drifts with the host, so compare two builds
  back to back, and prefer a count to a clock: `probe --evals` is the same on
  every run.

The honest way to use these is against a baseline. Check out the last known-good
commit over the journey's own files, probe, restore, probe again, and compare —
the two columns settle arguments that screenshots do not. `probe --json` is
deterministic, so two runs on identical code are byte-identical: diff them
(`tools/probe-diff.ts` does that row by row).

The rewrites of the loop line and the stairwell were developed almost entirely
this way: `glsl` after every shader edit, a `contact` sheet per round of
changes, a `shot` only when a tile needed a closer look, and `scan` across every
boundary to prove a transition before calling it smooth. To test a single
switch, scan it at a fine step (`--step=0.01`): a pop is a fixed amount of
change while motion shrinks with the step, so a pop that hides at 0.1 s stands
out at 10 ms. Note that `scan` rebuilds the bundle per frame in `--bare` mode —
do not edit while one runs.

## The dev harness

`bun run wjh dev <slug>` (or `bun tools/harness/serve.mjs --dev`) serves the
bare harness in dev mode at `http://127.0.0.1:4174/dev/<slug>` (`--port=`,
`CONFIG.tools.devPort`). It watches `src/` and `tools/harness/`, rebuilds the
bundle on a change (debounced), and hot-swaps it into the same page on the same
canvas and GL context:

| change | what happens | t |
| --- | --- | --- |
| a shader, look or GLSL file (`shader*`, `look`, `glsl/…`, `src/packages/gl`, `glsl`) | the pipeline is rebuilt; the run is kept | kept |
| anything else in a journey (`journey.ts`, `meta.ts`, simulation, `uniforms.ts`), or a shared package | the run is re-seeked to the same t and the pipeline rebuilt | kept, replayed |
| a dev tool file (`tools/harness/dev/*`, except `core.ts`) | the page reloads | from the URL |
| a build error | the last good copy keeps running; the error is in the log | kept |

The classification is by file name (`dev/classify.ts`), and it errs toward the
re-seek: a file that matches no render name is a full change. A file the
renderer and the simulation both import must not match a render name; if a
render change looks stale, press **re-seek** in the panel. The server's own
files (`tools/harness/dev/server.ts`, `classify.ts`) are not hot-swapped: restart
`wjh dev` after editing them.

The mechanism. `dev/core.ts` is the reloadable half, bundled on its own; the
host page (`dev/host.ts`, never reloaded) imports it under a new `?v=N` URL after
each change, so the new copy runs beside the old one on the same context. The
host keeps the session (canvas, context, journey, run, pipeline and the instant)
and each copy of the core works on it. The URL is the state: every control
writes the query, so a reload returns to the same frame.

**The panel** (`dev/panel.ts`, vanilla DOM, no React):

* a play/pause button, a scrubber and a time box, one-frame steps (◂ f, f ▸ and
  the arrow keys), space to play. Play steps the run on the fixed grid as it
  goes; pausing replays it from zero to the instant on screen, so the URL
  reproduces the frame. A scrub is always an exact replay, the way `?t=` is.
* jump buttons: the lap before and after, each section of the lap, the ending,
  and the signal loss. A jump walks a fresh run to the place (`tools/harness/places.ts`),
  since a simulation's section start has no closed form.
* uniform sliders for every numeric uniform at the instant (vectors per component),
  writing `?u.name=`; **reset overrides** clears them.
* render: heavy effects, tier (`?tier=`), lod (`?lod=`), size (`?w=&h=`) and build
  (`?build=N`, the renderer's builds heaviest first). A tier or build change
  rebuilds the renderer, since those are chosen when it is built.
* defines: `?def.NAME=value`, added and removed here.
* **copy repro** copies the page's URL and the matching command, e.g.
  `bun run wjh shot skybridges --t=30 --w=640 --h=360 --def.RM_STEPS=20`.

**`?def.NAME=value`** (`tools/harness/defines.ts`) is a harness hook, not a
journey option. It wraps `gl.shaderSource` on the two WebGL prototypes and, for
each *fragment* shader compiled after it is set, replaces a `#define NAME` the
source already declares or inserts one after `#version`. It applies to every
program the page builds: the journey's main shader, each lite and diag build,
scene effects and the film. The vertex stages are untouched. With no `def.`
parameter the wrapper is never installed, so a plain page is unchanged. Checked
on skybridges, whose main build has `#define RM_STEPS 88` and lite build `52`:
`--def.RM_STEPS=20` renders differently (`wjh shot`).

**`?build=N`** keeps the Nth of a renderer's builds (`builds`), which the lite
chain otherwise chooses by device. It is `renderFor` in `tools/harness/shared.ts`,
so the bare harness and the dev page select a build the same way.

The default (non-dev) harness is unchanged: `wjh probe loop-line --check` and
`wjh probe liminal --check` report every row identical.

## The perf lab

`bun run wjh perf-lab` serves a page that times every journey on the device that
opens it (`tools/harness/perf/`). It is for real devices: a phone, a tablet, a
laptop's own GPU. The numbers mean something only against the same device, so
the result is committed per GPU and compared across commits.

**The procedure, from a phone.**

1. On the computer that serves the page, run `bun run wjh perf-lab --lan`. It
   prints the addresses it serves on, for example `http://192.168.1.20:4175/__perf`.
2. On the phone, on the same Wi-Fi, open that address (the computer's firewall
   must allow port 4175; `--port=` changes it).
3. Press **start**. The page runs journey by journey: each section's midpoint
   (lap 1), at each size in `CONFIG.tools.perf.sizes` (640×360 and 1280×720), with a
   warm-up and a batch of draws per measurement. Keep the screen on and the page
   in front: a backgrounded tab is throttled and its batch is discarded or slow.
   It takes minutes on a phone.
4. **Download** saves `<gpu>.json`, named from the GPU's renderer string. Commit it
   as `perf/devices/<gpu>.json`.

The file is `schema: 1`: `device` (the GPU, its vendor and GL version, the tier
the device starts at, whether it is a phone, the DPR and the timing method),
`run` (the commit the page was served from, the time, the sizes, the batch and
warm-up, the instant rule), `compile` (ms to build each journey's pipeline),
`results` (one row per journey, section and size: `ms` per frame, the `method`,
and `luma`) and `skipped` (a journey whose pipeline did not build on that device,
or a section the route does not reach).

**What is measured.** Where the browser has `EXT_disjoint_timer_query_webgl2`,
a row's `ms` is GPU time from a timer query around a batch of draws, and a
disjoint event (the GPU was throttled mid-batch) discards that batch. Otherwise
it is wall-clock around the batch, closed by a one-pixel readback. `gl.finish`
alone is not a sync: on SwiftShader it returned before the work ran, reporting
0.01 ms for a raymarch frame. The row's `method` says which; the two are not
comparable. `luma` is the mean of one frame read back after the draw: a black
frame has luma 0, so a fast-looking row that drew nothing shows as one.

**Headless, to prove it works here:** `bun run wjh perf-lab --auto --out=<file>
[--journeys=a,b] [--sizes=320x200] [--gl=swiftshader]` opens the page in
Chromium, runs it and writes the file. A container's SwiftShader numbers are not
a device: do not commit them as `perf/devices/<gpu>.json`. The page shows
`done` and `window.__wjhPerfResult` when it has finished, which is what the
`--auto` run waits for.

## Sweep: uniforms and marks over time

`wjh sweep <slug>` steps a journey's simulation headless, with no browser and no
bundle: the definition under bun, walked exactly as the continuity test walks it
(`step(dt, (k + 1) * dt)`). It runs `--to` seconds (default 300) at `--dt` (default
1/60, or a plain number of seconds), and writes one self-contained HTML page to
the OS temp directory as `wjh-sweep-<slug>.html` (or `--out=`), printing its path.
`--json` prints the summary instead: per channel its min and max, its kind, its
verdict, and the worst step and its time.

* **Channels** are every numeric component of every uniform (`uCam.x`, `uCam.y`
  for a vec; `uSecA[3]` for a longer array), and the marks: `mark.section`,
  `mark.loop`, `mark.progress`, `mark.signalAge`, `mark.terminal`. The marks are
  shown as `info` and not judged.
* **Verdicts** are the shared rule in `src/packages/journey/continuity.ts`, read
  from the journey's `continuity` record: `ok`, `jump` (red, with its worst time),
  or `step` (declared discrete, not judged). A smooth channel is bounded by
  `CONFIG.tools.continuity.bound` (400), a `C0` channel by `kinkBound` (4000).
* **The page** has one row per channel, a min/max envelope per column (so a
  one-step spike survives the downsampling), the section bands behind every row
  labelled with their index, dashed lines at each lap boundary and a solid line
  where the signal is lost. Pages are 40 KB to 1.3 MB; the plot's width and row
  height are `CONFIG.tools.sweep`.
* **Marks only** for a journey with no simulation (a `clock` in its definition: skybridges,
  stillwater-service): the page has the marks and no uniform rows.
* `--from` and `--to` set the window that is plotted and judged. The walk always
  starts at zero, since that is the only way to reach an instant.

The 2 cm `|df|/ds` rule (`gotchas.md`) is not applied to a camera position
channel. Its `|df|/ds` against its own arc length is 1 by construction, so the
rule needs a derived function of arc length (grade, bank, curvature), and those
are swept in each journey's own tests (`docs/journeys/switchback.md`,
`docs/journeys/scenic-route.md`).

## Graph overlay: the sweep, live

`?graph=` draws the sweep of `wjh sweep` over the running journey, one row per
channel, so a jump or a seek is seen as it happens. The code is
`src/packages/devtools` (framework-free), behind `src/hooks/use-graph-overlay.ts`
and `src/components/GraphOverlay.tsx`.

* **The precomputed sweep** for each channel is the continuity walk of the
  journey (`createWalker` in `src/packages/journey/continuity.ts`) run headless
  from zero at `CONFIG.tools.continuity.dt`, a slice at a time in idle time
  (`pump.ts`, `CONFIG.tools.graph.idleBudgetMs` per callback), so the page never
  stalls. It covers five minutes and is extended on demand past the window. It is
  cached per journey for the page's life.
* **The window** is `windowSeconds` (30) wide, the playhead two thirds of the
  way across, so the next ten seconds of the sweep are visible ahead of it.
* **The rows**: each row is scaled to the values its own window shows, so a slow
  channel still has a visible shape. The grey envelope is the precomputed min and
  max per column, with its mid-line stroked so a slope reads even where the spread
  is under a pixel (red where the continuity judge flags a jump). The bright line
  is what the engine actually drew with, recorded per frame into preallocated rings
  keyed by journey time (`trace.ts`), so seeks, scrubs and pauses show where they
  happened. Each row has its label at the left and its value at the right.
* **Bands and lines**: section bands behind the rows (labelled with their index),
  dashed lap lines, a solid line where the signal is lost, and a vertical playhead.
  Across the top, a mini-map of the whole timeline shows the same bands and the
  window.
* **Disagreement** (frozen frames only): on a `?t=` frame the state was seeked on
  the same fixed step the walk uses, so the newest live value must match the
  precomputed one at its time. Where it differs by more than
  `CONFIG.tools.graph.agreeEpsilon` of the window's range, the row is marked (a
  magenta bar and the value in magenta): a determinism or seek bug. A live frame is
  not compared. It is stepped on its real, variable frame time against the walk's
  fixed 1/60 s, so an integrated channel legitimately differs, and a mark there
  would be noise. The live line itself shows what the engine drew.
* **Filtering**: `?graph=uCam,uWalk` keeps the channels whose label starts with a
  prefix (`uCam.x`, `uSecA[3]`, `mark.section`). `[` and `]` page the rows
  that do not fit.
* **Journeys without a simulation** (skybridges, stillwater-service) show the
  marks rows and whatever uniforms the frame carries.
* **Frozen** (`?t=`): the sweep with the playhead at `t` and the one live sample.
* **Cost**: the overlay is painted at most `CONFIG.tools.graph.redrawHz` (30) times
  a second; a frame that is not painted only records. Nothing is drawn while the
  overlay is hidden, and nothing is allocated per frame.
* `data-graph-ready=1` on the overlay's canvas means the precomputed span is
  walked; tests wait on it.

Colours are the `--graph-*` tokens in `base.css`, read once.

## Shader statistics and budgets

`bun run wjh stats` compiles every shader program the journeys and packages
export (`tools/programs.ts`, the same collection `glsl:lint` and `shader-digest`
read), and for each one prints its size in bytes, its lines, its loops and its
call sites of the journey's map function (`map(`, `mapScene(`, `mapTrack(`). A
program that defines one of them is a raymarcher. The numbers are written to
`perf/shader-stats.json`, committed, so a change to a program's cost shows in the diff.

`perf/budgets.json` holds the limits. `--check` exits 1 on a breach:

```json
{ "raymarch": { "mapCallSitesWithoutLiteBuild": 40 } }
```

A raymarch program with more than 40 `map` call sites fails unless its journey
defines a lite build. "Defines one" is a source file under the journey's folder
that names one (`LITE`, `fsSceneLite`, a lite ladder). Phone compilers inline and
unroll the map, so a journey without a lite build is held to the stricter count
(`gotchas.md`). CI runs the check informationally (`continue-on-error`) until the
budgets have been tuned on real journeys.

## Film diff

Each archived film has a `<slug>.plates.json` beside it (see the archive
below), so the archive can say what changed between two runs:

```bash
bun run wjh film-diff natatorium                      # the two newest folders that hold it
bun run wjh film-diff natatorium --since=20261112eve  # the newest against that folder
```

It prints each run of frames whose plates changed as the time range it covers,
and each range present in only one film. A frame is changed when its plate
differs from the other film's plate at the same instant by more than
`CONFIG.tools.filmDiff.threshold` grey levels on average. Deterministic code gives
zero for an unchanged frame, so the threshold only has to clear the difference
between two backends.

## Checkerboard measurement

`wjh checker <slug> --at=60,120 --seconds=3 --fps=30 [--w= --h=] [--out=dir]` is how the checkerboard rung (`docs/pipeline.md`) is judged. For each `--at` instant it draws `seconds x fps` live frames (unpinned, a fixed `1/fps` step from that instant, the simulation stepped as the engine steps it) through the bare harness's pipeline twice: whole, then as a checkerboard from its second frame (the first is the history's start). It prints PSNR and mean absolute error per sequence (mean and worst frame; the finished picture, 8-bit RGB) and the milliseconds a frame took on this machine in each run, and saves the worst frame as `<slug>-<t>.png`: whole | checkerboard | difference x8. The ms are SwiftShader's and indicative only (a software rasteriser's fragment count is its cost; a GPU's is not so simple): `probe --evals` cannot see the saving, because its frames are pinned and the rung never engages in a pinned frame. The page hook is `window.__harnessChecker(from, step, frames)` (`tools/harness/checker.ts`); under `?checker=1` the harness links programs on demand instead of in the background, so the checkerboard draws from its first frame.

## Pre-march measurement

`wjh premarch <slug> [--at=10,40,70,100] [--out=dir] [--w= --h=]` draws each `--at` instant (pinned) without the pre-march and with it (`?premarch=1`, `docs/pipeline.md`) and compares the finished 8-bit pictures: differing pixels, the largest channel difference, mean error and PSNR, and whole | premarch | difference (x8) PNGs. `probe --evals --premarch` counts the scene evaluations per pixel of the seeded frames with the coarse pass added (`coarse/px` and `total` columns); without `--premarch` it is the count it always was. Under `?premarch=1` the extra programs link when the first frame asks, so that frame is slow.

## Scale measurement

`wjh scale <slug> --t= --scales=` is how "the governor moves and nothing is reallocated" (`docs/pipeline.md`, "One allocation") is checked. In the harness page it builds two pipelines of the journey: one whose targets are kept (the engine's: `max` is the display, the picture a rectangle of it) and one that is allocated at each size, as the engine did before. The frame at `--t` is drawn through the first at each scale, upscaled to the canvas; the GL calls that put storage on the GPU (`createTexture`, `createRenderbuffer`, `createFramebuffer`, `texImage2D` with no pixels, `texStorage2D`, `renderbufferStorage*`) are counted from a spy over the context, and the picture is compared with the second's. It prints, per scale, the allocations (a journey's own private targets count here too), the largest byte difference, the mean and the share of bytes more than 3 levels off (printed, not gated), and exits 1 on any allocation, on a mean over 0.01 or on any byte more than 16 off (scale 1 must be the same bytes; the others differ by the rounding of a uv scaled into a larger texture: a level or two on a few texels, up to 14 on a hard edge meeting the sharpen). `--checker` draws a short live sequence at each scale instead, as a checkerboard (liminal, skybridges), and compares the last frame. Each scale is saved as kept | reference | difference x8.

## Posters and screenshots

```bash
bun run wjh posters [slug…]    # assets/posters/<slug>.jpg, the index's picture where WebGL is not to be had
bun run wjh posters --dev      # the dev server instead, one shot per journey at its section
bun run wjh ui                 # assets/screenshots/app-*.png, the README's shots of the chrome (needs bun run dev)
```

Posters come from the bare harness at the instant `CONFIG.tools.posters.bare`
names for each journey, with the CRT pass off, and are JPEGs at the card's
16:10. `--dev` drives the dev server until the HUD reports the section the poster
is of. Every shot launches its own browser through `tools/wjh/browser.ts`, which
prefers a full Playwright Chromium over the headless shell: the headless shell has
no GPU process, so a live journey in it never paints and the browser exits after
~30 s with code 0, a silent hang rather than an error. Install the pinned build with
`bunx playwright-core install chromium`; `JOURNEY_CHROMIUM` overrides the lookup.
The app-phone shot uses the phone profile (`--mobile`).

## The archive

```bash
bun run wjh gifs                      # the journeys changed since the last archive, no dev server
bun run wjh gifs --all                # every journey
bun run wjh gifs switchback foundry   # selected journeys only
bun run wjh gifs --stamp=20261112eve  # name the folder yourself
```

A film of each journey that changed, from its first frame until its signal
is gone, written to `assets/archive/<yyyymmdd><noon|eve>/<slug>.gif`: a record of
what the site looked like on that run. A journey has changed when a file
under `src/journeys/<slug>/` differs from the last commit that added to the
archive (committed since, staged, edited or untracked); shared code does not
count, so name the journeys or pass `--all` when a change reaches them all.
With nothing changed it films nothing and writes no folder. The folder is named for the date and for
the half of the day on the machine's own clock (`eve` from
`CONFIG.tools.gifs.eveFromHour`); a second run in the same half overwrites the
first. Size, frame count and palette are in `CONFIG.tools.gifs`: 240x150, a
frame every 2 s of journey time (thinned evenly to at most 240 frames for a film
longer than 480 s), 128 colours, which lands each film between one and five megabytes.

Beside each GIF, `<slug>.plates.json` holds the plate of every frame: a 48×48
grey thumbnail taken from the RGBA frame before it is quantised
(`CONFIG.tools.plates`). The plates are `{ "size", "every", "frames": [{ "t",
"plate" }] }`, and each plate is base64 of the zlib-deflated bytes, rows top
first. Two films share their instants because they share the 2 s grid, which is
what `film-diff` compares.

The films are kept in **Git LFS** (`.gitattributes` tracks
`assets/archive/**/*.gif`): the repository carries a pointer per film and the
GIFs themselves live in LFS storage. Run `git lfs install` once in a clone that
commits films (the tool warns when the filter is missing, because without it a
commit puts the GIF into the repository itself). The site never reads the
archive, so a checkout without LFS (CI, the deploy) builds the same.

It runs on the bare harness. One page per journey is held and asked for each
instant in turn (`window.__harnessFrame`), so a film costs one bundle and one
shader compile rather than one per frame. The harness says where the picture
starts to fail (`window.__harnessOnset`: the first step at which `signalAge`
runs past `CONFIG.signal.graceSeconds`), and the film runs on from there for
`CONFIG.signal.rampSeconds`, until the loss is complete, and for
`CONFIG.tools.gifs.holdSeconds` of the dead channel after it: no film ends
before the signal has. Every frame is replayed like any `?t=` (from the
nearest snapshot on the seek schedule, which is the same state as from zero),
so two films of the same code are the same file. The encoder is `tools/gif.mjs`:
one median-cut palette for the whole film, no dithering, LZW.

The films are not imported by anything, so they are in the repository and not
in the site. They are committed with each scheduled run (`AGENTS.md`).

## Continuous integration

`.github/workflows/ci.yml`:

* **check**: `bun run check`, the build, the geometry invariants, and
  `wjh stats --check` (informational).
* **slugs**: lists the journeys from `src/journeys/` (any folder with a `journey.ts`)
  and feeds two matrices, so a new journey is covered without editing the workflow.
* **shaders**: one job per journey and one for `previews`. Each runs `wjh glsl`
  at the full build and, for a journey, as a tier-0 device (its lite builds). Playwright's
  pinned Chromium is installed with `bunx playwright-core install chromium`, and
  `~/.cache/ms-playwright` and `~/.bun/install/cache` are cached on `bun.lock`.
* **glslang**: `bun run glslang` on every build, with the validator from apt (`glslang-tools`); see "Gates" below.
* **probe-diff**: one job per journey. On a pull request it checks out the
  merge-base into `$RUNNER_TEMP` and renders the same probe (`--bare --json`,
  0–120 s every 8 s) at the merge-base and at HEAD on the same browser, then
  `bun tools/probe-diff.ts` compares them row by row. A difference fails the job
  unless the pull request carries the label `pixels`, which says the change is
  meant to move pixels; the diff is then reported and does not fail. On a push to
  `main` the render is against the parent commit and is only reported. A base from
  before `wjh` existed is rendered with the old `journey.mjs`, which takes the same flags.
  The same job then runs `probe --evals --check` (about twenty seconds a journey:
  one compile of the counting twin and sixteen held frames), so a change that
  makes a map dearer fails there.
  Label it as it is opened: the job reads the labels of the event that started
  it, so a re-run of a job that began without the label still fails, and only the
  next push picks it up.

## Verifying the geometry primitives

```bash
bun tools/verify-geometry.ts
```

Everything else here is verified by *looking* at it, and for a shader that is the
right instrument, because a wrong SDF looks wrong. `src/packages/geometry/curve.ts` and `src/packages/geometry/meshBuilder.ts` and `src/packages/gl/mesh.ts` are
not like that: they are pure maths with no picture of their own, they sit
underneath the thing you can see, and their failures stay invisible until they are
catastrophic. A spline that misses its own control points still produces a
perfectly plausible screenshot of the wrong track.

That is not hypothetical. The first cut of `src/packages/geometry/curve.ts` multiplied centripetal knot
spacing into a *uniform* Catmull-Rom basis, so it interpolated nothing and tore at
every segment join — and it passed a suite of seven checks, because every one of
them measured the curve *through* its own arc-length LUT, and the LUT happily
resamples whatever shape it is handed.

So the checks in this file are chosen to be ones a wrong implementation cannot
pass: the curve must go through its control points; densely-sampled step lengths
must have no outlier; the total turning of a closed planar loop must be exactly
2*pi (a *pointwise* curvature check cannot catch a wrong differentiation variable,
because a coarse spline through circle points is legitimately not a circle); and
no triangle may straddle two fracture shards.

## Gates

`bun run check` is the gate: typecheck, eslint, stylelint (`lint:css`), the shader rules (`glsl:lint`), knip and the unit tests. `bun run build` is the second half.

* **`glsl:lint`** (`tools/glsl-lint.ts`, under bun, no browser, about a tenth of a second) reads the programs `tools/shader-digest.ts` hashes (collected once in `tools/programs.ts`) and checks what a compiler does not. `pow(x, y)` must have its first argument wrapped in `abs`, `max` or `clamp`, or be a non-negative literal (a negative base is a NaN and a black frame). The hits that predate the rule are an allowlist in `baselines/glsl-lint.json`: only a hit beyond it fails, and `bun tools/glsl-lint.ts --write` regenerates it, so write it only after a fix or a deliberate review. A preview (`meta.preview`) may declare only `iTime`, `iResolution`, `uPointer`, `uHeavy`, `uLod`; every preview meets that rule now, so the `preview` allowlist is empty. A `#version` must open its shader and appear once.
* **`bun run glslang`** (`tools/glslang.ts`, its own CI job, not part of `check`: it needs the validator). It runs glslangValidator (`glslang-tools`, apt; 15.1.0 on Ubuntu 24.04, reported with the result; `GLSLANG` overrides the binary) on every build: the 107 programs of `tools/programs.ts` as they are (ES 1.00 gets its `#version 100` line; the stage is `gl_Position`; an effect's `.fragment` gets the prelude the pipeline compiles it with, `withEffectPrelude` in `𐕣/journey/pipeline`, so a pass may read `uSceneView`), every flag a program tests with `#ifdef`, `#ifndef` or `defined()` and does not define (162: the diagnostic, probe and checkerboard builds, one at a time), and the hollow orchard's stage pairs on both builds (24). A source that is a fragment without a precision line is a piece of a program and is checked inside it (5 pieces). A compile error is printed as `src/journeys/<…>.ts:<line>: <message>  [<build>]`: the line of the assembled text is matched to the source by its text, in order, since `program()` keeps no positions. About 85 % of the lines match exactly; a line the source does not hold (a define the assembler added, an interpolated value) is reported at the nearest mapped line, marked `near`. The whole run takes about 10 s on a four-core runner (291 builds, one validator process per core). **`bun run wjh glsl dump [--out=dir]`** writes the same builds (the list above, 350 of them now) as files, `<dir>/<journey or package>/<build>.<vert|frag>.glsl`, each as the validator is given it, with no browser and no validator needed: for reading what a build really is, diffing two commits' dumps, or handing one to another compiler. `tools/glslang.test.mjs` covers the parser, the mapping and a real compile of a broken program when the validator is installed.
* **`shader-digest --check`** stays a separate byte-identity gate, not part of `check`.
* **Continuity** (`src/journeys/continuity.test.mjs`, in `check`) walks every journey with a simulation for five minutes at 1/60 s through `walk` in `src/packages/journey/continuity.ts`, and holds each uniform's worst per-step change to its median (floored at 1e-6 of the channel's range, so float plateaus do not read as motion) at 400, or 4000 for a `C0` channel that may kink. A discrete channel (a section table, a counter, a flag, a reset at a lap boundary) is declared in the journey's definition as `continuity: { uSection: 'step' }`, with its reason as a comment beside the entry; a new discrete channel is declared there, and a new jump is fixed. The bounds are `CONFIG.tools.continuity`. `wjh sweep` judges the same way, and draws it.

## Doctor and the pre-commit hook

`bun run doctor` (`tools/doctor.mjs`) prints one ok or warn line per check: Node 22.18 or later, a full Chromium rather than the headless shell (`tools/chromium.mjs` `findChromium`), no `public/`, no `package-lock.json`, the git LFS filter, and untracked files whose paths git history deleted (the AI Studio sync brings them back). It always exits 0: it informs, it does not block.

`bun run hooks` points `core.hooksPath` at `.githooks`, which holds a `pre-commit` that runs `bun run typecheck`, `bun run glsl:lint`, `bun tools/shader-digest.ts --check || true` (informational: a changed shader is reported, the commit is not stopped), and eslint on the staged `.ts`, `.tsx` and `.mjs` files. It is opt in: nothing sets the config until someone runs the script.
