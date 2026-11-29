# Adding a journey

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
  renderer:         shaderRenderer(frag),          // or geometryRenderer / passRenderer
  createSimulation: createMySimulation,             // optional
  createAudio:      createMyAudio,                  // optional: renders the mute button
})
```

Pick the renderer by what the journey is (`src/packages/journey/definition.ts`):

* **`shaderRenderer(frag, { envMapUrl, lite })`** — one GLSL ES 1.00 fragment shader on a
  full-screen quad, WebGL 1, no depth buffer. Six of the journeys are this. `lite`
  is an optional list of lighter builds, heaviest first: phones start at the
  first of them, anything else at the full build, and each is tried until one
  links. If none does, the failure screen names every build's error and the GPU.
  `probe` is a list of named builds linked only on `?diag=1`, whose results the
  failure screen lists: a way to bisect a driver that refuses a shader silently.
* **`geometryRenderer(createScene)`** — triangles: WebGL 2 with `depth: true`; hand
  back your own scene object. Reach for `src/packages/math/mat4.ts`, `src/packages/geometry/curve.ts`, `src/packages/geometry/meshBuilder.ts` and `src/packages/gl/mesh.ts`, and
  `src/packages/gl`'s `createPostChain` for the MSAA → resolve → bloom frame. `loop-line` is
  the worked example. (A rasterizer without a depth buffer draws its rooms in
  submission order and you see straight through the walls.)
* **`passRenderer(create)`** / **`passRendererWebGL1(create)`** — a hand-built
  multi-pass renderer (raymarch into a target, then post): `stairwell/` on WebGL 2,
  `liminal/` on WebGL 1. A pass renderer with lighter builds runs them through
  the same chain `shaderRenderer` uses, `firstThatLinks(gl, builds, make,
  mobileFrom)` (liminal's `LITE` is the example): phones start at `mobileFrom`,
  each build is tried until one links, and a build that took the GPU down is
  skipped from then on.

The rest of the definition:

* `createSimulation()` — a CPU simulation, stepped once per frame on the
  speed-scaled delta; its `uniforms()` go straight to the renderer and its
  `label()` drives the HUD. Use it whenever speed varies by section, because then
  position is an *integral* and has no closed form.
* `marks()` on the simulation — or `marksAt(time)` in the definition, for a
  journey with no simulation (`sectionNameAt(time)` for its label). Which lap,
  which section, how far through: the transport navigates by *structure*.
* `createAudio()` — a soundtrack: extend `JourneyAudio` (`src/packages/audio`), build the
  graph in `build()`, and modulate it from the frame's uniforms in `update()`.
* Shared GLSL comes from `src/packages/glsl` (`${HASH21}`, `${valueNoise2('hash21')}`,
  `${SD_BOX}`, `${ACES}`…); shared scalar maths from `src/packages/math`; HUD labels from
  `lapLabel`.

Then register it:

1. Add its meta to `JOURNEYS` in `src/journeys/catalog.ts` (the position is its
   channel on the index) and its loader to `src/journeys/load.ts`.
2. Write its `preview.ts`: a compact fragment shader for its channel on the
   index. Keep it cheap and **self-driving from `iTime` alone** — the index
   attaches no simulation, so a preview that reads `uStage`/`uCam` renders a
   black channel. Keep it out of the journey's own shader module, or the index
   loads that module too.

   A preview is **always GLSL ES 1.00**, even for a geometry journey whose own
   renderer is WebGL2: every channel draws in the index's one WebGL 1.0 context, so the
   preview cannot be the journey's real renderer and has to fake the shot.
3. Add a poster screenshot at `assets/posters/<slug>.jpg` and import it
   statically in `meta.ts`, wrapped in `staticUrl(...)` (posters are bundled
   assets, there is no `public/` directory) — `node tools/shoot-posters.mjs`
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
