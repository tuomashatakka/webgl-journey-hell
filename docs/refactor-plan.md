# Refactor plan

A proposal, written against `01a6ca3` (2026-11-29) and implemented since, over several runs, up to 2026-12-19. It covers six things: one interface for every journey, modular shader and scene authoring, deduplication, dev tooling, performance on low-end devices, and weaving the ten journeys into one experience. Each section keeps its analysis as a record; the per-item status notes say what was built, and the Status section below says where things stand. Every phase names the gate that proves it did what it says.

How the numbers were taken: line counts from the tree; GLSL counts from every exported shader string assembled under bun (95 strings, 72 distinct programs, 30,962 assembled lines) and scanned for function definitions, call sites and loops; seek timings from replaying each simulation under bun on a container CPU; probe timings against the bare harness on SwiftShader. Container GPU timings are not used anywhere (`gotchas.md`, "a container's software GL pays for the shader's size").

## Status (2026-12-19)

Decisions taken: snapshot seeks may re-baseline `?t=` once; post constants are unified; the film archive is in Git LFS; the broadcast runs in the order below, and moves on only when the viewer takes the offer.

**Built**

* **§1 fix first.** All fifteen items, #9 included: the foundry's `uHeavy` gates its air, and its substep cap carries time across a 250 ms frame (`docs/journeys/foundry.md`). #15 is replaced by GPU-name tiering (`𐕣/quality/gpu`).
* **Phase 0, the safety net.** Held-page probes (`wjh probe --bare`, `__harnessSeek`); committed probe baselines in `baselines/probe/` with `probe --check` and `--update`; `tools/shader-digest.ts` with `baselines/shaders.json`; the contract test `src/journeys/contract.test.mjs` over all ten journeys; `?tier=`, `?lod=` and the tools' `--build=N`. CI runs `bun run build`, `tools/verify-geometry.ts` and a probe diff of the merge-base against HEAD (`.github/workflows/ci.yml`).
* **§3 one interface.** `𐕣/journey/timeline` (`TimelineSpec`, `Ending`, `Track.locate`), `𐕣/journey/ending` (`EndingClock`), `𐕣/journey/run` (`createRun`), `𐕣/journey/label` (`SectionLabel`), `𐕣/journey/frame` (`buildFrame`: the one frame for the live path, `?t=`, the transport, `tuneIn`, the continuity walk and the harness), `𐕣/glsl/uniforms` (`uniformBlock`), typed state (`JourneySimulation<Snapshot, View>`, `frame.state`, `defineJourney<V>`) and `cues` (`entry`, `exit`, `seam`) on every definition. Each journey has a `meta.ts`, a timeline and, where it has a simulation, a typed uniform block. The catalog is `src/journeys/catalog.ts` with `load.ts`; the page is `src/app/journeys/[slug]/page.tsx`; the `fromLegacy` adapter is gone.
* **§4 shader authoring.** `𐕣/glsl/chunk` and `𐕣/glsl/program` (with `builds()`); every program is assembled through `program()`, and Δ's surface is one chunk per function, which drops the dead lines. Kits: `𐕣/glsl/march` (`normalTetra`, `normalLoop`, `occlusion`, `softShadow`, `march`), `𐕣/glsl/camera` (`cameraRay`, the mirror as `handed`), `𐕣/glsl/evals` (`WJH_EVALS`, `EVAL_TICK`, `withEvals`) and `𐕣/glsl/post`. Stages S1 to S3 are done, and S4 is done for the march, camera and evals kits.
* **§5 deduplication.** `createProgramSet` (`𐕣/gl/program`, all-or-nothing, disposes what it linked on failure). Audio: `JourneyAudio.every` and `.glide` (`𐕣/audio/engine`), `createOdometer`, `bufferSource` and `blip` (`𐕣/audio/nodes`), gated by the graph test `src/journeys/audio.test.mjs` against `baselines/audio/`. Scene kit: `createCamera` and `aimCamera` (`𐕣/math/camera`), `materials.bindSamplers` (Δ), `sphereVisible` (`𐕣/geometry/cull`), `createSweepMesh` (`𐕣/gl/mesh`), `QUAD_UV_VS_300` (`𐕣/gl/quad`). `CurveRide` (`𐕣/journey/curveRide`). Math helpers `approach`, `lerp3`, `cross3`, `norm3` (`𐕣/math/scalar`, `𐕣/math/vec3`). The CRT interference shared by liminal and the stairwell (`𐕣/glsl/interference`), the bloom and composite in `𐕣/gl/filmPass`, and the folded post in `𐕣/glsl/post`.
* **§6 tooling.** The `wjh` CLI (`tools/wjh/`, `bun run wjh`, one argument parser and one launcher, commands in `tools/wjh/commands/`). `wjh probe --evals` with `baselines/evals/`; `wjh stats --check`; `wjh sweep` and the live graph overlay (`?graph=`, `𐕣/devtools`); `wjh dev` (the dev harness); `wjh perf-lab`; `wjh new` (`tools/wjh/scaffold.ts`); `wjh checker`, `wjh film-diff` and `wjh gifs` (the archive, in LFS). `bun run glsl:lint` (`tools/glsl-lint.ts`) and `tools/docs-paths.ts` are in `bun run check`, with the lint rules in `eslint.config.mjs` and `stylelint.config.mjs`. `bun run doctor` (`tools/doctor.mjs`) and the pre-commit hook (`.githooks/pre-commit`, installed by `bun run hooks`). The consistency test `src/journeys/journeys.test.mjs` and the continuity test `src/journeys/continuity.test.mjs`. CI compiles every journey as a tier-0 device, and every channel's preview.
* **§7 performance.** GPU-name tiering (`𐕣/quality/gpu`, `𐕣/quality/tiers`); `powerPreference: 'high-performance'` (`CONFIG.gl`); a 30 fps default on tier 0. Programs compile side by side with `KHR_parallel_shader_compile` where the extension exists, and the old path otherwise (`𐕣/gl/program`). The quality ladder below the resolution floor: `lod` (`𐕣/glsl/lod`) in every raymarcher, and the checkerboard rung (`𐕣/gl/checkerboard`, `𐕣/glsl/checker`) on liminal and skybridges. Light builds for every raymarcher, chosen by `firstThatLinks` (`𐕣/journey/builds`). One pipeline (`𐕣/journey/pipeline`) with the engine-owned scene target, and an output pass that copies, upscales or runs the CRT (`𐕣/gl/outputPass`). Per-journey distance cuts: hollow-orchard's shell, liminal's cone epsilon and post, the switchback and natatorium slab bounds, foundry's tetrahedral normal, skybridges' sub-maps. Tier-0 rasterizer cuts: scenic-route's 512² shadow map and mirror every third live frame; loop-line's sky drawn last, bays sorted, no parallax, lamps culled. Constant-time seeks (`𐕣/journey/seek`: `seekSimulation`, `createSnapshotCache`, `flushTiny`). Strips decode with `createImageBitmap` (`𐕣/delta/gl`); the KTX2 path is built and off. The index compiles channel previews in idle callbacks, and skybridges has its own 4.3 KB preview.
* **§8 the broadcast.** `/broadcast` and channel 00 on the index (`src/components/Broadcast.tsx`, `src/hooks/use-broadcast.ts`). The running order is `CONFIG.broadcast.programmes`; each journey's `cues` in its `journey.ts` say where it is tuned in, how it exits and how its seam looks. `𐕣/journey/tuneIn` starts each programme. The click-to-proceed offer is read from the marks on every live frame (`EngineHost.onMarks`). The seam runs through `EngineHost.seam` and `.broadcast-seam`. The next programme's chunk and simulation are prefetched while the offer is up. Sound carries across, and `?p=` and `?t=` address the night.
* **§7 #3 targets and upscale.** Every pipeline target is allocated once, at the display's size times the governor's largest scale, and a frame fills a rectangle of it (`𐕣/journey/pipeline`, `𐕣/gl/viewRect`); the stillwater's occlusion buffers and the multisampled resolve follow (`𐕣/gl/targets`), and `wjh scale` gates it (`docs/pipeline.md`, "One allocation"). The EASU upscale with RCAS sharpening replaces Catmull-Rom from tier 1 (`𐕣/gl/outputPass`, measured by `wjh upscale`).
* **§7 #5 governor and caveat.** `failIfMajorPerformanceCaveat` is asked for first, then dropped (`𐕣/gl/context`); the governor's windows are stretches of time, `windowSeconds` (`𐕣/quality/governor`, `CONFIG`).
* **§7 #6 scenic-route streak.** The sun's streak is skipped unless the sun is on screen (`uSun` handed over as zero, `src/journeys/scenic-route/look.ts`; `docs/journeys/scenic-route.md`).
* **§6 #4 glslang.** A glslangValidator job on every build (`tools/glslang.ts`, the `glslang` job in `.github/workflows/ci.yml`), and `wjh glsl dump` writes the same builds as files (`docs/tooling.md`).
* **§8 seams and sound.** The tear and channel-flip seams (`𐕣/journey/seam`, the output pass's seam), the wearing tape (`𐕣/journey/tape`: the CRT's idle parameters as curves over the night, `CONFIG.broadcast.tape`) and the shared audio bus with crossfades and a reverb retuned at each seam (`𐕣/audio/broadcastBus`, `𐕣/audio/room`).
* **§3 `RendererSpec` and `FrameIn`.** The renderer side of the manifest is named as the plan names it: `RendererSpec<View>` (`𐕣/journey/render`) and `FrameIn<View>` (`𐕣/gl/uniforms`).
* **S5 post constants (§4, §10.2).** Decided and built: Rec. 709 luma (`postLuma`, the CRT's included), one Reinhard white point (`LOOK_REINHARD_WHITE`), the vignette and the grain are `𐕣/glsl/post`'s, applied by the film (`𐕣/gl/filmPass`). Left to a pass of their own: the veilbreak's glitch and glass shaders still weigh luma by Rec. 601.
* **§7 #7 pre-march (2026-12-19).** A coarse low-resolution pass whose distances seed each raymarcher's primary march: the march kit's `seed`, the `PREMARCH` chunk, `𐕣/gl/premarch`, on liminal, skybridges, switchback, natatorium, hollow-orchard, stairwell and foundry. Built and OFF: it saves 17 to 32 % of the scene evaluations but is not pixel-identical to the whole march, so only `?premarch=1` turns it on (`docs/pipeline.md`, "The pre-march"). Veilbreak does not have it (its march is lod-limited and its field is warped, with no declared Lipschitz bound).

**Decided not to build**

* **`Motion` in the manifest (§3).** The integration is one line in four journeys, and each keeps its own snapshot, restore and position-derived state. Moving it into the engine would rename that line and widen the simulation contract. `clock` stays the only declared motion.
* **A second deck on a second canvas (§8).** One programme is on the canvas at a time, in one context. The prefetch does what the second deck was for (`docs/runtime.md`, "The late broadcast").
* **The computed timetable (`schedule.ts`, §8).** `CONFIG.broadcast.programmes` is the running order only. Each exit is the journey's cue, read live, and the programme goes on, failing, until the viewer takes the offer. Nothing is computed from replays.
* **S2 and S4 leftovers (§4).** Previews, the film and output passes, and the full-screen vertex shaders stay single literals (S2). Foundry's six-tap normal and two-tap AO, and the stairwell's and liminal's cameras, are different algorithms and stay as they are (S4). The two mirrored journeys keep `handed: -1`, since a mirrored world cannot be made right-handed with pixels unchanged.
* **"Leave alone" (§5).** Hash functions with different constants, liminal's `3t² − 2t³`, the per-journey pointer-look formulas, the cylinder and round-bar primitives, the two `sweepProfile`s, and the two GGX implementations. Merging any of them changes pixels.
* **Partial dedupe rows (§5).** Audio: stillwater's flange knock, filters whose Q is set after a sweep, the `.value` assignments, the panner and liminal's drippers (the gate forbids a changed parameter-event order). Textures: the loaders keep their own formats, mips and wraps. Math: switchback's `v +=` (a different product order), keymap and panControl (`exp(-rate·dt)`), and the two nearest-arc-length scans (different windows, steps and wraps).
* **The depth buffer (§6 #6).** Kept on loop-line and stillwater. The plan's removal was wrong: their bay test, sky and look read it.

**In progress**

Nothing is under way.

**Open, needing real devices**

* **KTX2 on by default.** Built and off (`CONFIG.quality.compressedMaterials`): 58 % less download and about 5× less GPU memory at tier 2, with a small visual change. Needs a device check and the decision (`docs/asset-library.md`).
* **The checkerboard rung's real-GPU cost.** Measured under SwiftShader only, with `wjh checker` (`docs/journeys/liminal.md`, `docs/journeys/skybridges.md`).
* **Perf-lab device files.** `perf/devices/` holds only a `.gitkeep`. The four reference devices in §7 "Measuring it" have not been run.
* **Broadcast seam colours and fog.** The `cues.seam` values in each `src/journeys/<slug>/journey.ts` were invented. They need a look on the broadcast.
* **Worker work.** Built: KTX2 transcoding runs in a worker (`compressed.worker.ts`), and a long backward replay runs in a journey's worker (`replay.worker.ts`), both with the main thread as the fallback (§7 #8, #9).

**Later**

* **WebGPU (§7 #12).** Chrome's compatibility mode would bring WebGPU to devices with only OpenGL ES 3.1. The quality ladder and the shared target it waited for are built. Nothing is started.

## Where the code is

| area | lines | note |
| --- | ---: | --- |
| `src/journeys/` (10 journeys) | ~44,100 | ~22,300 of them GLSL in template literals |
| `src/packages/` (10 packages) | ~9,400 | the engine; `𐕣/glsl` is only 155 lines |
| `src/app`, `src/components`, `src/hooks`, `tools/` | ~5,800 | |

By journey: scenic-route 8.8k, loop-line 6.3k, switchback 5.5k, foundry 4.5k, natatorium 4.3k, liminal 3.2k, stillwater 3.2k, stairwell 3.1k, hollow-orchard 2.8k, skybridges 2.5k.

What is already right and stays: the one-direction data flow, the framework-free engine, `?t=` as a pure function of the URL, the bare harness, the probe as the refactor gate, and docs that move with the code. This plan builds on those.

## The short version

1. **The contracts are loosest where the journeys differ most.** At the audit, metadata lived in three places (`journey.ts`, `registry.ts`, `definitions.ts`) plus ten identical `page.tsx` files. Uniforms are untyped string maps in both directions, so renderers and audio cast them back (`loop-line/scene.ts:168-175`, `scenic-route/scene.ts:225-244`, six `audio.ts` files). `JourneyMarks` is not checked: three journeys report sections out of range and one never sets `terminal`. Labels are strings that `GlitchTitle` parses back with a regex. The ending policy is split between `CONFIG.signal` and journey code. There are four renderer factories, and the lite-build fallback chain is reachable from only one of them.
2. **Shader text is less duplicated than it looks, and the real cost is elsewhere.** Idiom duplication (same algorithm, renamed or re-tuned) is about 800 lines, ~5 % of GLSL code. The bigger costs: no dependency resolution, so ~1,725 lines of unused GLSL ship inside 29 programs; three different mechanisms for lite builds; constants mirrored by hand (`500.0` appears 33 times in liminal's GLSL while `kinematics.ts` defines it); two camera handedness conventions; and `sdCylY(p, h, r)` in natatorium against `sdCylY(p, r, h)` in foundry.
3. **About 1,200 lines of TypeScript can go.** Section-table lookups ×9, `signalAge` counters ×8, marks builders ×10, audio timers ×9 (two dead), all-or-nothing program sets ×3 (one leaks), camera matrices ×4, bloom ×2 and composite binding ×3.
4. **The raymarchers have one lever: resolution.** Below the governor's floor nothing else gives. Five of seven raymarchers have no light build, and switchback (152 KB of source) and hollow-orchard (a 12-way stage switch inlined 240 times) are compile risks on phones. Device tiering never looks at the GPU. Shader compile is synchronous. The CRT pass copies the back buffer every frame.
5. **The tools are slower than they need to be and gate less than they could.** A `--bare` probe reloads and recompiles the page for every instant (natatorium 0–120/8: 192 s; the same 16 instants on one held page: 15 s, identical rows). Baselines live in `/tmp`. CI does not run `next build`, does not probe, and never compiles a lite build.

## 1. Fix first

Defects found during the analysis. Most are small and independent; do them before the refactor so the refactor's baselines are of correct code.

| # | defect | where | fix | gate |
| --- | --- | --- | --- | --- |
| 1 | Loop-line rail joints never sound: the leftover distance is thrown away every frame, and 60 fps travel (≤ 0.35 m) never reaches `JOINT_PITCH` 12.5 | `loop-line/audio.ts:332-343` | accumulate the remainder (an odometer, §5) | listen |
| 2 | Loop-line relay clicks and birds stop for good: their timers return without rescheduling when muted or outside the bay | `loop-line/audio.ts:151-171` | always reschedule; act only when unmuted and in the bay | listen |
| 3 | Scenic-route leaks every linked program when any of its 25 fails | `scenic-route/scene/programs.ts:11-43` | dispose what linked (`createProgramSet`, §5) | `glsl` |
| 4 | Switchback's section heading takes "45 KM/H" as its title and re-announces on every km/h change: the speed is inside `label()`, and the heading takes the label's last ` · ` part | `switchback/kinematics/state.ts:301-311`, `GlitchTitle.tsx:76-82` | speed into `detail()` | probe (labels change, intended); look |
| 5 | Hollow-orchard stalls without setting `terminal`, so a forward jump searches up to 18,000 steps in one frame | `hollow-orchard/kinematics.ts:585`, `transport.ts:221-229` | set `terminal` on the stall | contract test (Phase 0) |
| 6 | Marks out of range: liminal reports section 666 of 7; the stairwell's purgatory and the switchback's fall report section 6 of 1 | `liminal/kinematics.ts`, `stairwell/kinematics.ts:322-331`, `switchback` | report an in-range index; keep the displayed number in the label | contract test |
| 7 | `?t=` and the harness always render at tier 2: the frozen frame and the harness omit `quality`, so no tool ever sees a phone path | `engine.ts:489`, `tools/harness/entry.ts:240` | pass `quality`; add `?tier=` | probe at `?tier=0` |
| 8 | `heavy` defaults to 0 in one place and 1 in three | `gl/program.ts:220`; stairwell, loop-line, scenic `?? 1` | one default in `FrameIn` (§3) | probe |
| 9 | Foundry declares `uHeavy` and never reads it; `MAX_SUBSTEPS` 6 at 1/120 s covers 50 ms, so below 20 fps the physics drops time | `foundry/glsl/foundation.ts:13`, `foundry/physics.ts:13,187-193` | read it (steam, sparks); raise the cap or carry the remainder | probe; foundry tests |
| 10 | Unwrapped clocks fed to sin hashes (the trap in `gotchas.md`) | `liminal/shaders.ts:132,137`; `switchback/glsl/main.ts:176`; `natatorium/shader.ts:382` | `mod(iTime, 3600.0)` as the stairwell's copy does | look at t = 3000 |
| 11 | Possible NaN in the liminal preview: `pow(1.0 - r, 3.0)` with `r = length(uv)` past 1 in the corners | liminal `preview.ts` (was `registry.ts:46`) | done: `pow(max(1.0 - r, 0.0), 3.0)` | `glsl previews` |
| 12 | Every bare harness run leaks its 8.4 MB bundle directory | `tools/harness/serve.mjs:54` | remove it in `close()` | — |
| 13 | Tools step time with `t += step`, so 32 of 101 instants at `--step=0.1` replay one step more than a typed `?t=` | `tools/journey.mjs:299,314,352,424,509` | `+(from + i * step).toFixed(6)` | probe |
| 14 | Dead uniform `uLoopProgress`, uploaded every frame and read by nothing | `stairwell/kinematics.ts:309` | delete | probe (JSON key set changes) |
| 15 | `/Android [4-8]\b/` never matches under the reduced user agent ("Android 10; K") | `quality/device.ts:55` | replace with GPU-name tiering (§7) | — |

## 2. Phase 0: the safety net

Everything after this depends on proving "nothing moved", cheaply.

* **Held-page probe.** `journey.mjs --bare` navigates once and calls `__harnessFrame(t)` per instant (as `shoot-gifs.mjs` already does); `entry.ts:265-272` also returns the uniforms and size so `probe --json` keeps its shape. About 13× faster. Fix #12 and #13 in the same change.
* **Shader digest.** `tools/shader-digest.ts`: a raw md5 and a comment/whitespace-normalised md5 of every exported program and every build. Committed as `baselines/shaders.json`. This is the md5 gate `gotchas.md` asks for and no tool provides.
* **Affordances.** `?tier=0|1|2`, `?build=<n>` (which lite build to link), and `quality` passed in the frozen frame (#7). Without them the cheap paths are untestable.
* **The contract test.** `src/journeys/contract.test.mjs` over `JOURNEY_DEFINITIONS`, no GL: `0 ≤ section < sectionCount`, `progress ∈ [0, 1]`, `loop` and `signalAge` never decrease, `terminal` once the position stops, a seek is deterministic, and every key `uniforms()` emits is declared in the shader. It fails today on liminal, stairwell, switchback and hollow-orchard; those cases are recorded as known until §1 #5–6 land. It also gives the five journeys with no tests at all (hollow-orchard, liminal, loop-line, natatorium, skybridges) their first.
* **Committed probe baselines.** Per-journey ranges in `CONFIG.tools.probe` (the ranges are folklore today: `AGENTS.md` says 0–120/8, the specs use `--to=280`, `440`, `620`); `baselines/probe/<slug>.json`; `probe --check` prints a row diff (time, label, which statistics and which uniform keys moved) and exits 1; `--update` rewrites. In CI, render the merge-base and HEAD **in the same job with the same browser** and diff the two, so a runner's Chrome update cannot fail a build.
* **CI gaps.** Add `bun run build` (it runs only on deploy today, so a broken build is found after the merge) and `bun tools/verify-geometry.ts`.

## 3. One interface for every journey

**Status (2026-11-30):** the structural half is built. `𐕣/journey/timeline` (`TimelineSpec`, `Ending`, `Track.locate`), `𐕣/journey/ending` (`EndingClock`), `𐕣/journey/run` (a simulation and its timeline in motion), the structured `SectionLabel` the heading renders, `buildFrame` (one frame builder for the live frame, `?t=`, the transport, `tuneIn`, the continuity walk and the harness) and `𐕣/glsl/uniforms` (`uniformBlock`) are in, and all ten journeys declare a `timeline` and, where they have a simulation, a typed uniform block; the `fromLegacy` adapter is gone. Built since: the typed `state()` (`JourneySimulation<Snapshot, View>`, `frame.state`, `defineJourney<View>`; every look, effect, scene and soundtrack reads the view, and the string-keyed uniform readers are gone) and `cues` (`entry`, `exit`, `seam` on every definition, read by the broadcast). `Motion` is not built, on purpose: the integration it would own is one line (`pos += speed * min(dt, cap)`) in four journeys, each of which keeps a snapshot, a restore and a state derived from the position; moving it into the engine would rename that line and widen the simulation contract, not remove duplication, so `clock` (the one motion with no simulation) stays the only declared motion. The renderer side of the sketch is named as the code names it: `RendererSpec<View>` (`𐕣/journey/render`, what `raymarch()` and `scene()` return) and `FrameIn<View>` (`𐕣/gl/uniforms`, what every renderer's `draw` takes, with the simulation's typed view as `state`); they were `RenderSpec` and `FrameUniforms`, renamed with no change to a type or a byte drawn. The sketch's second parameter (the uniform schema) stays in the sketch: the uniform block is `uniformBlock`'s, not the frame's. Section lookups left in simulations are the geometry's own (the natatorium and switchback slot tables, `placeInLoop`, the stairwell and loop-line scene lookups), not marks.

The goal: a journey is one manifest, and the engine derives everything structural from it. Marks, labels, the ending clock, the signal uniform and the frame object are built once, by the engine, the same way for the live frame, `?t=` and the harness. At the audit the fallback `sim?.marks?.() ?? marksAt?.(t)` alone was written four times (`frame.ts:47`, `transport.ts:131`, `engine.ts:506`, `entry.ts:147`).

### What the ten journeys have in common, and where they differ

| journey | renderer | motion | ending |
| --- | --- | --- | --- |
| liminal | 2 passes, WebGL 1 | speed integral | a section never left (the abyss) |
| stairwell | 2 passes, WebGL 2, HDR | speed table | a section never left (purgatory) |
| skybridges | one quad, lite chain | `z = 5t` | laps (2) + a 40 s hold |
| foundry | one pass, WebGL 2 | fixed-step rigid-body physics | an event (oblivion) |
| hollow-orchard | one quad | speed integral | an event (the stall) |
| natatorium | one quad | speed integral | laps (5) |
| switchback | one quad | gravity ODE | a section never left (the fall) |
| loop-line | geometry, MSAA, bloom | closed curve, eased speed | laps (5) |
| scenic-route | geometry, 25 programs | closed curve, gearbox ODE | laps (3) |
| stillwater | geometry, HDR, bloom | pure function of time | laps (3, kept in journey code) |

Three ending kinds, three motion kinds, three renderer shapes. That is small enough to name in types.

### The manifest (sketch)

```ts
// the manifest sketch (the code is journey.ts and meta.ts)

export interface JourneyMeta {      // src/journeys/<slug>/meta.ts: light; the index imports only these
  slug:     string;
  title:    string;
  tagline:  string;
  tags:     readonly string[];
  accent:   string;
  gradient: readonly [ string, string ];
  poster:   string;
  preview:  string;                 // GLSL ES 1.00, self-driving from iTime
}

export interface SectionSpec { name: string; length: number }   // metres or seconds

export type Ending =
  | { kind: 'laps'; laps: number; holdSeconds?: number }          // natatorium, loop line, scenic, skybridges, stillwater
  | { kind: 'section'; afterLaps: number; section: SectionSpec }  // liminal, stairwell, switchback
  | { kind: 'event' }                                             // foundry, hollow-orchard: sim.ended()

export interface TimelineSpec {
  lap:        readonly SectionSpec[];
  ending:     Ending;
  word?:      'LAP' | 'LOOP';
  bareFirst?: boolean;
}

export type Motion =
  | { kind: 'clock'; speed: number }                  // position = speed * t
  | { kind: 'speed'; maxStep: number }                // u += v(u) * min(dt, maxStep)
  | { kind: 'fixed'; step: number; maxSub: number }   // foundry

export interface Simulation<U extends UniformSchema, S> {
  step (dt: number, time: number): void;
  position (): number;              // along the lap, for the track
  state (): S;                      // typed: what the renderer and the audio read instead of casting uniforms
  write (out: Uniforms<U>): void;   // fills preallocated arrays in schema order
  event? (): string | undefined;    // 'THE CABLE PARTS': overrides the title, keeps the number
  ended? (): boolean;               // for Ending 'event'
  detail? (): string;               // '45 KM/H', never inside the label
}

export interface FrameIn<U extends UniformSchema, S> {
  time:     number;
  pointer:  { x: number; y: number };
  quality:  QualityHints;           // always present, under ?t= too
  lod:      number;                 // 0..1, the governor's ladder (§7); `heavy` folds into it
  uniforms: Readonly<Uniforms<U>>;
  state:    S;
  marks:    JourneyMarks;
  signal:   number;
}

export interface Renderer<U extends UniformSchema, S> {
  loads?: readonly { ready: boolean; progress?: number }[];      // the engine derives ready() and progress()
  resize? (w: number, h: number, quality: QualityHints): void;   // called on change, not checked per draw
  draw (frame: FrameIn<U, S>): void;
  dispose (): void;
}

export interface RendererSpec<U extends UniformSchema, S> {
  context: 'webgl' | 'webgl2';
  depth?:  boolean;
  builds?: readonly Build[];        // the lite chain, for every renderer kind
  create (gl: AnyGl, canvas: HTMLCanvasElement, build: Build): Renderer<U, S> | null;
}

export interface JourneyManifest<U extends UniformSchema = UniformSchema, S = unknown> {
  meta:              JourneyMeta;
  timeline:          TimelineSpec;
  motion:            Motion;
  uniforms:          U;             // the schema, shared with the shader (§4)
  renderer:          RendererSpec<U, S>;
  createSimulation?: () => Simulation<U, S>;
  createAudio?:      () => Audio<U, S>;
  cues?:             BroadcastCues; // §8
}
```

The engine then owns, once: `Track.locate(position)` (cumulative section starts and the lap wrap), the `EndingClock` (counts `signalAge` on one time base; today some journeys count on the capped step and some on raw `dt`), marks that are in range by construction, a structured `SectionLabel` the heading renders without a regex, the `uSignalLoss` uniform, and one `FrameIn` for every path. `CONFIG.signal.lossLaps` and `holdSeconds` stay in the config file and are read through `Ending`.

### Typed uniforms

```ts
export const NATATORIUM_UNIFORMS = uniformBlock({
  uSecA: vec4(3), uSecB: vec4(3), uSecC: vec4(3), uSecD: vec4(3),
  uCam:  vec4(), uLook: vec4(), uWave: vec4(),
})

NATATORIUM_UNIFORMS.glsl                 // 'uniform vec4 uSecA[3];\n...', interpolated into the shader
type N = Uniforms<typeof NATATORIUM_UNIFORMS>  // what sim.write() fills; a misspelt key or short array is a tsc error
```

One object declares both sides, so the simulation, the shader and the audio cannot drift (today the natatorium contract is written in three places: `shader.ts:23-30`, `glsl/foundation.ts:8-19`, `kinematics.ts:415`). Values stay plain `number | number[]` and the schema's key order is the emit order, so probe JSON is unchanged (a `Float32Array` would serialise as an object). Keys only the audio reads (the stairwell's `uSeam`) carry an `audio` tag.

### One route, one registry

* `src/journeys/<slug>/meta.ts` replaced the registry entries and `definitions.ts`. At the audit the registry imported every preview from the journeys' full `shader.ts` modules (`registry.ts:14-22`), whose top-level values are built by concatenation and function calls a bundler may not drop; the index, and every journey page through the old `getJourney`, probably carries every journey's main shader. Confirm with a build analysis first; `stillwater-service/preview.ts` is already the right shape.
* Ten identical `page.tsx` files become one `src/app/journeys/[slug]/page.tsx` with `generateStaticParams`, each slug lazily importing its manifest so the bundles stay split. **Read `node_modules/next/dist/docs/` on dynamic segments and static export before writing it** (this Next.js has breaking changes).

### Migration

A temporary adapter, `fromLegacy(definition)`, let the engine run both shapes, so journeys moved one per commit (it is gone). Each commit is probe-identical except for the label and marks fixes it declares. Suggested order, simplest first: skybridges (no simulation) → stillwater (pure function of time) → loop-line and scenic-route together (they share a near-identical curve ride, §5) → natatorium → switchback → hollow-orchard → stairwell → liminal → foundry (physics, the fixed-step integrator). Delete the adapter with the last one.

## 4. Modular shader and scene authoring

### Decision: stay in TypeScript template literals

A `.glsl` loader with `#include` would be needed in four places (Next/Turbopack, the bun harness, `bun test`, Node type stripping in `tools/`), tsc and knip would lose sight of the imports, and "GLSL constants mirror their TS source" needs TS anyway. Keep the strings; add structure to them.

### `𐕣/glsl`, grown from 4 modules to 10

```ts
// 𐕣/glsl/chunk
export type Dialect = 'any' | '300'

export interface Chunk {
  readonly id:      string            // dedup key: 'hash/hash21', 'march/normal:mapScene'
  readonly deps:    readonly Chunk[]
  readonly source:  string            // emitted verbatim
  readonly dialect: Dialect           // Δ's SURFACE is '300': pulling it into an ES 1.00 preview throws
  toString (): string                 // === source, so `${HASH21}` stays byte-identical during migration
}

export function chunk (id: string, source: string, deps?: readonly Chunk[], dialect?: Dialect): Chunk

// 𐕣/glsl/program
export interface ProgramSpec {
  dialect:   '100' | '300';
  stage:     'vertex' | 'fragment';
  defines?:  readonly (readonly [ string, string | number ])[];   // ordered, emitted after #version
  uniforms?: UniformBlock;
  chunks:    readonly Chunk[];
  main:      string;
}

/** Depth-first, each id once; throws on a cycle, a '300' chunk in '100', or a function defined twice. */
export function program (spec: ProgramSpec): string

/** Quality variants: the same program under each rung of a define ladder. */
export function builds (base: Omit<ProgramSpec, 'defines'>, ladder: readonly ProgramSpec['defines'][]): string[]
```

* **Dialect shim.** `'300'` emits `#version 300 es`, precision, the defines, `out vec4 fragColor`. `'100'` maps `fragColor`, `texture` and `in`/`out` with defines. Previews stop hand-writing their header (`uniform vec2 iResolution` is declared in 19 files, `precision highp float` appears 54 times).
* **One mechanism for lite builds.** `builds()` replaces the skybridges ladder and its `.replace('#define NO_BLAST', …)` surgery (`skybridges/shader.ts:26-100`), liminal's `#define LITE` prefix (`liminal/renderer.ts:21`), foundry's hand-placed defines after `#version` (`foundry/shader.ts:78-83`) and the regex that cuts varyings out of loop-line's `FRAG_COMMON` (`loop-line/shader/world.ts:299`). Emitting each define as `\n#define K V` reproduces every current skybridges string byte for byte (checked).
* **Kits, as generators** (ES 1.00 has no function pointers, so they take the map function's name, as `noise.ts`'s `valueNoise2('hash21')` already does):
  * `𐕣/glsl/march`: `normalTetra({ map, eps })`, `normalLoop` (the driver-safe form skybridges needs), `occlusion({ map, taps, h0, dh, decay, gain })`, `softShadow({ map, steps, k })`, `march({ map, steps, t0, eps: [ a, b ], k, tMax, onStep, rescue })`. The eight march loops share one skeleton and differ in every parameter (step counts 80–120, epsilons fixed or cone, step factors 0.48–0.95, three different out-of-steps rescues); `onStep` carries foundry's steam and liminal's god rays.
  * `𐕣/glsl/camera`: `cameraRay({ yaw, pitch, roll, focal, handed })`. The forward-vector line is written seven times under two conventions (`cross(Y, fwd)` with `+uPointer.x` in switchback, foundry, skybridges; `cross(fwd, Y)` with `-uPointer.x` in hollow-orchard, natatorium). The kit encodes the convention once, as a parameter.
  * `𐕣/glsl/post`: `grain(salt, amp)`, `vignette(kind)`, `reinhardWhite(W)`, `gamma`, `ldrEncode`/`ldrDecode` as one pair (loop-line and the stairwell encode and decode in separate files with nothing tying them together), `pointScatter` (the in-scatter integral, three copies with three clamps).
  * `𐕣/glsl/evals`: `EVAL_TICK`, an empty statement unless `#define WJH_EVALS`; with it, scene evaluations per pixel come out as R·256+G. This makes the count `docs/tooling.md` recommends a first-class probe mode instead of a hand edit nobody commits.
* **Proven on real code.** `normalTetra` and `occlusion` regenerate natatorium's `calcNormal`/`calcAO`, hollow-orchard's `calcNormal`/`calcAO` and switchback's `calcAO` byte for byte. Five functions become two generators with every md5 unchanged.

### The scene kit, for the three rasterized journeys (and the two pass renderers)

All in existing packages: `createProgramSet(gl, specs)` in `𐕣/gl/program` (all-or-nothing, disposes on failure; fixes §1 #3), `createCamera()` in `𐕣/math/camera` (perspective → lookAt → multiply → invert, four copies), the bloom and composite helpers that were beside `createPostChain` in `𐕣/gl/targets` (the film owns them now), `QUAD_UV_VS_300` in `𐕣/gl/quad` (three byte-identical copies), `createSweepMesh` in `𐕣/gl/mesh` (seven call sites), `materials.bindSamplers()` on Δ's material arrays (six sites), `sphereVisible()` for culling (two), and the pass chain for liminal, stairwell and foundry (compile, target re-creation on resize, final draw; once `createPassChain` in a passes module, now the pipeline in `𐕣/journey/pipeline`).

### Staging, by what has to stay identical

**Status.** S1, S2 and S3 are done. `𐕣/glsl/chunk` and `𐕣/glsl/program` (with `builds`) exist with tests; skybridges, liminal and foundry use them for their defines and ladders; the stairwell's noise, crtRoom's box primitives and the asset browser's vertex stage use the shared ones; Δ's `SURFACE_GLSL` and `SKY_GLSL` are one chunk per function. Not done: previews, the film and output passes and the full-screen vertex shaders are single literals and stay as they are; S4 (the march, camera and post kits, and `𐕣/glsl/evals`) and S5 (luma, grain, vignette, Reinhard white point, handedness) are done below.

**S4/S5 status (this run).** `𐕣/glsl/march` has `normalTetra`, `normalLoop`, `occlusion`, `softShadow` and `march`; `𐕣/glsl/camera` has `cameraRay` with `handed`; `𐕣/glsl/evals` has `EVAL_TICK`/`WJH_EVALS`. Gate held: all ten `wjh probe --check` identical. Converted: the primary march in all seven raymarchers, liminal's two reflection marches and natatorium's, three soft shadows (switchback, stairwell, liminal), the normal at five sites (natatorium, orchard, switchback in its unit-weight form, stairwell, liminal) plus skybridges' looped one, AO at four (switchback, natatorium, orchard, stairwell, liminal), the camera ray in five (switchback, natatorium, orchard, skybridges, foundry). Left: foundry's six-tap central-difference normal (a different algorithm) and its two-tap inline AO (not the loop); the stairwell's and liminal's camera (look-at targets, a conditional tilt, a pointer that moves the target). Handedness: one basis, with the mirror a parameter; the two mirrored journeys cannot be turned right-handed with pixels unchanged (the world is not its own mirror image), so `handed: -1` stays, and the pointer's sign stays in each journey's yaw expression.

**S4 post kit (done).** Most of the post copies had already gone into the shared film pass (`𐕣/gl/filmPass`), so what was left was small: `𐕣/glsl/post` is now `POST_LUMA` (`postLuma`), `POST_VIGNETTE`, `POST_REINHARD` and `POST_GRAIN` (`postVignette`, `postReinhard`, `postGrain`; the film calls all three, and the unused `postBloom` is gone) and `POST_ENCODE` (`postEncode` and its inverse `postDecode`, one pair, the film decodes with it). The literal Rec. 709 dots and the three hand-written `c / (1 + c)` encodes (loop-line twice, stairwell) call them. There is no grain, vignette or in-scatter copy left to parameterise: one grain, one salt and one vignette formula live in the film, and the in-scatter integrals differ in what they integrate. Pixel-identical: all ten probes identical, `wjh film` byte-equal for every journey, the digest changed only by the added `postDecode` line and the luma calls. Handedness (decision e) was confirmed, not changed: `cameraRay` takes `handed`, and the two mirrored journeys keep `handed: -1`. `pointScatter` is not a kit: the in-scatter integrals (skybridges, loop-line, natatorium, scenic-route, stairwell, foundry) march different media and clamp differently on purpose, so a shared integral would be a parameter list as long as the code it replaced; left as journey code.

**S5, decision a: luma (done, changes pixels).** Rec. 709 everywhere in the journeys' shaders and effects. The four Rec. 601 sites left were scenic-route's glow threshold (a bright pass; the 0.82 knee moves by under a percent), liminal's engraving desaturate, stairwell's purgatory drain, and foundry's weightless desaturate. Probe: scenic-route t=24 dark 0.298 to 0.297; liminal t=48 mean 62.5 to 62.6, t=120 dark 0.063 to 0.064; stairwell mean at t=104/112/120 49.5 to 49.6, 115.5 to 115.3, 85.7 to 85.6; foundry identical. Left: `𐕣/gl/outputPass` has three 601 dots in the CRT display chain (another run's file).

**S5, decision c: vignette (done, changes pixels slightly).** Every journey's corners are the film's vignette now. Stillwater's sensor effect carried its own (`smoothstep(0.12, 0.6, r^2)` as a multiplier raised to 1/2.2); it is the film's, after the encode and in frame fractions, inner 0.39, outer 0.8, strength `1 - (1 - s)^(1/2.2)` (fit: weight error 0.023 at worst times a strength of about 0.17; film frames differ by at most 3 of 255 outside the sensor noise's own variation). Probe means move by 0.1. Kept, and why: switchback's `smoothstep(0, 1.6, dot(uv, uv))` is a centre-weighted desaturation, not a vignette; skybridges' 'falloff' is the run's decay in time, not a spatial one; foundry's after-encode vignette was already the look's `vignetteAfterEncode`. The landing-page previews had eight hand-written vignettes in five shapes (0.35 to 0.4 inner, 0.95 to 1.15 outer, a quadratic, two reversed smoothsteps, three aspect-scaled); all eight call `postVignette(uv, 0.42, 1.12, strength)` now, each with its old strength (foundry 0.55, hollow-orchard 0.7, switchback 0.55, natatorium 0.38, loop-line 0.6, stairwell and scenic-route 1.0, skybridges 0.25) and the round, aspect-free shape. Preview frames move by a mean 0.1 to 5.4 of 255 (largest: scenic-route, whose corners are lighter), at most 40 at one corner pixel.

**S5, decision b: grain (done, changes pixels: the noise pattern only).** There was already one grain on the live path (the film's `postGrain`, one salt; amplitude is each look's). What remained were six landing-page previews with their own hash and salt (91.7, 71.3, 51.7, 91.0, none): foundry, hollow-orchard, switchback, natatorium, stairwell and loop-line; they call `postGrain` now, each keeping its amplitude (0.035, 0.04, 0.03, 0.025, 0.02, 0.03). Mean frame brightness cannot move (the noise is zero-mean); the pattern differs, so a preview frame differs by the noise's own amplitude (mean 2.5 of 255 at most). Kept, and why: stillwater's sensor noise is a display effect with its own character (triangular, tinted, heavier in the shadows by a luminance weight), not film grain; loop-line's `(hash12 - 0.5) * 0.002` is a dither against banding in the long dark halls, static, and an order of magnitude below any grain; `𐕣/web/crtRoomShader` (the room behind the index) and `𐕣/gl/outputPass` are the CRT's, not a journey's.

**S5, decision d: Reinhard white point (done, changes pixels in two previews).** On the live path every Reinhard was already the film's, at `LOOK_REINHARD_WHITE` = 2.7 (switchback, natatorium; the others use ACES or none). Two previews were left: switchback's (W = 2.0) and loop-line's (plain `c / (1 + c)`, no white point); both call `postReinhard(col, LOOK_REINHARD_WHITE)` now. Switchback's preview moves by a mean 1.4 of 255 (highlights a little brighter), loop-line's by 3.7 (the mouth and lamps). Kept, and why: stairwell's preview `c / (1 + 0.35 c)` followed by a smoothstep S is one tuned print curve, not a white-point Reinhard (it saturates at 2.9 and the S rides on it); natatorium's and foundry's previews are ACES fits, which the film also offers.

| stage | what | gate |
| --- | --- | --- |
| S1 | `𐕣/glsl` constants become chunks; define emitter; `normalTetra`/`occlusion` at the five proven sites; uniform schema with an indent option | raw md5 of every program unchanged |
| S2 | `stairwell/shaders.ts:163` becomes `valueNoise2('hash12')`; crtRoom uses the shared `SD_BOX`/`SD_ROUND_BOX`; `QUAD_UV_VS_300` | normalised md5 unchanged |
| S3 | renames (`stainNoise`, `vnoise2`, `rot2`, stillwater's `hash12`); every program assembled through `program()`; Δ's `SURFACE_GLSL` split into one chunk per function, which drops the ~1,725 dead lines | md5 changes, pixels do not: probe byte-identical, `glsl` on every build |
| S4 | march, camera and post kits, with today's constants as parameters | probe byte-identical |
| S5 | harmonising constants: 17 grain copies with 7 salts, 16 vignettes in 4 formulas, Reinhard W of 2.0/2.6/2.7, Rec.601 at 13 sites and Rec.709 at 12, the two handedness conventions | a deliberate visual change, reviewed with posters, one commit per decision |

Traps known in advance: interpolation indents only the first line (liminal uses four spaces, the rest two), so generators take an `indent`; a tag function must use cooked strings (`delta/glsl.ts:108` escapes a backtick); re-associating arithmetic (`vec2(1, -1) * e` against `vec2(e, -e)`) moves low bits; skybridges' normal must stay a loop; `#version` must stay on the first line; and the cylinder argument order (natatorium and the stairwell `(p, h, r)`, foundry `(p, r, h)`) must be resolved before one shared primitive exists.

## 5. Deduplication and abstraction

Ranked by payoff against risk. Lines are net of the new shared code.

| # | similarity | copies | home | lines | gate |
| --- | --- | ---: | --- | ---: | --- |
| 1 | all-or-nothing program sets | 3 | `𐕣/gl/program` `createProgramSet` | ~60 | probe, `glsl` |
| 2 | repeating audio timers (two dead, §1 #2) and epsilon-guarded `ramp` | 9 + 5 | `JourneyAudio.every()`, `.glide()` | ~110 | listen |
| 3 | rail-joint odometer (one broken, §1 #1) | 3 | `𐕣/audio/engine` `createOdometer` | ~20 | listen |
| 4 | filter / LFO / oscillator wiring (~33 filters, 12 LFOs) | 8 files | `𐕣/audio/nodes` (promote loop-line's local helpers) | ~150 | listen |
| 5 | section-table lookup and cumulative starts | 9 + 4 | a segments helper in the math package, wrapped by `Track` (`𐕣/journey/timeline`) | ~90 | probe all ten, contract test |
| 6 | `signalAge` counters and marks builders | 8 + 10 | `EndingClock` (`𐕣/journey/ending`), and the marks built in `𐕣/journey/run` | ~130 | probe across each ending |
| 7 | labels parsed back by regex | 1 parser, 10 producers | structured `SectionLabel` | ~50 | probe (labels identical except switchback) |
| 8 | scene kit: camera, sampler binding, loads, culling, composite | 4 + 6 + 5 + 2 + 3 | §4 | ~110 | probe on 5 journeys. **Camera done** (`𐕣/math/camera`: loop-line, scenic-route camera and mirror, stillwater; the scenic light stays on `ortho`, not a perspective). **Sampler binding and culling done**: `materials.bindSamplers(gl, unit, prog?)` (Δ, six sites; the two that set uniforms in another place keep their own), `sphereVisible` in `𐕣/geometry/cull` (loop-line bays, scenic chunks), `createSweepMesh` in `𐕣/gl/mesh` (scenic's seven sweeps and stillwater's flume). Loads not merged: the texture loaders upload different formats, mips and wraps, and the shared part is a five-line guard. Composite pending |
| 9 | closed-curve ride (step cap, lap wrap, lap band, km/h, marks) | 2 near-identical | `createCurveRide` | ~70 | probe across the ending. **Done as `CurveRide`** (`𐕣/journey/curveRide`, an abstract class: the rides keep their state in private fields that snapshot and restore read, so a factory would rewrite every one). The rides are not near-identical past the wrap: loop-line's speed approaches a bay's target, scenic's integrates throttle, drag and gravity; each keeps its own speed law, pose and position |
| 10 | march / normal / AO / shadow | 8 / 8 / 6 / 3 | `𐕣/glsl/march` | ~200 GLSL | md5 then probe |
| 11 | camera basis | 7 | `𐕣/glsl/camera` | ~60 GLSL | probe |
| 12 | folded post (vignette, soft bloom, Reinhard, grain, gamma) | 4 journeys, 17 grains | `𐕣/glsl/post` | ~120 GLSL | probe (S4), posters (S5) |
| 13 | bloom pyramids over the same targets | 4 | `𐕣/gl/targets` | ~80 | probe |
| 14 | CRT interference post: the stairwell's is a copy of liminal's | 2 | `𐕣/glsl/post` | ~35 GLSL | probe |
| 15 | exponential approach, small vector maths, nearest arc length | 6 + ~10 + 2 | `𐕣/math/scalar` `approach`, `𐕣/math/vec3`, `curve.nearestDistance` | ~60 | probe. **Done for the exact copies**: `approach` at seven sites (loop-line 2, scenic 4, switchback's check 1), `lerp3`, `cross3`, `norm3` (natatorium, hollow-orchard, scenic maw). Left: switchback's `v +=` with a trailing `* grip` (a different product order), keymap and panControl (`exp(-rate·dt)`, not `h/tau`), and the two nearest-arc-length scans, which differ in window, step and wrap (stillwater pre-wraps `(s + L) % L` and scans ±6 m at 0.02; scenic scans the whole loop at 1 m, then refines) so one helper would move their bits |

Roughly 1,200 TypeScript lines and 800 GLSL lines, plus the ~1,725 dead GLSL lines S3 drops.

**Audio (rows 2–4, done 2026-11-30, gate: `src/journeys/audio.test.mjs`, logs in `baselines/audio/`).** `every`, `glide`, `createOdometer` (with the switchback's stall rule), `bufferSource` and `blip` are in use by all eight audio journeys, and every inline `setTargetAtTime` is a `glide`. The logs are unchanged. Net: the journeys lost 17 lines and the shared packages gained 47, mostly the new builders' docs, so the row estimates were high. The rest of the inline sites would need a changed parameter-event order to join a helper, which the gate forbids. Not done: stillwater's flange knock (one fire per crossing and no remainder, so not an odometer), the filters whose Q is set after a sweep, the `.value` assignments, the panner and the liminal drippers. Residual the gate cannot see: `glide` reads `currentTime` at each call where some code read it once per update, a difference of at most one render quantum.

**Leave alone** (merging changes pixels or behaviour, and would need an accepted new baseline): the hash functions with different constants (`props/hash.ts`, `city.ts:59`, `walker.ts:59`, `scalar.hash1`, `signalHash`), liminal's own `3t² − 2t³` (not bit-identical to `smoothstep`), the per-journey pointer-look formulas, the cylinder and round-bar primitives and the two `sweepProfile`s (vertex order and UVs differ), and the two GGX implementations (Δ's `shadeBrdf` against scenic-route's height-correlated one).

## 6. Dev tooling

Ranked by payoff over effort. The first three are partly in Phase 0.

1. **Held-page seeks** (S). One page per run, `__harnessFrame(t)` per instant: ~13× faster probe, scan, film and contact.
2. **Committed baselines and `probe --check`** (M). Row diffs instead of `cmp`'s "differ"; merge-base against HEAD in CI.
3. **One CLI, `wjh`** (M). `tools/wjh/` under bun: one `util.parseArgs` parser (there are five today, `journey.mjs:140`, `shoot-gifs.mjs:54`, `shoot-posters.mjs:213`, `serve.mjs:171`, `delta/build.mjs:42`), one `launch({ gl, mobile })` (five launch sites; `mobile` sets Playwright's `isMobile` and reaches the phone builds), one URL builder (three env names for one base URL), one ready-wait, one pixel reader, slugs validated against the definitions, `--bare` the default. Under bun the tools can import `𐕣/*` directly instead of relative `.ts` paths. `package.json` scripts for it; `journey.mjs` stays as a thin shim for one release because the docs quote it.
4. **GLSL dump, lint and breadth compile** (M). **Done in part:** `bun run glslang` (`tools/glslang.ts`, CI job `glslang`) compiles every program, flag variant and stage pair with glslangValidator at ES 1.00 or 3.00 and maps errors to `src/journeys/…ts:line` (`docs/tooling.md`, "Gates"). Not done: the `wjh glsl dump` capture of what a page compiles; the validator checks the builds `tools/programs.ts` lists and the variants above, not what a browser asks for. `wjh glsl dump` captures every source a page compiles (patch `shaderSource` in an init script), every build included. `wjh glsl lint`, in `bun run check`: `pow(` with an unguarded first argument unless annotated `/* pow-ok: reason */` (61 of 137 sites are not syntactically guarded), a backtick on a GLSL comment line found in the TS source so the message points at the right line, preview shaders reading anything but `iTime`/`iResolution`/`uPointer`, `#version` not first. `glslangValidator` on every dumped build (milliseconds each, against 8–27 s of SwiftShader compile) so lite, diag and preview builds are compiled in CI at all; the browser `glsl` gate stays for what ANGLE enforces. Compile errors mapped from the assembled line back to a TS file and line.
5. **Shader stats and budgets** (S–M). Bytes, lines, loops, call sites of `map` per program, time to first frame; `perf/budgets.json` in CI (for example: more than N `map` call sites requires a light build).
6. **Scene evaluations per pixel as a probe mode** (done). `wjh probe --evals`: mean, p95, max per instant and a heatmap, `--update`/`--check` against `baselines/evals/` with `CONFIG.tools.evals.margin`, in the CI probe-diff job. The perf signal that is the same on every machine.
7. **Route and timeline inspector** (M). `wjh sweep <slug>` steps the simulation headless (all ten run 120 s in under a second) and plots every uniform and the marks with section bands; journeys declare continuity per channel (`{ uCam: 'C1', uSection: 'step' }`) and `continuity.test.mjs` applies the 2 cm `|df|/ds` rule from `gotchas.md` to all of them.
8. **Harness dev mode** (M–L). **Done:** `wjh dev <slug>` (docs/tooling.md, "The dev harness"). `serve.mjs --dev`: file watch, hot-swap of the renderer in the same context keeping `t` when only shaders changed (a deterministic re-seek when the simulation changed), a vanilla-DOM panel with a scrubber, section and lap jumps, uniform sliders (`?u.name=` already exists in the harness), `?def.NAME=` define overrides, heavy/build/tier/size toggles, the evals heatmap, and "copy repro" (the URL and the matching `wjh shot`).
9. **Lint teeth** (S). The rules `docs/design-system.md` lists as conventions: `no-restricted-imports` for react, next and `𐔆/*` in packages; `useState`/`useEffect` in components (three files hold `useState` today: `AssetBrowser.tsx:42`, `JourneyDebugPanel.tsx:51`, `SettingsButton.tsx:17`); `ExportAllDeclaration`; `Math.random`/`Date.now`/`performance.now` in simulation files; stylelint against hex outside `base.css` (40 today); a check that every `𐕣/` import names a module that exists (no barrels).
10. **Journey consistency test, then `wjh new`** (S + M). **Done:** the consistency test (`src/journeys/journeys.test.mjs`) and `wjh new` (docs/adding-a-journey.md; `tools/wjh/scaffold.test.mjs` keeps the scaffold building against the current interfaces). Adding a journey touches seven places; a test that every journey folder has all seven catches drift with no codegen. The scaffold comes after the manifest (§3) has shrunk the seven to three.
11. **Pre-commit hook and `wjh doctor`** (S). Static gates only, under 15 s. The doctor checks Node, a full Chromium rather than the headless shell, `public/` and `package-lock.json` absent, every `𐕣/*` dependency present, and untracked files matching paths deleted in history: the signature of the AI Studio sync resurrecting files.
12. **CI hygiene** (S). Build, `verify-geometry.ts`, a `glsl --mobile` pass, the glslang job, bun and Playwright caches, Playwright's pinned Chromium instead of the runner's, a matrix instead of the shell loop, aligned action versions.
13. **Perf lab** (M). **Done:** `wjh perf-lab` (docs/tooling.md, "The perf lab"). A harness route `/__perf` run on real devices: every journey at fixed sizes at every section's instant, ms per frame from `EXT_disjoint_timer_query_webgl2` where available, evals per pixel, a JSON to commit as `perf/devices/<gpu>.json`.
14. **Film diff and the archive** (S). `shoot-gifs` also writes the 48×48 plates before quantisation; `wjh film-diff` says which time ranges changed between two archives, which gives the archive commit something factual to say. The archive is 396 MB of GIFs in a 242 MB `.git`; it wants LFS or a size budget (a decision, not a refactor).

## 7. Performance on low-end devices

### Where the cost is

| journey | march | secondary work per hit | `map` copies | worst evals/px | what `heavy` turns off | light build |
| --- | --- | --- | ---: | ---: | --- | --- |
| liminal | 120 steps (50), cone hit epsilon (0.01 to 6.7 m, then 0.0015 t), ×0.55 | normal 4, AO 5, a 28-step shadow, two 40-step reflections | 36 | ~206 (~136) | the march length and fog; **not** the shadow or the reflections | phones only (`LITE`: 8 copies, ~57 evals) |
| switchback | 110, ×0.92 / Lipschitz | normal 4, AO 5 (one site), 14-step shadow ×4; light glow 16, nave shafts 26, shafts 10 | 20 | ~134 (162 on the late laps), each over the room it is in (a slab bound outside it; was 3 rooms × a 7-way props switch) | shadows only | `LITE` for tier 0 and phones: 72 steps, AO 3, no sun shadows, a 6-step batten shadow, half the volumetric samples, a looped normal (max 86 evals, 8 call sites against 11) |
| natatorium | 96, ×0.95 | normal 4 ×2, AO 4, a 20-step reflection then a second full `shadeFace` | 16 | ~129, tile breaks and the vault only in the section it is near (2.5 per evaluation to under 1) | caustic octaves, motes, shafts | `LITE` for tier 0 and phones: 64 steps, AO 3, no reflection march or second shading, 3 glow taps, a looped normal (max 72 evals, 6 call sites against 10) |
| hollow-orchard | 92, ×0.48 inside the displaced shell, ×0.64 past it (§7 #4) | normal 4, AO 4 | 10 × the 2 stages of the pair (was 240 bodies inlined; one program per stage pair, §7 #2) | ~101, doubled in crossfades | spores, SSS, ridges | `LITE` for tier 0 and phones (64 steps, 2 AO taps, looped normal, no SSS or ridges; max 70 evals) |
| skybridges | 88, ×0.85, to 170 m | normal 4 ×2, a 32-step see-through march | 10 × 11 sub-maps | ~128 | see-through glass | six builds, chosen only by whether they compile. Sub-map early-outs confirmed (nine by band, the deck by its box); towers get an exact centre-line bound (film byte-identical, evals unchanged) |
| foundry | 96, ×0.72, steam/leak/fume every step | 4-tap tetrahedral normal (was 6-tap central difference, §7 #4), AO 2, triplanar 2 × 9 fetches, 14 spark layers | 10 | ~102 | steam, leak and fume in the march; 9 of the 14 spark layers (`uHeavy`, since fixed) | `LITE` for tier 0 and phones (72 steps, no air gather, looped normal, 1 AO tap, one triplanar projection, 5 spark layers; max ~76 evals) |
| stairwell | 120 (80), ×0.75 | normal 4, AO 4, 40-step shadow (20), clouds 56 × 2 (28) | 10 | ~168 + 112 cloud samples | steps, shadow, clouds, bloom | yes: 80 steps, 16-step shadow, 2 AO taps, 24 cloud samples (`STAIRWELL_BUILDS`; ~102 max evals, mean −18 % at 14 s) |

Rasterized: loop-line shades every fragment against up to 24 lamps with 5–14 parallax steps, draws the sky first and the bays in array order (no front-to-back sort, no early-z help); scenic-route renders a 2048² shadow map at every tier sampled 3×3, a second full world draw for the mirror, and a 17-tap streak in the composite; loop-line and stillwater ask for a default depth buffer they never use (`definition.ts:188`).

Shared: the CRT pass copied the back buffer every frame at the audit (`crtPass.ts:371`, now `𐕣/gl/outputPass`), which on a tiled phone GPU forces the tile memory out and back; the signal caption was re-uploaded with a reallocating `texImage2D` up to 12 times a second (`crtPass.ts:350`; now `texSubImage2D`, §7 #10); liminal's post pass takes 31 samples even on lap 0 where flare and bloom are exactly zero (`liminal/shaders.ts:109-126`).

### Systemic problems

* **One lever.** The governor moves resolution only. Its floor is 0.3–0.5 of CSS pixels; below that a weak GPU simply stays slow. An order-of-magnitude estimate for a Mali-G52-class phone on the switchback (~450 FLOPs per map eval, ~120 evals per pixel) is 2–3 fps at the starting scale and ~8 fps at the floor. Foundry, natatorium and the orchard have no other knob at all.
* **Tiering ignores the GPU.** `device.ts` reads cores, memory and the user agent. An Adreno 610 phone with 8 cores and 6 GB is tier 1 (heavy on, 2× MSAA); every iPhone is tier 0 (Safari exposes no `deviceMemory`); an Intel HD 4000 laptop with 4 threads gets heavy effects and the full liminal build, because only phones get `LITE`. `powerPreference` is never set.
* **Compile blocks.** `program.ts:94` reads `COMPILE_STATUS` straight after `compileShader`, which forces each compile to finish; scenic-route compiles 25 programs in series; on a phone `firstThatLinks` tries skybridges' ~108 KB builds one after another; the index compiles a preview inside the frame it is first tuned (the skybridges preview was the whole shader, 108 KB; §7 #11 fixed both).
* **Every governor change reallocates every target**: liminal's scene target, the stairwell's mipped HDR target, MSAA buffers, bloom levels, the CRT texture. Each change can hitch, so the governor has to be slow (24-frame windows, ×0.72 at most per step).
* **Texture memory**: ~59 MB of material arrays plus ~11 MB per sky (the stairwell holds six): ~126 MB on a 2–3 GB phone, which is how contexts get lost.
* **Backward seeks were O(t)** and replayed from zero: foundry took 3.4–4.4 s to reach the one-hour mark on a desktop CPU (a phone is 5–10× slower), and its per-step cost grew in the endless fall. Fixed, §7 #8: a backward seek replays at most 30 s from a snapshot; the growth was subnormal doubles in decayed springs, not a leak.

### What to do, ranked by effect on low-end devices

1. **A quality ladder below the resolution floor** (M; 1.5–3× at the floor; low–medium risk). One `lod` value (0..1) in `FrameIn` (§3) drives, per raymarcher, `uStepBudget` (loops already break early; also break at `float(i) >= uStepBudget`), AO taps, shadow steps, reflection steps and volumetric step counts. Once resolution is at its floor the governor steps down in order: heavy effects, volumetrics, reflections and shadows, AO taps, step count; it probes back up the way it probes resolution. Liminal's 28-step shadow and both reflections go behind it (they ignore `heavy` today); the switchback's volumetric loops; foundry's steam every second step. Rasterizers put MSAA, bloom depth, shadow-map size, the mirror, parallax and the lamp count on the same ladder. `?t=` pins the rung, so frames stay a pure function of the URL.
2. **Light builds for every raymarcher, chosen by GPU, compiled in parallel** (M; shaders that compile at all, then ~2–3×, which is what liminal's `LITE` gave; low risk). `builds()` (§4) for switchback, natatorium, hollow-orchard, foundry and the stairwell: fewer `map` copies, shared normals, no secondary marches. **Done for switchback and natatorium** (`LITE`, tier 0 and phones, `firstThatLinks` as liminal's; the contents are in each journey's spec). The orchard compiles one program per stage pair (`#define STAGE_A`) instead of inlining the 12-way switch 20 times, and prepares the next pair's program while the current one plays. **Done for the orchard and the foundry**: the stage-pair programs (`QuadVariants`, `docs/pipeline.md`; the driver's SPIR-V for a pair is 39 % smaller than the 12-way program's, and every frame is byte-identical), and a `LITE` build each (`docs/journeys/hollow-orchard.md`, `docs/journeys/foundry.md`). `KHR_parallel_shader_compile`: compile and link everything, poll `COMPLETION_STATUS_KHR` per frame, read the logs only on failure; the loading bar keeps moving and scenic-route's 25 programs build side by side. It is supported on Chromium and iOS Safari 14.5+, not on Firefox, so detect it and fall back to today's path. The starting build is picked from `UNMASKED_RENDERER_WEBGL` (Mali-G31/G51/G52/G57, Adreno 3xx–610, PowerVR GE8xxx, Intel HD 2000–5000, SwiftShader/llvmpipe), with the CPU heuristic as the fallback.
3. **The engine owns the scene target, and the CRT pass upscales from it** (**allocate-once done**, below; M–H; 2–4× fewer shaded pixels at the same perceived sharpness, one full-screen copy fewer per frame, no resize hitches; medium risk). Renderers draw their last pass into an engine target, which the CRT pass samples directly instead of `copyTexSubImage2D`. The CRT pass draws at display scale and upsamples with an edge-adaptive filter in the spirit of FSR 1 (EASU, then RCAS sharpening) in place of its three plain taps; a CRT's own softness hides the rest. Targets are allocated once at the maximum scale and rendered into a viewport rectangle, so the governor can move as often as it likes. This also ends scanline aliasing at odd internal heights. **Allocate-once is done**: the scene colour and depth, the MSAA buffers, the effect ping-pongs, the film's result and bloom chain and the checkerboard's history are allocated at the display's size times the governor's largest scale and a frame fills the rectangle `(0, 0, w, h)` of them; every sampler (the film, the output pass, the checkerboard compose, and every effect through a prelude that rewrites `texture()`) goes through `viewUv` (`𐕣/gl/viewRect`). Pinned frames are the whole target, so every probe is byte-identical; `wjh scale` steps one pipeline through seven scales, counts the GL allocation calls (none) and compares each picture with one a pipeline allocated at that size draws (`docs/pipeline.md`, "One allocation"). **EASU is done** (`𐕣/gl/outputPass`, tier 1 and up, `docs/pipeline.md`): twelve taps, the edge from the luma gradients, Lanczos-like weights along it, held to the four nearest; with a softer RCAS (one stop) it is nearer the native frame than the Catmull-Rom it replaces by 5 to 32 % of the error in all twelve frames measured (`wjh upscale`); the filter alone gains 0.5 to 10 % (median about 3 %) and ties once, and tier 0 keeps Catmull-Rom. Nothing is left: the scenic route's multisampled 8-bit resolve differed from a fresh allocation in about 1 % of its bytes, and `resolveTo` now resolves an 8-bit surface whole (`docs/pipeline.md`).
4. **Cheaper distance functions, journey by journey** (L–M each; 1.2–2× each; low risk, but each changes pixels and needs a look). Hollow-orchard: step at ×1.0 while far from the stage and ×0.48 only inside the displacement shell. Liminal: a cone epsilon (`0.0015 * t`, as the others use) instead of a fixed 0.01 (**done**, floored at 0.01; `docs/journeys/liminal.md`). A larger step where no warp is on was tried and backed out: it overshoots the labyrinth. Switchback and natatorium: skip the rooms the point is not near. **Done**, by a bound per evaluation rather than a stretch per ray (a slab compare is cheaper than the work of finding the stretch): switchback's `roomAir` returns the room's slab more than a metre outside it, natatorium's `sectionAir` skips the breaks and the vault more than 3 m outside the box. Pixel-identical on the probe, the evals and 24 contact tiles each; room profiles per pixel went from 3 per map evaluation to about 1 (switchback), tile breaks from 2.5 to under 1 (natatorium). Foundry: tetrahedral normals (4 taps instead of 6). Liminal's post: skip flare and bloom at zero strength (31 samples to 3). Skybridges: confirm each of the 11 sub-maps exits early outside its z range.
5. **Correct tiering** (S; right defaults everywhere; **done**: `failIfMajorPerformanceCaveat` first with a software fallback that marks the device, desktops that start at 0.8 of their ceiling and probe up, governor windows that are 0.5 s of time and 0.25 s when far over, `docs/runtime.md`; the 30 fps cap on tier 0 and `powerPreference` were already in). GPU-name tiering; `powerPreference: 'high-performance'` for journeys; `failIfMajorPerformanceCaveat` to recognise software GL; a 30 fps cap by default on tier 0 so the governor keeps more resolution and frames arrive evenly; desktops start below their maximum and probe up; time-based governor windows that react faster when far over budget.
6. **Rasterizer cuts on tier 0** (S; 1.3–2× on those journeys). **Done in part.** Scenic-route: shadow map 512² on tier 0 (already in `CONFIG.quality.tiers`, confirmed), the mirror every third live frame (`mirrorDue`, pinned frames always drawn). Loop-line: sky last behind a depth test, bays sorted front to back, no parallax on tier 0, lamps culled per prop family on the CPU (about 3 % fewer uploads). **Done:** the scenic sun streak runs only while the sun is on the picture (`docs/journeys/scenic-route.md`, "The lens"). **Not done:** the depth buffer, which was wrong to plan away: loop-line's bay depth test and sky need it, and stillwater's look reads it (`docs/journeys/loop-line.md`, `docs/journeys/scenic-route.md`).
7. **Spread the raymarch over two frames** (H; ~2× fragment cost; high risk). Checkerboard: half the pixels each frame, the other half reprojected from the previous frame by hit distance (liminal already writes `t` into alpha). Best on liminal and skybridges, whose camera motion is smooth. Off under `?t=` and in every tool. A lower-risk relative: a coarse low-resolution pre-march whose distances seed the full march. **Done for the checkerboard, on liminal and skybridges** (`docs/pipeline.md`, "The checkerboard rung"): `raymarch(..., { checkerboard: true })`, a rung of the governor below the resolution floor and before `lod`; a half-width march target (a `discard` would idle the other lanes of every 2x2 quad and save nothing), the camera read back from the shader itself (`WJH_CAMERA`, a 4x1 float target), a compose pass that reprojects the last full frame by the neighbours' hit distance, checked against the distance stored there, held to the neighbours' colour range, with the neighbours' weighted average where no candidate distance agrees. Never in a pinned frame, so every probe baseline is untouched. Measured by `wjh checker` (figures in the journey docs). The coarse low-resolution pre-march is built and off by default (2026-12-19; `docs/pipeline.md`, "The pre-march"): `?premarch=1` only, because its picture is not byte-identical to the whole march. It cuts the scene evaluations per pixel by 17 to 32 % on the seven journeys that have it.
8. **Constant-time backward seeks** (M; medium risk). **Done**, except the worker. `seekSimulation` (`seek.ts`) walks one fixed schedule: whole steps of `CONFIG.transport.seekDt` (1/60; the transport's backward moves used 1/20 and `?t=` 1/60, they are one step now), step k ending at `k * dt`, then one remainder step that lands on `t`. So the state at `t` is a pure function of `t` and a snapshot at any whole step is reusable. Every simulation has `snapshot()` and `restore()` (`JourneySimulation<S>`, typed plain data per journey), the run adds its ending clock (`createRun().snapshot()`), and a `SnapshotCache` keeps one every `CONFIG.transport.snapshotEvery` (30 s) seconds, at most `maxSnapshots` (240; over it every other one is dropped and the spacing doubles). The transport and the harness hold a cache. The contract test seeks every journey through snapshots in four orders, across the ending, with a cache thinned to two, and compares uniforms, marks and label with a walk from zero, bit for bit. The probe was re-baselined once (§10.1): at off-grid instants a frame moves by at most one step of motion (switchback 0.34 in uCart, scenic-route 0.14, liminal 0.09, loop-line 0.07); the probe's own instants (multiples of 8 s) sit on the grid, so only scenic-route's rows moved, at 1e-12. Foundry's growing step was subnormal doubles: its hook and chain pendulums, the span's hinges and the debris' drift and spin decay without end, below 1e-308, and a subnormal costs ten times a normal operation. `flushTiny` (`𐕣/math/scalar`) lets them go at 1e-100; results are unchanged to that (step 7.9 to 4.2 µs at 109 and 699 s, and 27.7 to 2.8 µs at 2,499 s, under bun). Seek to 3600 s then back (ms, bun): before to 3600 / back to 3500 / back to 1800 / back to 10 = foundry 4389/3299/1320/1, switchback 788/722/465/7, scenic-route 574/504/238/1, loop-line 578/344/121/1, natatorium 241/190/109/1; after foundry 420/6/0/2, switchback 637/4/1/5, scenic-route 624/4/0/1, loop-line 331/2/0/1, natatorium 194/2/0/1 (the other five stay under 150 ms and 1 ms). Long replays are in a worker too (2026-12-03): above `CONFIG.transport.workerReplayMs` a backward move replays in the journey's worker (`src/journeys/replay.worker.ts`), the tape spins while the state comes back, and the state is bit for bit the main thread's (`src/journeys/replay.test.mjs`).
9. **Textures** (M; GPU memory and load time on small phones, fewer lost contexts; low risk). KTX2/Basis (UASTC for normal maps, ETC1S for colour), 4–8× smaller; 256² material layers on tier 0; `createImageBitmap` instead of decoding three 512×7168 strips through `getImageData` on the main thread (`delta/gl.ts:57-63`). **Done in part.** Strips decode through `createImageBitmap` and a per-layer source-rect crop (the canvas path stays as the fallback). Tier 0 is 256² already (`CONFIG.quality.tiers`, confirmed). KTX2 is built, transcoded and gated behind `CONFIG.quality.compressedMaterials`, which is off: 58 % less download and about 5× less GPU memory at tier 2, with a small visual change. UASTC was measured and rejected for the data maps (larger than the JPEG). The transcode is in a worker (2026-12-03, `docs/asset-library.md`). Still open: a device check, and the decision to turn it on. Figures and reasons are in `docs/asset-library.md`.
10. **Small CPU work** (S). **Done.** Loop-line's draw path allocates no per-frame or per-draw arrays or Sets (the scratch is preallocated in `scene.ts` and `scene/uniforms.ts`); the caption is a `texSubImage2D` into a texture kept at the largest caption seen (`outputPass.ts`, `uOverlayUv`). The typed uniform schema already preallocates its arrays by construction (§4).
11. **The index** (S). Precompile channel previews in idle frames; give skybridges a genuinely small preview. **Done.** The previews compile in idle callbacks, nearest channel first, and a tuned channel keeps the snow until it links (`docs/runtime.md`, "The index, and its channels"). Skybridges' preview is its own 4.3 KB shader (`src/journeys/skybridges/preview.ts`, was 108 KB) and its lint allowance is gone. The `INDEX_FINISH` branch in skybridges' `glsl/camera.ts` and the `index` flag of `foundationGlsl` were unreached and are deleted.
12. **Later: WebGPU.** Chrome shipped a compatibility mode in 146 that brings WebGPU to devices with only OpenGL ES 3.1, which is most of the Android tail without Vulkan. It would bring asynchronous pipeline creation (no compile stalls), f16 maths and compute-based tiled or cone marching. Not before items 1–3, which help every device today.

Start with 5 and 2 (shaders that compile everywhere, and the right defaults), then 1 (something to give below the floor), then 3 (one target, upscaled).

### Measuring it

Evals per pixel per section, from §6 #6, with budgets in CI: deterministic, and what a branching GPU actually pays for. The perf lab (§6 #13) on four reference devices: a Mali-G52-class Android phone, an Adreno 610-class phone, an Intel HD 4000-class laptop and an older iPhone. Container fps is never used.

## 8. One experience: the late broadcast

### The idea

The index is already the frame: a CRT in a dark room of dead machines, one journey per channel. Make the whole thing one night's broadcast on that set. The viewer goes into the tube (the index's dolly already does this) and the station plays its schedule. Every programme ends the way the journeys already end, with the signal failing, and the set finds the next channel in the snow. When the last programme is gone the camera pulls back out of the tube into the room, the set shows snow, and after a while channel one comes back: the schedule has no last programme, as the loop line's timetable has no last train.

Nothing about the journeys has to change to make this work, because the seam is the one thing every journey already shares: the signal going (`signalLoss.ts`, the CRT pass, the caption and the dB meter).

### Running order

One arc: up through the surface to the sky, then down without stopping, to the sea that fades out in every direction.

| | programme | how it is entered | how it leaves |
| --- | --- | --- | --- |
| **I · the surface** | 1. THE LOOP LINE | tuned in on the viaduct | the turnback: a trestle over nothing, ending in a cliff |
| | 2. THE SCENIC ROUTE | the coast road, from the cliff's colour and sky | off the cliff and into the mouth |
| | 3. SKYBRIDGES | out of the dark, into the glare at cloud height | the detonation; the act break (a full signal loss) |
| **II · the fall** | 4. THE SWITCHBACK | tuned in at the overlook, over the same cloud sea | the railway tips over and falls |
| | 5. THE FOUNDRY | a fall into a fall: the hoist shaft | the fourth drop does not stop |
| | 6. THE STAIRWELL | the stair going down out of the dark | the shear horizon, then purgatory's drained ghosts: the act break |
| **III · under** | 7. THE LIMINAL JOURNEY | the poolrooms, the plainest room in the night | the abyss |
| | 8. THE HOLLOW ORCHARD | over the edge into the dark that grows things | composted; the red under it |
| | 9. THE NATATORIUM | the red in the holes where the tiles let go | the water closes over the camera |
| | 10. THE STILLWATER SERVICE | tiled pillars standing in the sea: the pool hall with the water let in | the flume stops, the rooms dissolve, only the sea is left |

Natatorium into stillwater is the strongest seam (stillwater's tiled sea is described in its own spec as a pool hall built in the sea with the water let in); the cloud seas of skybridges, the switchback's overlook and the stairwell's weather bridge are the second. Weak seams lean on the signal, which is what it is for.

### How it works

* **Two decks, not one context.** Two canvases stacked, A and B, each with its own engine. While A plays, B is built and compiled (with `KHR_parallel_shader_compile`, §7) and seeked to its entry instant (in a worker, §7 #8), so the seam costs no stall. One shared WebGL 2 context was considered and rejected: it would change what the five ES 1.00 journeys compile against, drop WebGL 1-only devices, and give the incoming journey no room to compile ahead.
* **Seams by cue shape** (built, with one canvas rather than two decks: see above). The viewer takes the offer and the CRT pass tears or flips the picture out, chosen by the outgoing programme's `cues.seam.shape`, so ten signal losses in a row do not wear thin: `horizon` and `water` are a tear (a band of torn lines rolling through the picture, snow and fog behind it), `void` and `doorway` a channel flip (roll, blank, burst of snow; the doorway collapses to a slit first). Colour and fog are the cue's, durations `CONFIG.broadcast.seam`; the seam ends in snow, which covers the swap. (`docs/runtime.md`.)
* **Tuning in late.** A broadcast programme is not the whole journey: four laps of ten journeys is hours. Each programme enters a lap or two before its ending, so the decay the laps have built up is already on screen, and runs through its ending to the seam: about 4–6 minutes each, 45–60 minutes for the night. Entry laps and exit cues are tunables in `CONFIG.broadcast`, read by the schedule.
* **The night wears the tape** (built). One cheap thread through everything, with no per-journey work: the CRT pass's idle tape parameters (snow, tracking wobble, chroma bleed, the head-switch strip, dropouts; `𐕣/journey/tape`, `CONFIG.broadcast.tape`) ramp across the whole broadcast as a pure function of the programme's place and the time it has been on air, so the late programmes come through a worse signal than the early ones and `?p=` addresses the same tape every time.
* **The timetable is computed, not authored.** Each programme's exit is a function of its simulation (the instant its signal has fully gone, or the instant it reaches its exit section), so durations come from replaying the simulations headless (all ten run 120 s in under a second) and are written to a generated `schedule.ts`. Broadcast time maps to a programme and a local time, so `?t=` addresses the whole night and stays a pure function of the URL: every tool works on the broadcast unchanged.
* **The transport** treats programmes as chapters: `CH 04 · THE SWITCHBACK · LAP 3 · THE CHALK DRIFT`; ⏮/⏭ move between programmes, ◀◀/▶▶ between sections as today.
* **Sound** (built). `JourneyAudio` still creates its own `AudioContext`, because each journey's graph is gated to the sample and a shared context would leak every programme's oscillators past its page; instead its master goes into a lane of one broadcast-level bus (`𐕣/audio/broadcastBus`; the programme's context writes into a MediaStream, the bus's context carries it in), so programmes crossfade on one graph with the shared reverb (`𐕣/audio/room`) retuned at each seam. Without the bus nothing changes. (`docs/runtime.md`.)
* **The way in.** The index menu gains a channel 0, THE WHOLE NIGHT; ENTER on it is the dolly into the tube. The single-journey routes stay. Where the viewer left off is remembered per browser, as a convenience.

### What the engine needs for it

All of it follows from §3: the `cues` on the definition (built: `entry: { lap }`, `exit: 'signal' | { section }`, `seam: { colour, fog, shape: 'void' | 'doorway' | 'horizon' | 'water' }`; the minimal broadcast reads them, and the seam's wash takes its colour, fog and shape from them); an engine `prepare()` that builds, compiles and seeks without drawing; an `ended` callback when the exit cue is reached or the signal has fully gone; and `createBroadcastEngine(schedule, host)` composing two journey engines behind one `EngineHost`, one transport and one audio graph. The minimal version (hard cuts under snow, a computed schedule, no audio crossfade) is small once §3 exists; the tears and flips, the wearing tape and the shared audio bus are now built on it (the engine host's `seam` and `wear`, the output pass, `broadcastBus`); the two-deck composition and the computed schedule are not.

## 9. Roadmap

```
Phase 0  safety net ─────────────┐   held-page probe, digests, ?tier= ?build=, contract test, baselines, CI build
Phase 1  fix first ──────────────┤   §1, plus program sets, audio helpers, odometer (§5 #1–4)
                                 ├──> Phase 2  one interface      track, ending clock, labels, typed uniforms, meta.ts, one route
                                 ├──> Phase 3  shader authoring   S1 → S4, scene kit           (after the uniform schema lands)
                                 ├──> Phase 4  performance        tiering, lite builds, parallel compile → lod ladder → engine target + upscale → per-journey cuts → textures → seeks
                                 └──> Phase 5  tooling            CLI, glsl lint/glslang, stats, evals, sweep, dev mode, perf lab (alongside 2–4)
Phase 6  the broadcast  <──────────  needs Phase 2 (manifest, cues, lifecycle) and Phase 4's parallel compile
```

Every commit: `bun run check`, `bun run build`; every commit that touches a shader, a simulation or the engine: the shader digest and `probe --check` against the committed baseline, `glsl` on every build. A commit that is meant to change pixels says so in its message and updates the baseline in the same commit.

## 10. Decisions to make

1. **Snapshot seeks change every `?t=` frame once** (fixed steps plus a remainder instead of `t` divided into equal steps). Accept the one-time baseline churn for O(1) backward seeks? **Accepted and done** (§7 #8).
2. **Harmonising the post constants** (grain salts, vignette formulas, Reinhard white points, luma weights, camera handedness) is a visual change. Harmonise, or keep them per journey and only share the code?
3. **The archive.** 396 MB of GIFs in git: LFS, a size budget, or leave it?
4. **The broadcast's running order and length**: the order above, tune-in laps, 45–60 minutes.
5. **WebGPU**: not now; revisit once the quality ladder and the shared target exist.

## Sources (performance research)

* [KHR_parallel_shader_compile support (caniuse)](https://caniuse.com/wf-khr-parallel-shader-compile), [MDN](https://developer.mozilla.org/docs/Web/API/KHR_parallel_shader_compile), [Khronos registry](https://registry.khronos.org/webgl/extensions/KHR_parallel_shader_compile)
* [What's new in WebGPU (Chrome 146): compatibility mode](https://developer.chrome.com/blog/new-in-webgpu-146), [Intent to ship: WebGPU compatibility mode](https://groups.google.com/a/chromium.org/g/blink-dev/c/N3RlLGCOTJ4)
* [Checkerboard rendering for real-time upscaling on Intel integrated graphics](https://intel.com/content/dam/develop/external/us/en/documents/checkerboard-rendering-for-real-time-upscaling-on-intel-integrated-graphics.pdf), [an OpenGL checkerboard implementation](https://github.com/pezcode/mosaiikki)
* [Ray-marching and temporal depth reprojection](https://jedjoud10.github.io/blog/depth-reproj), [real-time optimisations for volumetric rendering](https://emmyvoita.github.io/posts/Real-Time-Optimizations-For-Volumetric-Rendering)
