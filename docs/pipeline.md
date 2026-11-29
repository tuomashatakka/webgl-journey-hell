# The pipeline

Every journey is drawn through one frame, owned by the engine (`src/packages/journey/pipeline.ts`, framework-free). A journey says how to draw its own picture and how that picture should be finished; it never touches the canvas.

```
renderer.draw(frame, sceneTarget)   the journey's picture at the scene target's size
  MSAA resolve                      colour and depth, for journeys that asked msaa
  scene effects  (stage 'scene')    the journey's full-screen passes, on the HDR scene
  film                              bloom, exposure, tone, vignette, grade, grain: the journey's `look`
  display effects (stage 'display') the same passes, on the film's 8-bit result
  output                            to the canvas: a copy, a sharp upscale, or the CRT
```

## One context

Every journey gets a WebGL 2 context (`𑁦/gl/context`: `alpha: false`, `antialias: false`, `depth: false`, `powerPreference` from `CONFIG.gl`). WebGL 2 compiles GLSL ES 1.00 and 3.00 both, so a shader may stay 1.00 until there is a reason to move it. `𑁦/glsl/dialect` has `es300(source)`, the mechanical conversion: `#version 300 es` first, `gl_FragColor` renamed to an `out vec4 fragColor`, `texture2D`/`textureCube` to `texture`, `varying` to `in`/`out` (by whether the source writes `gl_Position`), `attribute` to `in`, and the `GL_OES_standard_derivatives` family of `#extension` lines dropped. The full-screen quad picks its vertex stage from the fragment's first line.

## The contract

`𑁦/journey/render` (`definition.render`):

```ts
render: {
  builds?:     string[]          // sources of one program, heaviest first; create() gets the first that links
  mobileFrom?: number            // where in builds a phone starts
  probe?:      [name, source][]  // ?diag=1: link each, say which did
  hdr?:        boolean           // half-float scene colour where the device has it (default); false is 8-bit
  msaa?:       boolean           // multisampled at the tier's samples (frame.quality.msaa), resolved
  depth?:      boolean           // a depth texture in the scene target
  create(gl, build?, tag?): SceneRenderer | null
  effects?:    EffectSpec[]
  look?:       Look | ((frame) => Look)
}
```

Two helpers build it. `raymarch(fragment, { lite, mobileFrom, envMapUrl, probe, ...options })` is one full-screen quad (`𑁦/gl/shaderQuad`: `iResolution`, `iTime`, `uPointer`, `uHeavy`, `uLod`, `uEnv`, `uEncode`, the frame's custom uniforms); `lite` is the `firstThatLinks` chain. `scene(create, options)` wraps a hand-built renderer (multi-pass or rasterized), with a depth buffer unless it says `depth: false`.

A `SceneRenderer` is `{ draw(frame, target), dispose(), ready?(), progress?() }`. `draw` binds `target.bind()` (the multisampled framebuffer when MSAA is on) and draws; a renderer with passes of its own binds its own targets, then `target.bind()` again for the last pass. **Never `bindFramebuffer(null)`.** `target` also carries `width`, `height`, `hdr` and `encoded` (see below). `frame.quality` still carries the tier's `msaa`, `bloomLevels`, `shadowMap`.

## The scene target

At the scene resolution: colour RGBA16F when `EXT_color_buffer_float` is there, else RGBA8 (`hdr: false` asks for 8-bit; a journey that does is exactly what it draws), and a depth texture when `depth` is set (`uSceneDepth` for the effects; a 1x1 white texture where there is none). With `msaa: true` and a tier that allows it, the renderer draws into a multisampled colour+depth renderbuffer that is blitted into the resolve target before anything samples it.

When a journey asks for HDR and the device has no float targets the scene is 8-bit and `target.encoded` is true: the shader writes `postEncode(colour)` (`𑁦/glsl/post`, `c / (1 + c)`; the quad sets `uEncode`) and the film decodes first thing.

## Effects

`EffectSpec { name, stage: 'scene' | 'display', fragment, enabled?(frame) }`. The fragment is a complete ES 3.00 source with `in vec2 vUv`, and gets `uScene` (unit 0, the colour so far), `uSceneDepth` (unit 1), `iResolution`, `iTime`, `uPointer`, `uHeavy`, `uLod` and the frame's custom uniforms. Effects of a stage run in order, ping-ponged between two targets. Use a 'scene' effect for what wants HDR input (a radial smear, chromatic aberration), a 'display' effect for what is a property of the finished picture.

## The film and the look

`𑁦/gl/filmPass`. A bloom chain under the scene (`max(CONFIG.pipeline.minBloomLevels, quality.bloomLevels)` levels: a soft-knee bright pass with a 13-tap downsample, tent upsamples added back down), then one composite in this order: scene (decoded if encoded), plus bloom times its strength, times exposure, the tone curve, vignette (or, with `vignetteAfterEncode`, after the lift/gamma/gain), contrast, saturation, lift/gamma/gain, grain, into an 8-bit target. The maths is `𑁦/glsl/post` (Rec. 709 luma, one vignette curve, one grain) and `𑁦/glsl/color` (ACES).

`Look` (`𑁦/gl/look`), every field optional over the identity:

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
| `grain` | amplitude | 0 |

A `look` may be a function of the frame, so a journey can tighten its vignette with speed or lift its exposure with where it is. When the look is the identity (and the scene is not encoded) the film does not run at all and the output samples the scene directly.

## The output pass and resolution

`𑁦/gl/outputPass` is the CRT pass rewritten: it samples the finished texture directly (no `copyTexSubImage2D`, no back-buffer read) and draws to the canvas. Three modes. **Copy**: scene and canvas are the same size and the CRT is off: `texelFetch`, bit for bit. **Upscale**: the scene is smaller than the canvas: Catmull-Rom through five bilinear taps plus an RCAS-style sharpen (`CONFIG.pipeline.sharpenStops`). **Tube**: the CRT (curvature, chromatic offset, aperture mask, vignette, the transport's scrub), the signal going (tearing, ghosts, snow, the GL-composited caption) and the display grade (brightness, contrast), on the same upscale. The CRT is off when the setting is off and there is no signal loss, grade or seam, and always off under `?t=`.

The canvas backing store is the display: its CSS size times `min(dpr, CONFIG.runtime.maxDpr)`. The governor (and the fixed resolution setting) set the scene target's scale relative to that, never above it, and move it without touching the canvas: a governor step reallocates pipeline targets only. Under `?w=&h=` the canvas and the scene target are both exactly w x h, so a `?t=` frame is a copy and the probes stay deterministic. `?res=` still scales the scene.

## The bare harness

`tools/harness/entry.ts` runs `createPipeline` with the same spec the page builds, at a scene size equal to the canvas and no CRT, so `probe`, `contact` and `shot` measure the real scene, effects and film. `__harnessSeek`, `__harnessFrame` and `__harnessOnset` are unchanged.

## Step 1 and what is left

Every journey is on the contract. Eight draw their own finished 8-bit image into the scene target with the identity look (`hdr: false`). The pilots, switchback and the loop line, moved their finishing into the film: they are `hdr` journeys whose shaders output linear light and whose `look` does the rest. Foundry and skybridges have moved the same way. Foundry's look follows its lap (the grades, the grain and the vignette are functions of its uniforms), and its lens split and scanlines are display effects. Skybridges' blast ending stays in its shader, in linear light before the tone curve: its inputs are the route's own state, which an effect cannot read, and the same build runs as the index preview, which has no film. The index preview is its own ES 1.00 assembly that finishes itself. The other six move the same way one at a time: port to ES 3.00 with `es300`, take bloom/tone/grade/vignette/grain out of the shader into a `look`, keep the journey-specific remainder as an effect, set `hdr` (and `msaa` for a rasterizer), compare contact sheets, then `probe --update`.
