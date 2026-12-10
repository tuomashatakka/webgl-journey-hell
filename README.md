# webgl-journey-hell

An index of WebGL shader **journeys**: eleven raymarched or rasterized descents, each a route you ride through rooms that should not connect, with a CPU simulation under it, a synthesised soundtrack, a tape-deck transport, and a signal that eventually fails. No three.js, no 3D dependencies: every pixel is a hand-written GLSL program.

Next.js (App Router, static export), React 19, TypeScript, bun.

| | |
| --- | --- |
| ![The index: a CRT in a dark room](assets/screenshots/app-index.png) | ![A journey, with the top toolbar](assets/screenshots/app-journey.png) |
| ![Toolbar tooltip](assets/screenshots/app-tooltip.png) | ![The settings pane](assets/screenshots/app-settings.png) |

<img src="assets/screenshots/app-phone.png" alt="A journey at phone width" width="195">

Keys in a journey: <kbd>←</kbd>/<kbd>→</kbd> seek, <kbd>Space</kbd> pause, <kbd>1</kbd>–<kbd>4</kbd> speed, <kbd>⌘</kbd>+<kbd>←</kbd>/<kbd>→</kbd> previous/next lap, <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> look around, <kbd>G</kbd> the graph overlay (<kbd>[</kbd>/<kbd>]</kbd> its pages).

## Run it

```bash
bun install
bun run dev                 # http://localhost:3000/webgl-journey-hell
bun run build               # static pages, nothing server side
bun run check               # tsc, eslint, stylelint, GLSL lint, doc paths, knip, bun test: zero warnings
```

## The journeys

| slug | what it is |
| --- | --- |
| `liminal` | raymarched descent through shifting poolrooms |
| `stairwell` | six acts joined through walls, lit by the asset library |
| `skybridges` | glass bridges between glass towers over a cloud sea, breaking under you; a detonation at the end |
| `foundry` | seven halls, rigid-body physics, a terminal fall |
| `hollow-orchard` | a fungal descent lit by its own lanterns, four times, with the red under it breaking through |
| `natatorium` | flooded poolrooms along a turning route |
| `switchback` | a mine railway that tips over, then falls |
| `loop-line` | a rasterized closed circuit, nine bays, lit by the asset library |
| `scenic-route` | a rasterized coaster road with a cockpit and a mouth at the end |
| `stillwater-service` | one water slide through six rooms standing in a sea that fades out in every direction, three laps, coming apart |
| `veilbreak` | a walk three times round a city under a torn sky: six chapters, everything turning to black water, and something on the horizon that is walking too |

`/` is the index (a CRT in a dark room: ◀ ▶ change the channel, MENU lists every journey, ENTER goes in), `/broadcast` is the whole night (every journey as one broadcast, channel 00 in the menu), `/assets` is the Δ asset library, `/journeys/<slug>` is a journey.

## Tools

`bun run wjh <command>` drives the journeys from a shell (`bun run wjh --help`). Every journey command takes a slug from the catalog, and `--bare` (the default, no dev server) or `--dev` (the Next dev server on port 3000).

| command | what it does |
| --- | --- |
| `shot <slug> --t=30` | one frame as a PNG; `film` writes one per instant (`--from --to --step`) |
| `probe <slug>` | luminance and blown fractions per instant; `--json`, `--check` and `--update` against `baselines/probe`; `--evals` counts scene evaluations per pixel (`--check` against `baselines/evals`) |
| `contact <slug> --at=…` | many instants in one labelled sheet, the cheap way to look |
| `scan`, `uv`, `hud`, `fps` | where the image jumps; stable but wrong detail; the DOM overlays' boxes; frames per second |
| `glsl <slug>`, `glsl previews` | every shader error raised while building (exit 1 on any) |
| `stats [--check]` | shader sizes and map call sites, against `perf/budgets.json` |
| `sweep <slug>` | uniforms and marks over time with continuity verdicts (HTML, or `--json`) |
| `film-diff <slug>` | the time ranges that changed between two archived films |
| `dev <slug>` | the bare harness in dev mode: watches `src/`, hot-swaps shaders, a panel (port 4174) |
| `perf-lab [--lan]` | timings per journey and section on the device that opens the page; `--auto --out=<file>` runs it headless |
| `new <slug> --title="…"` | scaffolds a whole journey (`docs/adding-a-journey.md`) |
| `posters`, `ui`, `gifs` | the landing stills, the app screenshots (needs the dev server), the archive films (`--all`) |

* `?graph=1` (or `?graph=uCam,uWalk`) lays the live graph overlay over any journey: the channels that fit, or only the ones whose label starts with the given prefixes.
* `bun run doctor` checks the toolchain; `bun run delta:build` rebuilds the asset library.
* `tools/journey.mjs` forwards to `wjh`, for older notes that quote it.

## Where things are

```
src/app/         Next routes, layout, icons, CSS (styles/)
src/components/  React views
src/hooks/       React hooks: every useState and useEffect lives here or in a provider
src/journeys/    framework-free journey content, one folder per journey + catalog (metadata) and load (code by slug)
src/packages/    framework-free packages, one folder per concern, imported as 𐕣/<pkg>/<module>; never import react or next
assets/          posters, screenshots, textures, archive: every image in the repo
docs/            architecture, design system, tooling, runtime, per-journey specs
tools/           wjh (the CLI, tools/wjh/), harness/ (the bare harness, dev and perf pages), glsl-lint, shader-digest, docs-paths, verify-geometry, gif, chromium, doctor
perf/            the shader budgets and the committed device results (perf/devices/)
```

## Read next

* `docs/architecture.md`: layers, packages, the one data flow.
* `docs/design-system.md`: the rules code and CSS are written to, and how they are enforced.
* `docs/tooling.md`: driving a journey from a shell, probing, the bare harness, the perf lab.
* `docs/refactor-plan.md`: the refactor plan, with its status per item.
* `docs/adding-a-journey.md`, `docs/runtime.md`, `docs/routes.md`, `docs/asset-library.md`, `docs/pipeline.md`.
* `docs/journeys/<slug>.md`: each journey's spec, with its settled constants.
* `docs/the-attendant.md`: the one figure every journey has in common, his rules, and where he stands in each.
* `gotchas.md`: the traps that have already cost time. Read before touching a shader or a simulation.
* `AGENTS.md`: instructions for coding agents.

## Deployment

The site is deployed under `/webgl-journey-hell` (`CONFIG.site.basePath`). `metadata.json` belongs to the AI Studio sync that mirrors this repo; leave it alone.
