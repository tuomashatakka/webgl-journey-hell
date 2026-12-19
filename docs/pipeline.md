# The pipeline

Every journey is drawn through one frame, owned by the engine (`src/packages/journey/pipeline.ts`, framework-free). A journey says how to draw its own picture and how that picture should be finished; it never touches the canvas.

```
renderer.draw(frame, sceneTarget)   the journey's picture, in the corner of the scene target the governor chose
  MSAA resolve                      colour and depth, for journeys that asked msaa
  scene effects  (stage 'scene')    the journey's full-screen passes, on the HDR scene
  film                              bloom, exposure, tone, vignette, grade, grain: the journey's `look`
  display effects (stage 'display') the same passes, on the film's 8-bit result
  output                            to the canvas: a copy, a sharp upscale, or the CRT
  glass effects  (stage 'glass')    over the canvas at its own size, blended: what is on the glass
```

## One context

Every journey gets a WebGL 2 context (`𐕣/gl/context`: `alpha: false`, `antialias: false`, `depth: false`, `powerPreference` from `CONFIG.gl`; made first with `failIfMajorPerformanceCaveat`, and without it where that fails, which marks the context as software GL). WebGL 2 compiles GLSL ES 1.00 and 3.00 both, so a shader may stay 1.00 until there is a reason to move it. `𐕣/glsl/dialect` has `es300(source)`, the mechanical conversion: `#version 300 es` first, `gl_FragColor` renamed to an `out vec4 fragColor`, `texture2D`/`textureCube` to `texture`, `varying` to `in`/`out` (by whether the source writes `gl_Position`), `attribute` to `in`, and the `GL_OES_standard_derivatives` family of `#extension` lines dropped. The full-screen quad picks its vertex stage from the fragment's first line.

## Assembling a program

A program is built by `program({ dialect, stage, defines, precision, uniforms, chunks, main })` (`𐕣/glsl/program`): `#version 300 es` first (a '300' program converts ES 1.00 text by `es300`), the defines (`\n#define K V`; a float is spelled as a string), the precision, the uniform block, then the chunks depth first, each id once, then `main`. A `chunk(id, source, deps, dialect)` (`𐕣/glsl/chunk`) interpolates as its source. `program` throws on a cycle, on a '300' chunk in a '100' program (previews stay ES 1.00), on two chunks with one id and two sources, and on a function defined twice at top level. `builds(base, ladder)` is one program under each rung of a ladder of defines (skybridges' lite ladder, liminal's `LITE`). Δ's code is one chunk per function (`𐕣/delta/glsl`), so a program lists the entry points it calls and gets only what they need. Interpolating a chunk into a template yields only its own source, not its dependencies: a program that needs them lists the chunk in `chunks`.

## The kits

The functions every raymarcher wrote around its own map are generators, because GLSL ES 1.00 has no function pointers: each takes the map's name and returns that journey's text, with its constants as the strings they are spelled with (`indent` and `tab` fit the template's margin; a sum is parenthesised by the caller).

* `𐕣/glsl/march`: `normalTetra` (`unitWeights` for the form with unit weights and a single step, `params`/`mapArgs`/`read` for liminal's water flag), `normalLoop` (skybridges' four taps in a loop, which a phone driver needs), `occlusion`, `softShadow` and `march`. `march` is the sphere-tracing loop: `t0`, `steps`, `cap` (heavy-only) and `lod` (quality ladder, with `lodBreak`), the position as `p`, a `field` (`vec2` maps), `onStep` (foundry's steam is its `advance`, liminal's god rays its `onStep`), `eps` as spelled (fixed or cone), `step` or `advance`, `tMax` (`farFirst` for the far-plane test before the step), `hit`/`exit` and a `rescue` for a ray that ran out of steps.
* `𐕣/glsl/camera`: `cameraRay({ yaw, pitch, roll, focal, handed })`, one basis (`right = cross(up, forward)`). `handed: -1` is the mirrored screen natatorium and hollow-orchard were authored on: it flips the roll and the picture's x, operation for operation the old arithmetic. A mirrored world cannot be made right-handed without moving the picture, so the parameter is where that is said. `tilt` is foundry's roll as a tilt of the up vector.
* `𐕣/glsl/post`: the finish, once. `POST_LUMA` (`postLuma`, Rec. 709), `POST_VIGNETTE` (`postVignette(uv, inner, outer, strength)`), `POST_REINHARD` (`postReinhard(col, white)`) and `POST_GRAIN` (`postGrain(frag, time, amount)`, the only grain, with the only salt; interpolate `HASH21` before it) and `POST_ENCODE` (`postEncode`/`postDecode`, `c / (1 + c)` and its inverse, one pair). The film pass applies the vignette, the tone curve and the grain from the journey's `look`; a journey's own shader reaches for `postLuma` (a grade by luminance) and `postEncode` (the 8-bit scene) and for nothing else. The landing-page previews have no film, so they call `postVignette` (inner 0.42, outer 1.12) and `postGrain` themselves, each with its own strength and amplitude. What was a copy per journey is parameters: the strength, the shape and the white point are `look` fields.
* `𐕣/glsl/evals`: `WJH_EVALS` (list it among the program's chunks) and `EVAL_TICK`, first in each map; empty unless `WJH_EVALS` is defined. `withEvals(source)` is the counting twin the harness compiles under `?evals=1` (`docs/tooling.md`, `probe --evals`).

## The contract

`𐕣/journey/render` (`definition.render`):

```ts
render: {
  builds?:     string[]          // sources of one program, heaviest first; create() gets the first that links
  mobileFrom?: number            // where in builds a phone starts
  probe?:      [name, source][]  // ?diag=1: link each, say which did
  hdr?:        boolean           // half-float scene colour where the device has it (default); false is 8-bit
  msaa?:       boolean           // multisampled at the tier's samples (frame.quality.msaa), resolved
  depth?:      boolean           // a depth texture in the scene target
  create(gl, debug, build?, tag?): SceneRenderer | null   // debug: the query's debug parameters
  effects?:    EffectSpec[]
  look?:       Look | ((frame) => Look)
}
```

Two helpers build it. `raymarch(fragment, { lite, mobileFrom, envMapUrl, probe, ...options })` is one full-screen quad (`𐕣/gl/shaderQuad`: `iResolution`, `iTime`, `uPointer`, `uHeavy`, `uLod`, `uEnv`, `uEncode`, the frame's custom uniforms); `lite` is the `firstThatLinks` chain. `scene(create, options)` wraps a hand-built renderer (multi-pass or rasterized), with a depth buffer unless it says `depth: false`, and takes `builds` and `mobileFrom` (foundry) for a hand-built renderer whose `create(gl, debug, build, tag)` links the build it is handed.

A raymarch may be several programs of one source: `raymarch(fragment, { variants })` with `variants = { first, pick(frame) -> { now, ahead }, source(build, key) }` (`QuadVariants`, `𐕣/gl/shaderQuad`). `source` is the build with a variant selected (`withDefines(source, defines)` in `𐕣/glsl/program` puts defines after the `#version` line, so a `#ifndef` default in the source gives way), `pick` names the variant a frame draws and the ones it will want next. `create` links `first` at once, so a build that does not link falls down the ladder as ever; after that a live frame draws the variant it wants if that has linked and otherwise the last one it drew (never an unlinked program), and hands the `ahead` variants to the driver (`startGlProgram`, parallel where `KHR_parallel_shader_compile` is there) so they have linked when they are wanted. A pinned frame (`?t=`, the harness, every tool) links its own variant on the spot and starts nothing ahead, so a frame is the same picture as a function of its time. Four linked variants are kept, the least recently drawn dropped. Hollow-orchard is the one user: a program per pair of stages.

A `SceneRenderer` is `{ draw(frame, target), dispose(), ready?(), progress?() }`. `draw` binds `target.bind()` (the multisampled framebuffer when MSAA is on) and draws; a renderer with passes of its own binds its own targets, then `target.bind()` again for the last pass. **Never `bindFramebuffer(null)`.** `target` also carries `width`, `height`, `hdr` and `encoded` (see below). `frame.quality` still carries the tier's `msaa`, `bloomLevels`, `shadowMap`.

## The checkerboard rung

A raymarch may draw a live frame as a checkerboard: `raymarch(fragment, { checkerboard: true })` (`RenderSpec.checkerboard`). It is a rung of the governor's ladder (`𐕣/quality/governor`, `docs/runtime.md`): scale down to the floor, then **the checkerboard, then `lod`**; back up the other way, `lod` first, then the checkerboard, then the scale. It sits below the resolution floor because it keeps the picture's resolution and costs it freshness (half the pixels are a frame old), and above `lod` because `lod` cuts what the picture is made of (steps, shadows, reflections) where this keeps all of it. Only the governor engages it (`FrameUniforms.checkerboard`, from `governor.checker` while resolution is AUTO), or `?checker=1` for a live page. It is never on in a pinned frame (`?t=`, the harness, probes, films, the graph overlay's frozen frames): the engine sets it false there and the quad refuses it on `frame.pinned`, so a pinned frame is the picture it always was and `probe --check` cannot see the rung.

How it draws (`𐕣/gl/checkerboard`, called by `𐕣/gl/shaderQuad`):

* The shader has three hooks (`𐕣/glsl/checker`, the `CHECKER` chunk): `WJH_FRAGCOORD` for `gl_FragCoord.xy`, `WJH_CAMERA(ro, right, up, forward, focal)` after the eye is placed, and `WJH_ALPHA(t, a)` in the alpha of the output (the hit distance where the shader does not already write it: liminal does, skybridges wrote 1). Without `WJH_CHECKER` they expand to what they replaced, so an ordinary build is byte for byte what it was. The pipeline builds the quad's source again with `WJH_CHECKER` when a frame first asks for the rung, in the background where the driver compiles in parallel, and draws whole frames until it has linked (a build that will not link leaves the rung off for good).
* **Half the pixels march, in a target half as wide.** One colour of a checkerboard (`parity` alternates every frame): texel `i` of row `y` is pixel `x = 2 i + ((y + parity) mod 2)`, and `iResolution` still says the full size. A `discard` on the other half would save nothing: a GPU shades 2x2 quads in lockstep lanes, and every quad of a checkerboard has two live pixels, so the killed lanes idle in the same warp. Half the fragments launched is half the march (liminal and skybridges read no derivatives, so the doubled spacing of a quad's pixels changes nothing). SwiftShader shows it: liminal 1.2 s to 0.65 s a frame, indicative only.
* **The camera is read from the shader.** The shader's own `main` draws it (mode 2 of `uCheckerMode`) into a 4x1 RGBA32F target in front of each frame: eye and focal, right, up, forward. The compose pass has this frame's and the last frame's, so nothing is rebuilt on the CPU (liminal's eye is a function of `camZ`, sway, bob and the pointer in GLSL). The camera is a pinhole, `rd = normalize(uv.x * right + uv.y * up + focal * forward)`.
* **Compose.** A full-resolution pass writes the frame (and is the next frame's history): a marched pixel is its colour and distance; any other pixel has four marched neighbours (mirrored at the frame's edge). Its distance is one of theirs, or their median: for each of the five candidates the point `eye + rd * t` is seen from the previous camera and the previous frame's stored distance there is compared with the point's distance from that eye; the candidate that agrees best (within 5 % plus 5 cm, `DEPTH_TOLERANCE`, `DEPTH_SLACK`) wins, and the pixel is the previous frame's colour at that point (bilinear), held to the range of the four neighbours' colours so a stale value is wrong by no more than its surroundings. Where no candidate agrees (a disocclusion, a point that left the screen or went behind the old camera) the pixel is the neighbours' average weighted by how near their distance is to the median. Alpha carries the distance on to the next frame. The result is blitted into the scene target, so effects, film and output run on the whole frame.
* **History.** Two full-size RGBA16F targets, ping-ponged, two camera targets, one half-width target; all at the scene target's allocation (`SceneTarget.allocWidth`), the frame a rectangle of them, so a governor move reallocates nothing (it does start the history again: a history of another size is not one). The first frame after the rung engages, after a resize, a move of the scale, a clock that went backwards or by more than 0.25 s, or any frame drawn whole, is itself drawn whole (a prime: `uCheckerMode` 0, no remap) and is the history. The rung needs a half-float scene (`target.hdr`, not `encoded`): without it, the frame is whole.
* **Cost by construction.** The march runs on half the fragments each frame. Added: the camera pass (four fragments of the whole shader), the compose pass (at most five history fetches and four neighbour fetches per pixel, every pixel) and a blit. Expect a little under half the march saved; compose is the floor. A phone gains when the march is the frame, which is why it is a rung and not a default.

`wjh checker <slug> --at= --seconds= --fps=` measures it (`docs/tooling.md`): a live sequence drawn through the pipeline whole and again as a checkerboard, PSNR and mean absolute error per frame, side-by-side PNGs of the worst. Figures are in `docs/journeys/liminal.md` and `docs/journeys/skybridges.md`.

## The pre-march

A raymarch may start each primary ray from a coarse pass's seed: `raymarch(fragment, { premarch: true })` (`RenderSpec.premarch`; a hand-built renderer calls `createPremarch`, as the stairwell's and foundry's do). **It is off.** Nothing turns it on but `?premarch=1` (`DebugParams.premarch`, a live or a frozen frame; `0` holds it off), because the picture it draws is not byte-identical to the whole march's (below). With it off every frame is the shader it was: the seed hooks are `#ifdef`'d, and `probe --check` passes on all eleven journeys with no baseline changed (the shader digests moved only by the added blocks).

How it draws (`𐕣/gl/premarch`, called by `𐕣/gl/shaderQuad`):

* The shader lists the `PREMARCH` chunk (`𐕣/glsl/premarch`), takes its pixel through `WJH_PRE_FRAGCOORD(gl_FragCoord.xy)` and gives its primary `march` a `seed` (`𐕣/glsl/march`; `lipschitz` where the field grows faster than a distance). The pipeline compiles the source twice more, under `WJH_PREMARCH` (the coarse pass) and `WJH_SEED` (the full pass); the plain build, with neither, is the old one.
* **The coarse pass** marches the centre ray of each `CONFIG.pipeline.premarch.cell` pixel square (4 x 4) with the kit's seed block in place of the loop: a sphere trace of `step` (0.5) of the clear distance, stopping where it can no longer promise that every ray of the cell's cone is clear (the cone from the derivatives of `rd`, `safety` 1.25 on it). The block's comment has the argument. It writes `t` (R) and the evaluations it took (G, under `WJH_EVALS`).
* **The full pass** starts each pixel at the smallest seed of the four coarse texels around it (`WJH_T0`) and is otherwise the same march.
* A variant journey keeps a pre-march for each variant drawn (four, as the programs are); a frame whose program has not linked is drawn whole.

What it saves and costs, from `probe --evals --premarch` (the coarse pass counted per pixel) against `probe --evals`, mean over t = 0, 30, 60, 90, 120 s: liminal 56.6 to 46.7 evaluations a pixel, skybridges 46.9 to 37.0, switchback 51.8 to 36.6, natatorium 39.9 to 31.6, hollow-orchard 51.4 to 42.4, stairwell 57.5 to 46.4, foundry 40.2 to 27.2: 17 to 32 % fewer, the coarse pass being 1 to 2.5 of them. `wjh premarch <slug>` (480 x 270, t = 40) compares the pictures: the seeded one differs on 12 to 48 % of the pixels, by a level or two on most and by 75 to 219 on a few edges (PSNR 26 to 46 dB; skybridges' glass is the worst at 25.8). A march that starts later takes different steps, so a hit a step or an epsilon away lands on a different surface point. That is why it is not the default: turning it on is a visual change to be reviewed, and no real-GPU timing has been taken (an evaluation count is not milliseconds). Veilbreak has not got it: its march is limited by `lod`, its field is warped, and it declares no Lipschitz bound to build the seed on.

## The scene target

At the scene resolution: colour RGBA16F when `EXT_color_buffer_float` is there, else RGBA8 (`hdr: false` asks for 8-bit; a journey that does is exactly what it draws), and a depth texture when `depth` is set (`uSceneDepth` for the effects; a 1x1 white texture where there is none). With `msaa: true` and a tier that allows it, the renderer draws into a multisampled colour+depth renderbuffer that is blitted into the resolve target before anything samples it.

When a journey asks for HDR and the device has no float targets the scene is 8-bit and `target.encoded` is true: the shader writes `postEncode(colour)` (`𐕣/glsl/post`, `c / (1 + c)`; the quad sets `uEncode`) and the film decodes it first thing.

### One allocation

Every target the pipeline owns (the scene colour and depth, the MSAA renderbuffers and their resolve, the two effect ping-pongs of each stage, the film's result, the film's bloom chain, the checkerboard's history) is allocated **once**, at the largest size the display can ask for: the display's size times the governor's largest scale, capped at the display (`PipelineView.max`; the engine computes it in `resize`). A frame is drawn into the rectangle `(0, 0, w, h)` of them, `PipelineView.scene`, which is the governor's to move as often as it likes: nothing is reallocated when it does, so a move costs no hitch and the governor needs no reluctance to make one. The targets are reallocated when the display's size or the MSAA sample count moves, and for nothing else.

The rectangle is the picture's size to a renderer (`SceneTarget.width`, `height`: `target.bind()` sets the viewport to it, and `iResolution` is it) and the allocation to the plumbing (`allocWidth`, `allocHeight`: the checkerboard sizes its history by it). Every pass that samples a picture knows the rectangle. The picture's uv runs 0..1 over the picture and the texture's over the allocation, so a sample goes through `viewUv(uv, uView)` (`𐕣/gl/viewRect`): the uv scaled by `w / allocWidth` and held to the centres of the picture's own edge texels, which is what keeps a bilinear tap at the edge from reading the stale texels beyond it (it is what `CLAMP_TO_EDGE` was, for a picture that filled its texture). The film's three programs and the output pass do it with a `uView` uniform of their own; the checkerboard's compose pass does it by hand on its history; the bloom chain keeps the rectangle halving down (`max(1, w >> 1)`) inside levels that were allocated halving down from the allocation. **An effect's `texture(uScene, uv)` is rewritten for it**: the pipeline puts a prelude after the `#version` line of every effect (`EFFECT_PRELUDE`) that defines `uSceneView` and `#define`s `texture(s, uv)` to a sample through it, so a journey writes its passes as though its texture were the frame (an effect samples the scene and its depth and nothing else; both have the one layout). Only `texture` is rewritten: an effect that fetches texels by number (`texelFetch`) must size the picture itself, as `textureSize(uScene, 0) * uSceneView.xy`, or under a governor's smaller picture it shows the picture shrunk into the corner (`wjh scale` catches it; the veilbreak's glitch pass did it). A frame that fills the whole target (every pinned frame: `?t=`, the harness and the probes run at the display's size) has scale exactly 1 and edge limits that a clamped sampler imposed anyway, so it is the same bytes as before the allocation was kept; all ten probes and a hash of the canvas at three instants each are identical.

The stillwater service's own occlusion buffers (a full-size normal and depth target and two half-size ones, tier 1 and up) are kept the same way: allocated at the scene target's allocation (`allocWidth`, `allocHeight`) and drawn into the corner the frame fills, the half-size ones into `(w >> 1, h >> 1)` of theirs. Their passes read the corner by `texelFetch` on integer texels from the picture's size (`cornerAt`, `depthShaders.ts`), not through `viewUv`: a half-size tap of a full-size picture sits exactly on the line between two texels, and a uv scaled into a larger texture rounds to either side of it, where the texel of a texture of exactly that size is not in doubt. So every journey allocates nothing for a move (`wjh scale` counts the calls: eleven journeys, five scales each, `docs/tooling.md`).

The picture of a move is the one a fresh allocation draws, to the rounding of a uv scaled into a larger texture (`wjh scale`: a mean under 0.01 levels, no byte more than 16 off). That took one fix for the scenic route, the only journey with a multisampled **8-bit** scene: the resolve of a corner of an 8-bit multisampled surface and of the whole of one are different routes in the implementation and round differently (up to 20 levels, scattered over every textured surface, about 1 % of bytes), so `MsaaTarget.resolveTo` resolves an 8-bit colour buffer whole and a float one (the other multisampled journeys) in the corner, where both agree.

## Effects

`EffectSpec { name, stage: 'scene' | 'display' | 'glass', fragment, enabled?(frame), uniforms?(frame, width, height) }`; `uniforms` adds uniforms to this pass alone over the frame's own (what only the journey's camera knows: a view matrix, where the sun is on screen), and is absent for every journey that has no use for it. The fragment is a complete ES 3.00 source with `in vec2 vUv`, and gets `uScene` (unit 0, the colour so far), `uSceneDepth` (unit 1), `iResolution`, `iTime`, `uPointer`, `uHeavy`, `uLod` and the frame's custom uniforms. Effects of a stage run in order, ping-ponged between two targets. Use a 'scene' effect for what wants HDR input (a radial smear, chromatic aberration), a 'display' effect for what is a property of the finished picture. A 'glass' effect is not part of the picture at all but of what it is seen through: it runs after the output, straight onto the canvas at the canvas's own size (`iResolution` is the canvas's), so it is sharp however small the governor has made the picture and nothing in the film, the display effects or the upscale touches it. It writes premultiplied colour, blended over what the output drew (`ONE, ONE_MINUS_SRC_ALPHA`), and its `uScene` is the finished picture (the display effects' result, through `uSceneView` as ever) for what is seen through it. The veilbreak's insects and grubs on the lens are the one user.

## The film and the look

`𐕣/gl/filmPass`. A bloom chain under the scene (`max(CONFIG.pipeline.minBloomLevels, quality.bloomLevels)` levels: a soft-knee bright pass with a 13-tap downsample, tent upsamples added back down), then one composite in this order: scene (decoded if encoded), plus bloom times its strength, times exposure, the tone curve, vignette (or, with `vignetteAfterEncode`, after the lift/gamma/gain), contrast, saturation, lift/gamma/gain, grain, into an 8-bit target. The maths is `𐕣/glsl/post` (Rec. 709 luma, one vignette curve, one grain) and `𐕣/glsl/color` (ACES).

`Look` (`𐕣/gl/look`), every field optional over the identity:

| field | meaning | identity |
| --- | --- | --- |
| `exposure` | linear multiplier on scene and bloom | 1 |
| `tone` | `'aces'`, `'reinhard'` (with `white`, default 2.7) or `'none'` (a clamp) | `'none'` |
| `contrast` | 0..1 toward the smoothstep S curve | 0 |
| `saturation` | 1 as drawn, 0 grey | 1 |
| `lift`, `gamma`, `gain` | `pow(max(c * gain + lift, 0), 1 / gamma)` per channel (`gamma` 2.2 is a display encode) | 0, 1, 1 |
| `bloom` | `{ threshold, strength, radius }`; strength 0 builds no chain | strength 0 |
| `vignette` | 0..1 | 0 |
| `vignetteAfterEncode` | the vignette darkens after the gamma encode, on the picture as a display shows it (the default darkens before it, in linear light, so a corner is darker by the encode's curve) | `false` |
| `vignetteInner`, `vignetteOuter` | where the darkening starts and is complete, as a distance from the centre | 0.42, 1.12 |
| `vignetteFrame` | measure that distance in fractions of the frame (an ellipse) instead of frame heights (a circle) | false |
| `grain` | amplitude | 0 |

A `look` may be a function of the frame, so a journey can tighten its vignette with speed or lift its exposure with where it is. When the look is the identity (and the scene is not encoded) the film does not run at all and the output samples the scene directly.

## The output pass and resolution

`𐕣/gl/outputPass` is the CRT and the copy to the canvas: it samples the finished texture directly (no back-buffer read first) and draws to the canvas. Three modes. **Copy**: scene and canvas are the same size and the CRT is off: `texelFetch`, bit for bit. **Upscale**: the picture is smaller than the canvas: **EASU** where the device can pay for it, else Catmull-Rom through five bilinear taps, then an RCAS-style sharpen. EASU is FSR 1's edge-adaptive upsampling: twelve texel fetches around the pixel (a 4x4 without its corners), the direction and sharpness of the edge through them from the luma gradients of the four nearest texels (weighted by the pixel's bilinear footprint), Lanczos-like weights along that direction (an ellipse: long along the edge, short across it), and the result held to the range of the four nearest texels so it cannot ring. The tier picks (`CONFIG.pipeline.edgeAdaptiveFromTier`, 1: tier 0 keeps Catmull-Rom's five taps), and so does the sharpen: `easuSharpenStops` 1 for EASU (its edges are already crisp; at the 0.4 Catmull-Rom wants it overshoots), `sharpenStops` 0.4 for Catmull-Rom. The pass takes an `Upscale` per draw (`PipelineView.upscale`; the tier's by default) so a tool can compare. The CRT's colour fringe calls the upscale three times a pixel (four with a ghost), so EASU there is up to 36-48 fetches: that is the cost tier 0 does not pay.

**Measured** (`wjh upscale`, 640x360, SwiftShader, 8-bit, over RGB; the frame at 1/2 of the canvas, 1/3 where noted, filled out and compared with the same frame drawn at the canvas's own size; mean absolute error, lower is nearer): the filters alone, then the shipped pairs. `rendered` is the renderer drawing fewer pixels (the filter and the aliasing of shading less); `averaged` is the full frame box-filtered down first (the filter alone).

| frame | Catmull-Rom | EASU | Catmull-Rom + RCAS 0.4 (before) | EASU + RCAS 1 (now) |
| --- | --- | --- | --- | --- |
| natatorium 40 | 6.90 / 4.96 | 6.75 / 4.94 | 9.32 / 5.74 | 7.63 / 5.04 |
| liminal 40 | 12.36 / 8.34 | 12.37 / 8.21 | 15.91 / 9.23 | 13.99 / 8.25 |
| liminal 100 | 11.68 / 7.75 | 11.63 / 7.61 | 12.88 / 7.96 | 12.28 / 7.55 |
| switchback 40 | 4.17 / 3.21 | 4.00 / 3.14 | 5.56 / 3.57 | 4.51 / 3.14 |
| switchback 100 | 3.18 / 2.39 | 3.10 / 2.39 | 5.07 / 2.80 | 3.77 / 2.43 |
| loop-line 40 | 3.00 / 2.34 | 2.90 / 2.27 | 4.20 / 3.07 | 3.26 / 2.41 |
| loop-line 100 | 3.58 / 2.17 | 3.46 / 2.12 | 4.68 / 2.56 | 3.83 / 2.18 |
| stairwell 60 | 4.02 / 2.81 | 3.97 / 2.85 | 5.43 / 3.44 | 4.41 / 2.87 |
| hollow-orchard 60 | 3.23 / 2.37 | 3.14 / 2.36 | 4.95 / 2.67 | 3.77 / 2.37 |
| skybridges 60 | 3.36 / 2.87 | 3.03 / 2.62 | 5.44 / 4.23 | 3.70 / 3.02 |
| foundry 60 | 6.35 / 4.45 | 6.26 / 4.41 | 8.06 / 4.95 | 6.95 / 4.42 |
| loop-line 40, 1/3 | 3.80 / 3.24 | 3.69 / 3.18 | 5.02 / 3.99 | 4.03 / 3.32 |

(each cell is rendered / averaged.) The honest reading: **the filter alone gains little**. EASU is nearer than Catmull-Rom in 11 of the 12 frames both ways (the exceptions: liminal 40, rendered, a tie to the second decimal, and the stairwell, averaged), by 0.5 % to 10 % of the error rendered (median about 3 %; the skybridges' canyon, with its long straight cables, gains most), and it is visibly crisper on a diagonal edge (a strut, a rail: `wjh upscale` saves each frame as full size | Catmull-Rom | EASU with their differences, and a 5x crop of the switchback's trusses shows Catmull-Rom's edges soft where EASU's are not). Against the **ground truth** the sharpen is a cost, not a gain (PSNR counts overshoot as error: Catmull-Rom's 0.4 stops cost 0.5 to 3.7 dB), and EASU with the softer one stop is nearer than what shipped in every one of the twelve, by 5 % to 32 % of the error: that is what is kept. Tier 0 (a phone, a weak GPU) keeps Catmull-Rom and the old sharpen: five bilinear fetches against twelve point fetches and some two hundred operations, which is a cost the SwiftShader container cannot size.

**Tube**: the CRT (curvature, chromatic offset, aperture mask, vignette, the transport's scrub), the signal going (tearing, ghosts, snow, the GL-composited caption) and the display grade (brightness, contrast), on the same upscale. The broadcast adds two things to it, both uniforms of this pass (`docs/runtime.md`, "The late broadcast"): the wearing tape (`uTape`, `uBleed`: snow, tracking wobble, chroma bleed, the head-switch strip, dropouts) and the seam out of a programme (`uSeam`, `uSeamColour`: a tear or a channel flip in the cue's colour and fog). Without them both are zero and the pass draws as it always did. The CRT is off when the setting is off and there is no signal loss, grade or seam, and always off under `?t=`.

The canvas backing store is the display: its CSS size times `min(dpr, CONFIG.runtime.maxDpr)`. The governor (and the fixed resolution setting) set the picture's scale relative to that, never above it, and move it without touching the canvas or reallocating a target (above). Under `?w=&h=` the canvas and the scene target are both exactly w x h, so a `?t=` frame is a copy and the probes stay deterministic. `?res=` still scales the scene.

## The bare harness

`tools/harness/entry.ts` runs `createPipeline` with the same spec the page builds, at a scene size equal to the canvas and no CRT, so `probe`, `contact` and `shot` measure the real scene, effects and film. `__harnessSeek`, `__harnessFrame` and `__harnessOnset` are unchanged.

## Step 1 and what is left

`𐕣/glsl/interference` is the stairwell's signal-going (tear, red flash, jolt); `look.ts` carries the vignette's shape for journeys whose old one was an ellipse. Every journey is on the contract, and each has moved its finishing into the film: their shaders are ES 3.00 (`es300`) and output scene light, their `look` does bloom, tone, grade, vignette and grain, and what is theirs alone stays an effect (natatorium's teal lean, the scenic route's lens and dashboard, stillwater's lens and sensor, the stairwell's tear, the foundry's lens split and scanlines, the skybridges' ending and falloff). Hollow-orchard's breathing and sickness grade are folded into the look's exposure and gain, which is exact because gamma is a power. The scenic route keeps an 8-bit scene target (`hdr: false`), because its world was graded for LDR. Foundry's look follows its lap. The liminal has no effects at all: its lens, scanlines and lap fades are gone, and the rot's drain is its look's gain. Skybridges' ending reads the clock (the route is recomputed from `iTime`, `glsl/route.ts`), so it runs as a display pass after the tone curve; the index's channel is a separate ES 1.00 preview (`preview.ts`) that draws no film. A new journey takes the same steps: port to ES 3.00 with `es300`, take bloom/tone/grade/vignette/grain out of the shader into a `look`, keep the journey-specific remainder as an effect, set `hdr` (and `msaa` for a rasterizer), compare contact sheets, then `probe --update`.
