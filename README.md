# webgl-journey-hell

An index of WebGL shader **journeys**: ten raymarched or rasterized descents, each a route you ride through rooms that should not connect, with a CPU simulation under it, a synthesised soundtrack, a tape-deck transport, and a signal that eventually fails. No three.js, no 3D dependencies: every pixel is a hand-written GLSL program.

Next.js (App Router, static export), React 19, TypeScript, bun.

| | |
| --- | --- |
| ![The index: a CRT in a dark room](assets/screenshots/app-index.png) | ![A journey, with the top toolbar](assets/screenshots/app-journey.png) |
| ![Toolbar tooltip](assets/screenshots/app-tooltip.png) | ![The settings pane](assets/screenshots/app-settings.png) |

<img src="assets/screenshots/app-phone.png" alt="A journey at phone width" width="195">

Keys in a journey: <kbd>←</kbd>/<kbd>→</kbd> seek, <kbd>Space</kbd> pause, <kbd>1</kbd>–<kbd>4</kbd> speed, <kbd>⌘</kbd>+<kbd>←</kbd>/<kbd>→</kbd> previous/next lap, <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> look around.

## Run it

```bash
bun install
bun run dev                 # http://localhost:3000/webgl-journey-hell
bun run build               # static pages, nothing server side
bun run check               # tsc, eslint, knip, bun test: the gate for every commit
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

`/` is the index (a CRT in a dark room: ◀ ▶ change the channel, MENU lists every journey, ENTER goes in), `/broadcast` is the whole night (every journey as one broadcast, channel 00 in the menu), `/assets` is the Δ asset library, `/journeys/<slug>` is a journey.

## Where things are

```
src/app/         Next routes, layout, icons, CSS (styles/)
src/components/  React views
src/hooks/       React hooks: every useState and useEffect lives here or in a provider
src/journeys/    framework-free journey content, one folder per journey + catalog (metadata) and load (code by slug)
src/packages/    framework-free packages, one folder per concern, imported as 𑁦/<pkg>/<module>; never import react or next
assets/          posters, screenshots, textures, archive: every image in the repo
docs/            architecture, design system, tooling, runtime, per-journey specs
tools/           `bun run wjh <command>` (tools/wjh: shots, probes, shader checks, posters, films), gif.mjs, chromium.mjs, verify-geometry.ts, harness/
```

## Read next

* `docs/architecture.md`: layers, packages, the one data flow.
* `docs/design-system.md`: the rules code and CSS are written to, and how they are enforced.
* `docs/tooling.md`: driving a journey from a shell, probing, the bare harness.
* `docs/refactor-plan.md`: the proposed refactor (one journey interface, shader authoring, dedupe, tooling, performance, the broadcast).
* `docs/adding-a-journey.md`, `docs/runtime.md`, `docs/routes.md`, `docs/asset-library.md`.
* `docs/journeys/<slug>.md`: each journey's spec, with its settled constants.
* `gotchas.md`: the traps that have already cost time. Read before touching a shader or a simulation.
* `AGENTS.md`: instructions for coding agents.

## Deployment

The site is deployed under `/webgl-journey-hell` (`CONFIG.site.basePath`). `metadata.json` belongs to the AI Studio sync that mirrors this repo; leave it alone.
