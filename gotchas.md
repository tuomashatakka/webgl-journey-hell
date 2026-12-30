# Gotchas

Traps that have already cost time, in the order you are likely to hit them. The long explanations live in `docs/`; this is the checklist. Per-journey constants are in `docs/journeys/<slug>.md`.

## Repo and tooling

* **bun, not npm.** One lockfile (`bun.lock`); a second one desyncs and breaks CI. Next is not on PATH: `bunx next dev`. Audit with `bun audit`; the GitHub alert count is not the truth. Fix stale transitives by regenerating `bun.lock`.
* **`.github/dependabot.yml` is intentional, leave it.** It is there for version updates: Dependabot maintains `bun.lock` (under the `npm` ecosystem) and bumps the pinned GitHub Actions. Security is a separate concern and is covered by `bun audit`, not by Dependabot security PRs.
* **The site lives under a basePath.** Local routes are `http://localhost:3000/webgl-journey-hell/...`; without the prefix they 404. A plain string handed to `new Image()`, `fetch()` or a CSS `url()` is not prefixed by Next: use `staticUrl` / `assetUrl` (`𐕣/web/assetUrl`). An unoptimized `next/image` skips the basePath for the same reason.
* **There is no `public/` directory.** Every image is in `assets/` and statically imported (posters in each journey's `meta.ts`, the skybridges env map in its `journey.ts`, the delta files in `delta/urls.ts`). Do not recreate `public/` and do not reference `/journeys/<slug>.jpg`.
* **An AI Studio sync can mutate the working tree** while you edit (it resurrects old files and strips dependencies). `metadata.json` belongs to it. Commit early, and re-check `git status` and `package.json`/`bun.lock` after structural work. A build can pass with stripped dependencies because `node_modules` is still populated.
* **Packages are source under `src/packages/`, not workspaces.** There is no `package.json` per package and no `workspaces` in the root. `𐕣/<pkg>/<module>` resolves through the `𐕣/*` tsconfig path to `src/packages/<pkg>/<module>.ts`, and Next compiles it like app code. A new package is a new folder; nothing registers it. Do not add a `package.json` back to a package.
* **Do not import the Basis transcoder's glue.** `src/packages/delta/basis/basis_transcoder.js.txt` is shipped as an asset and evaluated by `transcoder.ts`. Importing it as a module fails twice over: its Node branch calls `require('fs')` (a browser bundle cannot resolve it) and it is a classic script, not an ES module. Its `.txt` extension keeps the bundler from touching it; the `*.js.txt` rule in `next.config.ts` and `--loader=.txt:file` in the harness are what make it a URL.
* **`knip --fix` is not safe on `src/app`.** It strips `export default` from route files. If you run it, `git checkout` the route files afterwards.
* **The tools run under bun, so they import `𐕣/*` directly** (`bun run wjh …`, `bun tools/*.ts`). `tools/journey.mjs` is a shim that forwards to `wjh` under bun, and a plain `node` run of a tool that imports `𐕣/*` will not resolve the alias. `doctor.mjs` and `chromium.mjs` stay plain Node.
* **`wjh` waits for `html[data-journey-ready="1"]` with `state: 'attached'`.** The `html` element has zero size, so the default `visible` wait never resolves.
* **Dev server on port 3000 for the tools** (`CONFIG.tools.devOrigin`). `--bare` is the default and needs no server; `--dev` seeks the dev server.

## Shaders

* **Never put a backtick in a GLSL comment.** Every shader is inside a JS template literal; a backtick ends it, and the error (Next's "Expected a semicolon") points at a comment line. Use asterisks or plain quotes. This has broken the build three times.
* **`pow(x, 2.0)` on a negative `x` is NaN.** The NaN reaches `gl_FragColor` and the frame is completely black, indistinguishable from a dark scene, with nothing logged. Square by multiplication. After editing a `shader*.ts`, grep the diff for backticks on comment lines and for `pow(` whose first argument is not wrapped in `abs`/`max`/`clamp`.
* **Journey shaders are GLSL ES 1.00 or 3.00**, both in the one WebGL 2 context (`es300` in `𐕣/glsl/dialect` converts). Moving a 1.00 shader to 3.00 trips on identifiers ES 3.00 reserves (`patch` in the switchback; the compiler names them). Previews on the index are always ES 1.00 and must be self-driving from `iTime` alone.
* **Large shaders are split into concatenated template strings** (`glsl/<pass>.ts` pieces joined in `shader.ts`). Splitting must not change a single byte of the assembled source: compare an md5 of every exported shader string before and after.
* **A shader that fails to compile still leaves a black frame.** `node tools/journey.mjs glsl <slug>` reports the errors and exits 1; run it after every shader edit.
* **Hash on a wrapped clock.** `tickAt` in the CRT pass exists because `sin()` of an unwrapped hour-long clock stops varying and the noise freezes into a constant that subtracts the whole picture.
* **Phone compilers inline and unroll everything.** The liminal `LITE` build exists because the full raymarcher did not compile on some phones. Anything with many `map()` call sites needs a light build.
* **A renderer never binds the default framebuffer.** It draws into `target.bind()` (the pipeline's scene target; multisampled when asked) and binds it again after any pass of its own. A raster journey needs `depth` (the default of `scene()`): without it the scene target has none and the rooms draw in submission order. A journey that finishes its own 8-bit image says `hdr: false`; otherwise the film's `look` is what finishes it (`docs/pipeline.md`).
* **`target.encoded`**: where float targets are missing an `hdr` journey's scene is 8-bit Reinhard-encoded (`postEncode`), and the film decodes it. A shader that skips `uEncode` clips its highlights there.
* **An early-out bound smaller than the hit epsilon is a surface.** A cone epsilon grows with range (the switchback's is 0.15 m at its march limit, more after a Lipschitz divisor), so a bound handed back "while it is clear" at 0.05 m stops every far ray on the bounding plane. It stays hidden only while real solid sits behind it. Hand bounds back from a metre out (`docs/journeys/switchback.md`, the overlook).
* **A white patch far off is not always a ray out of steps.** On the skybridges it was three things that look the same: a stand-in of 0.02 m beside the deck (a hit for every ray past 15 m, so more steps made it *worse*), a stretch bound read at the start of a step that ended in a bend (the ray went through the wall), and real exhaustion. Render a reference first (`--def.RM_STEPS=500 --def.STEP_K=0.6`): what changes with it is the march, what stays is the field. Then trace one ray in a script at a 2 mm step: it says what is really there.
* **A stand-in distance is not a surface, and a flat one has no normal.** A ray that runs out of steps is taken as a hit when the field is small for its range, so far off it can stop on the distance a cell hands back for its neighbours. Where that stand-in is constant the normal is `normalize(0)`: a NaN pixel, which the bloom spreads into a white ball. Keep a stand-in sloped and over two metres, never let it carry a material (return it apart from the thing's own distance: `sdArms`, `docs/journeys/veilbreak.md`), and guard the normal.
* **A chunk's dependencies come before its own `precision` line.** Liminal and skybridges are one chunk with the precision inside it, so a dependency with a function in it did not compile ("No precision specified"): their `builds()` say `precision: 'highp'`.
* **The liminal abyss wraps the lap.** Past z 2200 `mod(z, LOOP_Z)` starts again from 0, so anything keyed on the loop-local z comes back on in the void, minutes after the probe's 120 s. Guard it with `sector < 666.0` or `z >= ABYSS_Z`, and look at 404..420 s against `main`.
* **A bound for something a room does not have still costs.** The switchback handed back the brake's and chain's box in every room, a rod down the axis that rays straight ahead crawled past; in the light build they ran out of steps there and drew a tent at the vanishing point. Ask for the room before the bound.
* **A pitch that goes by in two frames stands still.** Anything repeating along a very fast ride must be gone before that speed (`fallSmear`, the switchback's `glsl/fall.ts`); keep what runs with the motion and what moves with the camera.
* **A field folded on `abs(x)` with a different hash per side has a seam in the middle.** What each side gathers has to be spent before x = 0, or the air carries a straight edge down the centre of the view (the foundry's steam jets, for months).
* **In a bent world the normal does not say which face it is.** `unbend` shears as well as turns, so far off a bend a wall's normal, turned back, points nearer another axis, and the ray's direction can point out of the face it has hit. Take the face from the box and the ray through the bend's derivative (`boxFace`, `rayImage`, the skybridges' `glsl/facades.ts`), and turn directions by the heading at the render-space z.
* **A carve that clears the camera is also a surface.** The hollow orchard's aisle reached 0.6 m under the root labyrinth's floor, so the floor anyone saw was the carve: smooth, bare, and deaf to every edit of the floor under it. If a surface does not answer to its own code, ask what is subtracted there.
* **A glow integrated to the far plane on a miss is a hole.** A ray that only ran out of steps in a closed passage gathers every lamp behind the bend. Integrate to where it got.
* **An eye in a light shaft sees fog.** Aim the shafts so the route runs just outside them and thin the rest of the haze (`BAY_FALL`, the foundry's `glsl/bays.ts`).
* **`out`, `in` and `patch` are not names.** ES 3.00 reserves them; the compile error names the word and nothing else.
* Route-bending traps (min vs smin, bounds that reach zero, quantised fields through a pinhole, resolve-the-owner rules) are in `docs/routes.md`.

## Rasterized scenes

* **A height field cannot tunnel**, so carve with a per-fragment discard from a signed value in an unused attribute. **A displaced surface cannot make a hole**: holes are fragment discards.
* **A vertex warp needs vertices.** The stillwater warp bent the flume, swept in short steps, and left each 30 m floor quad flat: from lap 2 the floor came up through the trough. Cut whatever is warped into pieces (`PIECE` in its `stage.ts`), and keep the warp's change across one far cell small: a twist that grew without end put a sea cell's corners whole turns apart, and the cell swept across the camera and blanked the picture for seconds. To find such a thing, paint each program a flat colour.
* **A multisampled varying is extrapolated.** A triangle thinner than a pixel is shaded at the pixel's centre, off the triangle; toward a horizon that runs to infinity (black specks, flares). Declare it `centroid`, in the vertex stage and in every fragment stage that reads it.
* **A route that crosses over itself needs a bridge in the land too.** The height field is pulled up to the nearest road in plan, so an embankment under the upper road stands across the lower one: the scenic route's ramp ran through 25 m of it for months, and `probe` and `scan` said nothing. Leave the carried stretch out of the spine index (`bridge`), and test land against road in 3D (`viaduct.test.mjs`).
* **A photographed ribbed sheet beats against the raster**, whatever its mips do: the normals average, the light on them does not. Draw a regular profile in closed form and difference it across the pixel (`cladding`, stillwater's `hall.ts`).
* **Knee under the exposure.** A luminance cap before the composite is multiplied by the section exposure and then tonemapped; a cap that looks sane in linear reads as a flat cream wall. Cap at about 0.2 * 2^-EV.
* A rasterizer without a depth buffer draws its rooms in submission order and you see through the walls: geometry renderers request `depth: true`.
* **Allocating a texture binds it** to whichever unit is active (`createRenderTarget` included). Allocate targets before binding the frame's samplers, or that frame samples an empty texture: the stillwater sky and every reflection went dark on the first frame this way.

* **A loop-line unit's fracture seed is its place in the `UNITS` table.** A unit added in the middle re-breaks every prop after it from lap 2 on, which the probe (120 s, lap 1) does not see. Add new units last.
* **Lots of small triangles are not free.** The turnback's cliff at sub-pixel cells ran clearly slower on software GL for the same picture, while its shader made no difference; try a quarter of the cells before touching the shader.

## Verifying

* **The `pixels` label only counts on a run that starts after it.** CI's probe diff reads the labels out of the event that started it, so a label added to an open pull request does nothing for the run in progress, nor for a re-run of it: it takes the next push.
* **`?t=` implies `debug=1`.** A seeked URL shows the debug panel unless you add `&debug=0`; the poster tool does.
* **Wait 5 to 7 s after an edit before shooting** against the dev server (Turbopack lag): a shot taken sooner can render the previous build. When a frame looks unchanged, diff the PNGs numerically before suspecting the code. `--bare` rebuilds the bundle per page load and has no such lag.
* **Probe diff is the regression gate for refactors.** `node tools/journey.mjs probe <slug> --bare --from=0 --to=120 --step=8 --json` is deterministic: capture a baseline, change code, capture again, `cmp` the files. Pure refactors must be byte-identical.
* **Sweep the derivative, not the image.** `probe`, `scan`, `shot` and a route-table assertion all passed on a 1018 deg/m grade discontinuity that made the switchback unridable. When motion comes from an authored curve, the acceptance gate is a derivative sweep: walk the function at about 2 cm and assert the worst `|df|/ds` stays within an order of magnitude of the reference lap's. Piecewise-by-sign (`if (g >= 0) ... else ...` on a quantity that crosses zero) is the smell; an affine map cannot produce the bug. Saturating functions (`atan2` pinned at its limit) stutter the same way. Confirm a new test fails against the old code before believing it.
* **The probe's instants are 8 s apart; a wall the walker goes through lasts half a second.** Test a route against the room it crosses (`physics.test.mjs`, the foundry's furnace floor), and look at a contact sheet off the probe's grid.
* **Paint before theorising.** Patch each fragment shader's last output to a flat colour with a script, shoot, restore. One round trip names the mesh. Sample block maxima, not single pixels: the CRT pass darkens alternate rows.
* **A container's software GL pays for the shader's size, not for what is on screen.** It runs both sides of a branch, so code added to one room makes every room's frame dearer there and tells you nothing about a GPU that branches. Its clock also drifts with the host by tens of percent between runs. Count instead: scene evaluations per pixel (`docs/tooling.md`) are what a branching GPU pays for and are the same on every run.
* **`fps --bare` needs the harness to redraw.** The bare harness draws a held frame once; `journey.mjs fps` asks for `?loop=1` so there is something to count. A hand-rolled timing against a held page measures the display.
* **Build the affordance, not the sleep.** If verification is awkward (a state reachable only by waiting), the missing feature is a deterministic way to reach it (`?t=`, `?pointer=`, a debug uniform). Build that instead of adding timing hacks.
* **Do not trust a delegate's verification.** Subagents pass checks on broken code and silently no-op. Check `git status` and run the gate yourself.
* **Verify the geometry primitives with checks a wrong implementation cannot pass** (`bun tools/verify-geometry.ts`): the curve goes through its control points, step lengths have no outlier, the turning of a closed planar loop is exactly 2*pi, no triangle straddles two shards. A check that measures a curve through its own arc-length LUT proves nothing.

## Runtime

* **Journeys are integrators, not timelines.** A time cannot be jumped to, only replayed (`seekSimulation`). Forward seeks step the live simulation; backward seeks replay from a recorded log. Anything keyed to wall-clock time breaks `?t=`: signal loss counts simulation seconds on the run's one ending clock (`JourneyMarks.signalAge`, `𐕣/journey/ending`).
* **The simulation's `step` must be deterministic**: no `Math.random`, no `Date.now`. Use `𐕣/math/rng`.
* **A simulation's `snapshot()` is everything `step` carries**, nothing derived: the transport restores it in place of the walk from zero, so a field left out is a seek that differs from `?t=` (the contract test compares them bit for bit). The seek schedule is whole steps of `CONFIG.transport.seekDt` then one remainder; a snapshot is a state on it.
* **Decaying state goes subnormal.** A spring or drag left to run down passes 1e-308 and stays there, and every operation on a subnormal costs ten times a normal one (foundry's step grew 4x over the first hour). Pass it through `flushTiny` (`𐕣/math/scalar`).
* **The CRT caption is composited in GL**, not DOM, or it would sit flat and square on a curved, torn picture.
* **Pan follows the pointer**: `use-journey-runtime` inverts nothing, and the shaders all look toward `uPointer`, so pointer right turns the view right.
* **Resize is applied just before the next draw**, because resizing clears the canvas and a cleared canvas between a frame and its paint is a flash.
* **Lost contexts come back**: the runtime asks for the context back and rebuilds the renderer.
* **The index draws every channel in ONE WebGL context** (`packages/web/crtRoom`) to stay under the browser's context cap; a channel's program compiles the first time it is tuned.
* **Signal-loss laps differ per journey** (`CONFIG.signal.lossLaps`: loop line 5, skybridges 2, scenic route 3, natatorium 5); the four journeys with a persistent ending trigger on entering it.

## UI

* **The first key press of a journey skips the title card**, and the key bindings are off until the opening is over. A driver must wait for `#journey-title-intro` to disappear before sending keys.
* **A held frame publishes no debug state.** `togglePause` publishes it explicitly; anything else that changes while paused has to as well, or `window.__journeyDebug` goes stale.
* **A toolbar button's tooltip is a popover and a stacking context traps panels.** The toolbar is positioned with a z-index, so anything that must cover the page (the settings panel) is portalled to the body.
* **Slider, field and dialog keys belong to them.** `isKeyCaptured` (`𐕣/web/keyboard`) is what keeps arrows on a slider from seeking the journey and space on a dialog button from pausing it.

## Engine facts

* The journeys are raymarched or rasterized by hand: zero 3D dependencies. "Real geometry" means a `scene()` renderer, not a new shader.
* Before reading about a Next.js API, read the matching guide in `node_modules/next/dist/docs/`: this Next.js version has breaking changes (see `AGENTS.md`).
* **Browser tools need full Chromium, not the headless shell.** Without a GPU process a live journey never paints and the headless shell exits cleanly after ~30 s. `tools/chromium.mjs` picks the full build; see `docs/tooling.md`. `data-journey-ready` is raised only by the debug overlay (`?t=` / `debug=1`), so do not wait on it for a live page.
