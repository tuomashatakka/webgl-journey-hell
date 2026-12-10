# Adding a journey

Start with the scaffold:

```bash
bun run wjh new <slug> --title="NAME"
```

It writes the whole journey (the steps below, in that order), then checks what it
wrote and leaves it passing the gates:

* `src/journeys/<slug>/`: `meta.ts`, `journey.ts`, `timeline.ts` (two rooms and a
  laps ending), `uniforms.ts` (a typed block), `kinematics.ts` (a simulation with a
  `position()`, and a typed `snapshot()`/`restore()` as `JourneySimulation<S>`
  requires), `shader.ts` (one raymarched sphere assembled by `program()`, with
  its scene as a chunk and its `main`), `look.ts` and `preview.ts`;
* the registrations: the catalog's list and import (`src/journeys/catalog.ts`), the
  loader (`src/journeys/load.ts`), and `CONFIG.tools.posters` (a live shot and a bare
  instant, `src/packages/config/config.ts`);
* `docs/journeys/<slug>.md`, the spec, to be replaced with the journey's own;
* `assets/posters/<slug>.jpg`, captured from the bare harness at the scaffold's
  instant, and `meta.ts` importing it. (Until the capture, `poster` is `''`: the
  build cannot resolve a poster that does not exist yet.)

The folder is linted with the repo's config (`eslint --fix`) so the generated files
pass `bun run check` without a hand edit. The scaffold proves itself on the way:
`wjh glsl <slug>` and `wjh probe <slug>` are the next two commands to run.

A scaffolded journey has the discrete channels declared (`continuity`): `uSection`
is an index and `uProgress` wraps at the lap boundary, so both are `step`. A new
simulation with another discrete channel needs the same entry, with its reason.

The rest of this page is what the scaffold writes, and what a journey can use
beyond it.

A journey is **declared once**, in `src/journeys/<slug>/journey.ts`, and
everything that runs journeys reads that declaration: the page, the broadcast,
the bare harness, the tools. `src/components/JourneyShell` (a view over
`src/hooks/use-journey-runtime`) owns all the route machinery — context, resize,
adaptive resolution, pointer, settings, the frame loop, `?t=` seeking, loading
bar, HUD, transport and pause, title card, section headings, fullscreen, debug
panel. There is no page file to write: `src/app/journeys/[slug]/page.tsx` is
every journey's route, prerendered once per catalog entry.

```ts
// src/journeys/<slug>/meta.ts: what the index and the title card know, light
const meta: JourneyMeta = {
  slug:     '<slug>',
  title:    'THE <SLUG>',
  tagline:  '...',
  tags:     [ 'raymarch' ],
  accent:   '#9fd8ff',
  gradient: [ '#000000', '#111111' ],
  poster:   staticUrl(poster),       // import poster from '../../../assets/posters/<slug>.jpg'
  preview:  myPreviewFrag,           // from ./preview, never from the journey's own shader module
}
export default meta

// src/journeys/<slug>/journey.ts
export default defineJourney({
  meta,
  render:           raymarch(frag),                // or scene(createRenderer)
  createSimulation: createMySimulation,             // optional
  createAudio:      createMyAudio,                  // optional: renders the mute button
  cues:             { entry: { lap: 1 }, exit: 'signal', seam: { colour: [ 0.02, 0.03, 0.05 ], fog: 0.6, shape: 'void' }},  // the late broadcast
  continuity:       { uSection: 'step' },           // optional: channels that are discrete by design (their reason beside each)
})
```

Every journey is drawn through one pipeline (`docs/pipeline.md`): a scene target the renderer draws into, then the shared film and the output pass. Pick the helper by what the journey is (`src/packages/journey/render.ts`):

* **`raymarch(frag, { envMapUrl, lite, mobileFrom, probe, ...options })`** — one
  fragment shader (GLSL ES 1.00 or 3.00), assembled by `program()` (`𐕣/glsl/program`: the
  `#version` line, the defines, the precision, the uniforms, then your `chunk()`s, dependencies
  first and each id once; a '300' program converts 1.00 sources by `es300`) on a full-screen quad, no depth buffer. `lite` is an optional list of
  lighter builds (`builds(base, ladder)`: one program under each rung of a define ladder), heaviest first: phones start at the first of them, anything else at the full
  build, and each is tried until one links. If none does, the failure screen names
  every build's error and the GPU. `probe` is a list of named builds linked only
  on `?diag=1`, whose results the failure screen lists: a way to bisect a driver
  that refuses a shader silently.
* **`scene(create, options)`** — a hand-built renderer, `create(gl, debug) => SceneRenderer` (`debug` is the query's debug parameters, for `createMaterialArrays(gl, debug)`), for
  triangles or several passes: it gets a depth buffer unless it says
  `depth: false`, and `msaa: true` gives it the tier's multisampled target. Reach
  for `src/packages/math/mat4.ts`, `src/packages/geometry/curve.ts`,
  `src/packages/geometry/meshBuilder.ts` and `src/packages/gl/mesh.ts`. `loop-line` is the worked
  example of a rasterizer (the film does its bloom and grade), `stairwell/` of a
  multi-pass raymarcher. A renderer with lighter builds sets `builds` and
  `mobileFrom` on its spec by hand (liminal's `LITE`): `create(gl, debug, build)` gets the first that links.

Whichever you pick, `draw(frame, target)` draws into `target` (`target.bind()`; never the default framebuffer), and the options say the rest: `hdr` (half-float scene colour, the default; `false` for a journey that finishes its own 8-bit image), `msaa`, `depth`, `effects` (full-screen ES 3.00 passes, before or after the film) and `look` (what the film does: exposure, tone, bloom, vignette, grade, grain; an object or a function of the frame). A new journey should be `hdr` with its finishing in the `look`, as `switchback` and `loop-line` are.

The rest of the definition:

* `timeline` — the route's structure, declared once (`𐕣/journey/timeline`): one
  lap of named sections with their lengths, an `ending` (`laps` with an optional
  hold, a `section` never left after N laps, or an `event` the simulation
  reports with `ended()`; the counts come from `CONFIG.signal`), the `word`
  (`'LAP'` or `'LOOP'`), `bareFirst` and `numbering` (`'SECTION'`, `'SECTOR'`,
  `'ROMAN'`, or `'HOUR'` for a journey whose simulation counts its own hours
  and whose heading gives no lap) for the label. The engine derives the marks (lap, section,
  progress, `terminal`, `signalAge`), the section label, the signal and the
  transport's chapters from it and from a position; a journey writes none of
  those and keeps no section table of its own for them (`Track.locate` folds a
  position into lap, section and progress where it needs one).
* `createSimulation(ending)` — a CPU simulation, stepped once per frame on the
  speed-scaled delta. Use it whenever speed varies by section, because then
  position is an *integral* and has no closed form. It reports `position()`
  (distance along the route since the start, laps unwrapped, in the timeline's
  unit), `uniforms()` (filled in place, straight to the shader), `state()` (a
  typed, read-only view of what the TypeScript consumers need, filled in place
  and read after `uniforms()`: the look, the effects, a hand-built scene and the
  soundtrack; `JourneySimulation<Snapshot, View>`, `Writable<View>` for the object
  the simulation fills), and optionally `detail()` (a live readout such as the speed, never part of the
  heading), `event()` (what the heading says in place of the section's name,
  `'THE CABLE PARTS'`, or `{ title, number }` to change the number too) and
  `ended()` for an `event` ending. A journey with no simulation, whose route is
  a pure function of time, sets `clock` (position per second) instead.
* Nothing in TypeScript reads the uniform map by name. A look is `(frame: FrameUniforms<MyView>)`,
  an effect `EffectSpec<MyView>`, a scene `SceneRenderer<MyView>`, and `frame.state` is the view;
  `defineJourney` checks that they and the simulation and the soundtrack agree on it, so a
  misspelt field is a tsc error.
* `cues` — how the late broadcast meets and leaves the journey (`docs/runtime.md`): `entry: { lap }`,
  where it is tuned in; `exit: 'signal' | { section }`, when the way on is offered; `seam: { colour, fog,
  shape }`, the wash it tears away in (`'void' | 'doorway' | 'horizon' | 'water'`). Required.
* `uniforms.ts` — the uniforms the simulation emits, as `uniformBlock({ uCam:
  vec4(), uSecA: vec4(3), uSeam: audio(float()) })` (`𐕣/glsl/uniforms`).
  `BLOCK.glsl` is interpolated into the shader's declarations, `BLOCK.create()`
  gives the zeroed values the simulation allocates once and fills in place
  (`Uniforms<typeof BLOCK>` is its type), so the shader and the simulation cannot
  drift. The schema's key order is the emit order. A key only the soundtrack
  reads is tagged `audio` and left out of the declarations.
* `createAudio()` — a soundtrack: extend `JourneyAudio` (`src/packages/audio`), build the
  graph in `build()`, and modulate it from the simulation's view in `update(time, view)`
  (`extends JourneyAudio<MyView>`).
  The gate (`src/journeys/audio.test.mjs`) records its graph under a fixed script; a new
  soundtrack needs its log once: `AUDIO_GATE_UPDATE=1 bun test src/journeys/audio.test.mjs`.
* Shared GLSL comes from `src/packages/glsl` (`${HASH21}`, `${valueNoise2('hash21')}`,
  `${SD_BOX}`, `${ACES}`…); shared scalar maths from `src/packages/math`. The HUD label and the
  heading are built from the timeline (`𐕣/journey/label`, `SectionLabel`).

Then register it:

1. Add its meta to `JOURNEYS` in `src/journeys/catalog.ts` (the position is its
   channel on the index) and its loader to `src/journeys/load.ts`.
2. Write its `preview.ts`: a compact fragment shader for its channel on the
   index. Keep it cheap and **self-driving from `iTime` alone** — the index
   attaches no simulation, so a preview that reads `uStage`/`uCam` renders a
   black channel. Keep it out of the journey's own shader module, or the index
   loads that module too.

   A preview is **always GLSL ES 1.00**, even for a geometry journey whose own
   renderer is the pipeline: every channel draws in the index's one context (WebGL 2, compiling the ES 1.00 previews as they are), so the
   preview cannot be the journey's real renderer and has to fake the shot.
3. Add a poster screenshot at `assets/posters/<slug>.jpg` and import it
   statically in `meta.ts`, wrapped in `staticUrl(...)` (posters are bundled
   assets, there is no `public/` directory) — `bun run wjh posters`
   captures one from the running route. The index shows it on the tube wherever
   WebGL is not to be had.

The index picks it up automatically from the catalog, as the next channel; the
journey's title card takes its title, tagline and accent from the same meta.

> **Note:** the channels all draw through the CRT room's **single** WebGL context
> (`packages/web/crtRoom`), one picture at a time, so the page never trips the
> browser's per-document context limit, no matter how many journeys are listed.

## Develop

```bash
bun install
bun run dev      # http://localhost:3000/webgl-journey-hell
bun run build
```
