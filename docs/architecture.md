# Architecture

## Layers

Dependencies point down. Nothing lower knows anything about what is above it.

```
src/app/          Next routes: layout, pages, icons, styles/*.css          (React, Next)
src/components/   views: markup and CSS hooks, no state of their own       (React)
src/hooks/        every useState / useEffect / useRef in the app           (React)
src/journeys/     catalog + load + one folder per journey: content         (no React)
src/packages/*    generic engine code, one folder per concern, imported as 𐕣/<pkg>/<module>   (no React, no Next)
```

* **`src/packages/` is framework-free.** `grep -rnE "from '(react|react-dom|next)" src/packages` finds nothing, and no package contains a `.tsx` file. A package can run under bun, in the bare harness or in a worker without a framework.
* **`src/journeys/` is content, not engine.** A journey's route table, physical constants, audio patches and GLSL are authored work: they are not generic and are not packages. They are also framework-free, so the bare harness bundles them without Next.
* **React lives only in `src/app`, `src/components`, `src/hooks`.** Every journey is one route, `src/app/journeys/[slug]/page.tsx`, prerendered per catalog entry; it loads the journey's code by slug (`src/journeys/load.ts`), so each journey is its own chunk.
* **No barrel files.** There is no `index.ts` and no `export *`. Every import names the module that defines the symbol (`𐕣/math/scalar`, not `𐕣/math`). A package is a folder, not an entry point, so there is no list of modules to keep in step.
* **One config file.** `src/packages/config/config.ts` exports `CONFIG`. See the boundary in its header: anything a person might turn (paths, budgets, input feel, timings, defaults, tool defaults) is there; authored content (route tables, sim constants, audio patches, GLSL constants, the delta manifest, the journey catalog) stays beside the code that owns it.

## Packages

| package | owns |
| --- | --- |
| `𐕣/config` | `CONFIG`: the one config file |
| `𐕣/math` | `scalar` (clamp, mix, smoothstep, hash1, `approach`: the exact exponential ease), `rng` (mulberry32, hash2), `noise` (value noise, `fbm2`, `ridged2` and `cells2` on the CPU, for geometry grown at build), `mat4`, `vec3` (tuple `lerp3`, `cross3`, `norm3`), `camera` (`createCamera`, `aimCamera`: perspective, look-at, product and inverse, one call; `aimMirrorCamera`: the same through a level mirror, its near plane the mirror (oblique clip)), `arrays` |
| `𐕣/geometry` | `curve` (closed Catmull-Rom, arc-length LUT, transported frames), `sweep` (profile sweeps), `sweepWriter` (posts and boxes in the sweep's layout, added to one), `meshBuilder` (CPU mesh + pre-fracturing), `cull` (`sphereVisible`: a bounding sphere against reach and the view) |
| `𐕣/gl` | `context` (the one WebGL 2 context; software GL recognised by its performance caveat), `program`, `quad`, `shaderQuad`, `checkerboard` (half the pixels of a live raymarch frame, the rest moved from the last: the governor's rung below the resolution floor), `scene` (target and renderer types), `targets`, `viewRect` (a picture in the corner of a larger texture: the pipeline allocates once and draws into a rectangle), `texture`, `uniforms`, `mesh` (VAO/VBO; `createSweepMesh` for a finished sweep), `attendant` (the shared figure as a quad, for a rasterized journey), `look`, `filmPass` (bloom, tone, grade), `outputPass` (copy, sharp upscale, the CRT) |
| `𐕣/glsl` | shared GLSL source: `uniforms` (`uniformBlock`: one declaration of a journey's uniforms for the shader and the simulation), `hash`, `noise`, `sdf`, `color`, `checker` (the three hooks a raymarch needs to be checkerboarded), `lod` (the quality ladder: `uLod`, `lodSteps`), `march` (generators for a journey's normal and ambient occlusion around its own map function, byte for byte), `chunk` and `program` (a piece of GLSL that names what it needs, and the one place a program is assembled: dialect header, ordered defines, precision, uniforms, chunks dependencies first, each once; it throws on a cycle, an ES 3.00 chunk in an ES 1.00 program, or a function defined twice; `builds()` is the quality ladder), `post` (the finishing maths the film and the shaders share: one luma, vignette, white point and grain), `dialect` (`es300`, GLSL ES 1.00 to 3.00) |
| `𐕣/audio` | `engine` (`JourneyAudio` base: `every` repeating timers, `glide` epsilon-guarded ramps, `noiseHit`, `railJoint`, `createOdometer` rail-joint counts), `nodes` (filters, LFOs, oscillators, buffer sources, noise, the drifting chord, the pitched `blip`), `room` (the shared reverb), `pinned` (`PinnedSample`: a recording fetched, decoded, put through a treatment of its samples and held to the journey's clock; the gate's context does not decode, so the gate holds the bus it plays into and not its samples), `broadcastBus` (the broadcast's one shared bus: a lane per programme, one reverb retuned at each seam; additive, absent outside the broadcast). The audio gate is `src/journeys/audio.test.mjs`: it records every journey's graph and holds a change to the logs in `baselines/audio/`. Numbers are logged to nine significant digits, so last-bit differences in transcendental maths across machines do not fail it |
| `𐕣/journey` | `definition`, `render` (the contract and its helpers), `pipeline` (the one frame), `builds`, `types`, `timeline` (the lap, its sections, the ending, `Track.locate`), `ending` (the `EndingClock`), `run` (one journey in motion: simulation, marks, label), `frame` (`buildFrame`, the one frame for every path), `seek`, `transport`, `tuneIn`, `label` (`SectionLabel`), `signalLoss`, `signalOverlay`, `engine`, `curveRide` (`CurveRide`: the arc length and lap wrap, the step cap, the lap band and the km/h readout that a closed-curve ride shares) |
| `𐕣/quality` | `device`, `tiers`, `governor`, `settings` |
| `𐕣/devtools` | the live graph overlay (`?graph=`): `timeline` (the precomputed walk), `pump` (idle slices), `trace` (live rings), `painter` (the canvas), `bands` and `envelope` (shared with `wjh sweep`), `filter` (the `?graph=` value), and the window maths in `painter` |
| `𐕣/web` | `assetUrl`, `debugParams` (the pure parser of the query), `query` (`withSearch`: the query a link carries), `frameLoopManager`, `panControl`, `glitchTitle`, `canvasText`, `keyboard` |
| `𐕣/delta` | the CC0 asset library: manifest, loaders, GLSL, the asset-browser renderer, `build.mjs` |

Packages are folders, not workspaces: there is no `package.json` per package, no `exports` and no `dependencies` between them. The `𐕣/*` path alias in `tsconfig.json` resolves `𐕣/<pkg>/<module>` to `src/packages/<pkg>/<module>.ts`, and Next compiles it with the app. `knip` (one root workspace whose project covers `src/packages`) fails if a module is unused, so a package never carries a file nobody imports.

## The one data flow

A journey page is a loop with one direction. Nothing in the UI reaches into the engine's state; the engine reports what the UI needs through callbacks.

```
settings (SettingsProvider, localStorage)  --\
pan input (pointer, touch, gyro, look keys)     ---+-->  EngineHost  -->  createJourneyEngine(definition, host)
transport actions (buttons, keys, seek, scrub)   --/                         |
                                                                       v
                                       frame loop tick --> engine.frame(dt)
                                                           simulation.step -> uniforms -> pipeline (renderer -> film -> output) -> canvas
                                                                       |
                         onLoading / onSection / onPaused / stats <----+   (callbacks, never a store)
                                                                       v
                         use-journey-runtime: React state for what is *shown* (loading bar, section heading, paused)
                                                                       v
                         JourneyShell: markup only
```

* `src/packages/journey/engine.ts` (`createJourneyEngine`) owns the GL context, the pipeline (`𐕣/journey/pipeline`: scene target, effects, film, output and CRT; `docs/pipeline.md`), simulation and its clock, transport, pause, governor, signal-loss overlay and loading stages. It is framework-free and testable without a DOM framework.
* The broadcast (`src/components/Broadcast.tsx`, `src/hooks/use-broadcast.ts`) is the same page per programme with three more inputs through the same host: where the journey starts (`EngineOptions.start`, from `𐕣/journey/tuneIn`), the seam out of it (`EngineHost.seam`), and its marks every live frame (`EngineHost.onMarks`), against which the journey's own `cues.exit` says when the way on is offered; where it starts and how the seam looks are its `cues` too. See `docs/runtime.md`.
* **Two views of one state.** The simulation fills the uniforms the shader gets and, beside them, a typed view of the same numbers (`JourneySimulation.state`, `frame.state`) for TypeScript: the look, the effects, a hand-built scene and the soundtrack read the view and never dig a number out of the uniform map. The uniform map stays what the shaders, the probe and the `?graph=` overlay read.
* `src/hooks/use-journey-runtime.ts` is the glue: it builds the `EngineHost` from the settings, the pan control and the transport ref, forwards the frame loop's ticks, and exposes the few facts the view displays. Per-frame readouts (FPS, the transport tape) are written to the DOM through refs, never through React state.
* `src/components/JourneyShell.tsx` is the view: canvas, HUD, transport, overlays. Its flags (`useOpening`) and mount check (`useMounted`) are hooks; the keyboard is `JourneyKeys`; the runtime reaches the toolbar, the transport and the keys through `JourneyRuntimeContext`, not through props.
* **One run, one frame.** `createRun(definition)` (`𐕣/journey/run`) wraps a journey's simulation with its timeline (`𐕣/journey/timeline`) and the ending clock (`𐕣/journey/ending`): the simulation reports a position, the run derives the marks (in range by construction, `terminal` sticky, `signalAge` counted on the one clock the run is stepped by) and the structured `SectionLabel`. `buildFrame` (`𐕣/journey/frame`) turns a run and an instant into the frame (time, pointer, quality, lod, uniforms, the simulation's typed `state`, marks, label, signal); the live frame, `?t=`, the transport's replays, `tuneIn`, the continuity walk and the harness all use it.
* Two frame paths. **Live**: the transport observes, the simulation steps on the speed-scaled delta, the governor moves the render scale, audio follows the uniforms. **Frozen** (`?t=`): seek once, redraw that instant every frame; no integration, no audio, no governor. The frame is a pure function of the URL, which is what every shot and probe relies on.

## State rules

1. A component renders. It receives data and callbacks; it does not own `useState` or `useEffect`.
2. State and side effects live in a hook (`src/hooks/`), a provider (`SettingsProvider`), or the framework-free engine.
3. A child that needs settings reads them from context (`useSettings`) rather than receiving them as props through a parent that does not use them.
4. Anything that changes per frame bypasses React.
5. A client-only fact (device tier, saved settings) is read after mount (`useMounted`), so the prerendered HTML matches the first client render.

## Journeys

A journey is declared once in `src/journeys/<slug>/journey.ts` (`defineJourney`) and everything reads that declaration: the page, the bare harness, the tools. See `docs/adding-a-journey.md`. Long modules are split by section: a shader is a `glsl/` folder of passes that `shader.ts` wraps in `chunk()`s and assembles with `program()` (or a `shader/` folder of programs), a simulation is a `kinematics/` folder (route table, constants, state, check) behind a short `kinematics.ts`.

## Assets

Every image is in `assets/`: `posters/` (the index's fallback pictures), `screenshots/` (kebab-case, `<journey>-<subject>-<n>`), `textures/`, `archive/` (a film of every journey per scheduled run, `<yyyymmdd><noon|eve>/<slug>.gif`; imported by nothing, so in the repository and not in the site). There is no `public/` directory. Posters and the skybridges environment map are statically imported, so the bundler hashes them and applies the basePath; a runtime URL built from a string must go through `staticUrl` / `assetUrl` (`𐕣/web/assetUrl`). The delta library's files are the same: `delta/urls.ts` is generated static imports.
