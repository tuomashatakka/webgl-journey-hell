// The bare harness: one journey's renderer and simulation on a plain canvas,
// with none of the app around it.
//
// `tools/harness/serve.mjs` bundles this file with bun and serves it at
// /journeys/<slug>, so every URL tools/journey.mjs builds for the dev server
// works against it unchanged: same `?t=&w=&h=&pointer=&dt=` query, same
// `window.__journeyDebug`, same `html[data-journey-ready="1"]` handshake. What
// it skips is everything that is not the picture — React, Next's dev compiler,
// the settings, the HUD, the title card, the CRT pass (which the shell skips
// under `?t=` anyway). Cold start is a bun build rather than a Next dev server
// compiling the route: a second rather than a minute.
//
// Every journey is here, because every journey is a definition
// (src/journeys/<slug>/journey.ts, loaded by slug through src/journeys/load)
// and the harness runs definitions exactly as the shell does: same context,
// same renderer factory, same seek, same frame evaluation (𐕣/journey). A
// harness that disagreed with the shell would lie.
//
// /journeys/previews compiles every index channel's preview shader in one WebGL 1
// context, and the CRT room they play in, and reports any that fail.

import { loadJourney } from '𐔆/journeys/load'

import { JOURNEYS } from '𐔆/journeys/catalog'

import { publishDebugState, readDebugParams } from '𐕣/web/debugParams'

import { createContext } from '𐕣/gl/context'

import { createShaderQuad } from '𐕣/gl/shaderQuad'

import { createPipeline } from '𐕣/journey/pipeline'

<<<<<<< ours
import { withEvals } from '𐕣/glsl/evals'
import { premarchTap } from '𐕣/gl/premarch'
=======
import { withEvals } from '𐕣/glsl/evals'
>>>>>>> theirs

import type { Pipeline } from '𐕣/journey/pipeline'

import { createCrtRoom } from '𐕣/web/crtRoom'

import { buildFrame } from '𐕣/journey/frame'

import { labelText } from '𐕣/journey/label'

import { createRun } from '𐕣/journey/run'

import { createSnapshotCache, seekSimulation } from '𐕣/journey/seek'

import { qualityForTier } from '𐕣/quality/tiers'

import { linkOnDemand, measureChecker } from './checker'

import type { CheckerReport } from './checker'

import { measureScale, measureUpscale } from './scale'

import type { ScaleReport, UpscaleReport } from './scale'

import { definesOf, setDefines } from './defines'

import { frameInputs, readRgba, renderFor, signalOnset, withOverrides } from './shared'


const errors: string[] = []

const origError        = console.error

console.error          = (...args: unknown[]) => {
  errors.push(args.map(String).join(' '))
  origError(...args)
}

/** What a held page answers to: another instant, where a film ends, the frame again. */
interface HeldPage {
  frame:   NonNullable<Window['__harnessFrame']>;
  seek:    NonNullable<Window['__harnessSeek']>;
  onset:   NonNullable<Window['__harnessOnset']>;
  scale:   NonNullable<Window['__harnessScale']>;
  upscale: NonNullable<Window['__harnessUpscale']>;
  again:   () => void;
}

declare global {
  interface Window {
    __harnessErrors?: string[];

    /** Draw another instant on the held page; the pixels come back as base64 RGBA. */
    __harnessFrame?: (time: number) => { label: string, rgba: string };

    /**
     * Draw another instant on the held page and publish it as `__journeyDebug`,
     * exactly as a fresh page at `?t=time` would: one bundle and one compile
     * for a whole probe instead of one per instant.
     */
    __harnessSeek?: (time: number) => void;

    /** The instant the journey's signal starts to go, or `limit`. */
    __harnessOnset?: (limit: number) => number;

    /**
     * `wjh checker`: `frames` live frames (unpinned, `step` seconds apart from
     * `from`) drawn whole and again as a checkerboard on the one pipeline, and how
     * far the second run is from the first, per frame (𐕣/gl/checkerboard).
     */
    __harnessChecker?: (from: number, step: number, frames: number) => CheckerReport;

    /**
     * `wjh scale`: the frame at `time` drawn through a pipeline whose targets are
     * kept, at each of `scales`, counting what it allocates and comparing with one
     * allocated at that size each time (tools/harness/scale.ts); `live`: as a
     * sequence of unpinned frames drawn as a checkerboard.
     */
    __harnessScale?: (time: number, scales: number[], live?: boolean) => Promise<ScaleReport>;

    /** `wjh upscale`: the frame at `time` at `scale` of the canvas, filled out each way and compared with the canvas's own size (tools/harness/scale.ts). */
    __harnessUpscale?: (time: number, scale: number) => Promise<UpscaleReport>;

    /** Under ?evals=1: how many fragment programs came out counting scene evaluations (none: the journey has no tick). */
    __harnessEvals?: { counting: number; coarse?: number };
  }
}

main().catch(err => {
  errors.push(String(err?.stack ?? err))
  publishStatus('?', 'CRASHED')
})

function publishStatus (journey: string, label: string, width = 0, height = 0): void {
  publishDebugState({ journey, time: 0, label, seeking: true, ready: true, width, height, fps: 0, paused: false, speed: 1, pan: [ 0, 0 ], uniforms: {}})
}

/** Compile every registry preview shader; one error line per failure. */
function checkPreviews (): void {
  const canvas  = document.createElement('canvas')
  canvas.width  = 64
  canvas.height = 64
  document.body.appendChild(canvas)

  const gl = createContext(canvas, { preserveDrawingBuffer: true })
  if (!gl) {
    errors.push('no webgl context')
    return publishStatus('previews', 'BROKEN')
  }
  for (const j of JOURNEYS) {
    const quad = createShaderQuad(gl, j.preview)
    if (!quad) {
      errors.push(`preview ${j.slug} failed to compile`)
      continue
    }
    quad.draw({ time: 1.5, state: undefined, pointer: { x: 0, y: 0 }, heavy: 1, lod: 1, quality: qualityForTier(2), checkerboard: false, pinned: true }, {
      width:       64,
      height:      64,
      allocWidth:  64,
      allocHeight: 64,
      hdr:         false,
      encoded:     false,
      bind:        () => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.viewport(0, 0, 64, 64)
      },
    })
    quad.dispose()
  }
  gl.finish()

  // The index's own room, with every channel tuned once inside it.
  const tv   = document.createElement('canvas')
  document.body.appendChild(tv)

  const room = createCrtRoom(tv, JOURNEYS.map(j => ({ preview: j.preview, accent: j.accent })))
  if (!room)
    errors.push('crt room failed to compile')
  room?.resize(64, 64, 1)
  JOURNEYS.forEach((_, i) => {
    room?.tune(i)
    room?.frame(1 / 60)
  })
  room?.dispose()
  publishStatus('previews', `PREVIEWS · ${JOURNEYS.length}`, 64, 64)
}

//
// /**
// ?evals=1: every fragment program that has a scene-evaluation tick is
// compiled as its counting twin (𐕣/glsl/evals), and frames are read from the
// scene target before the film, so the colour is the count and nothing else.
//
function countEvals (gl: WebGL2RenderingContext): void {
  const seen            = { counting: 0, coarse: undefined as number | undefined }
  window.__harnessEvals = seen

  // The pre-march's coarse pass counts in float, per coarse texel: the last frame's mean.
  premarchTap.evals = mean => {
    seen.coarse = mean
  }

  const shaderSource = gl.shaderSource.bind(gl)
  gl.shaderSource    = (shader, source) => {
    const twin = withEvals(source)
    if (twin !== source)
      seen.counting += 1
    shaderSource(shader, twin)
  }
}

/**
 * What a held page can still be asked for once its frame is up.
 *
 * Further instants, so a whole film costs one bundle and one shader compile
 * (tools/shoot-gifs.mjs), and where that film should stop. And, under ?loop=1,
 * the held frame drawn again on every tick: without it the frame is drawn once
 * and the page idles at the display's rate whatever the shader costs, so this
 * is what makes counting ticks a measurement (journey.mjs fps).
 */
function holdPage ({ frame, seek, onset, scale, upscale, again }: HeldPage): void {
  window.__harnessFrame   = frame
  window.__harnessSeek    = seek
  window.__harnessOnset   = onset
  window.__harnessScale   = scale
  window.__harnessUpscale = upscale

  if (new URLSearchParams(location.search).get('loop') !== '1')
    return

  const tick = () => {
    again()
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

async function whenReady (renderer: Pipeline): Promise<void> {
  const deadline = performance.now() + 20_000
  while (!renderer.ready() && performance.now() < deadline)
    await new Promise(r => setTimeout(r, 30))
}

async function main (): Promise<void> {
  window.__harnessErrors = errors
  setDefines(definesOf(location.search))

  const slug = location.pathname.split('/').filter(Boolean)
    .pop() ?? ''
  if (slug === 'previews')
    return checkPreviews()

  const journey = await loadJourney(slug)
  if (!journey) {
    document.body.textContent = `no journey "${slug}" — see src/journeys/load.ts`
    errors.push(`unknown journey ${slug}`)
    return publishStatus(slug, 'UNKNOWN')
  }

  const d       = readDebugParams(location.search)
  const canvas  = document.createElement('canvas')
  canvas.width  = d.w ?? 640
  canvas.height = d.h ?? 360
  document.body.appendChild(canvas)

  const gl = createContext(canvas, { preserveDrawingBuffer: true })
  if (!gl) {
    errors.push('no webgl2 context')
    return publishStatus(slug, 'BROKEN')
  }

  const evals = new URLSearchParams(location.search).get('evals') === '1'
  if (evals)
    countEvals(gl)

  linkOnDemand(gl, location.search)

  // The pipeline the page runs: the scene target, the effects, the film and the
  // output, here a 1:1 copy to a canvas the size of the scene (as under ?t=).
  const renderer = createPipeline(gl, renderFor(journey), d)
  if (!renderer) {
    errors.push('pipeline returned null (a program failed to compile or link)')
    return publishStatus(slug, 'BROKEN', canvas.width, canvas.height)
  }

  const t   = d.t ?? 0
  const run = createRun(journey)
  seekSimulation(run, t, d.dt)

  const inputs = frameInputs(d)
  const frame  = buildFrame(run, t, inputs)
  const custom = withOverrides(frame.custom)
  await whenReady(renderer)

  const draw = (time: number, uniforms: typeof custom, state: unknown) => {
    renderer.draw({ ...inputs, time, custom: uniforms, state }, { scene: { w: canvas.width, h: canvas.height }, crt: null, raw: evals })
    gl.finish()
  }
  draw(t, custom, frame.state)
  publish(t, labelText(frame.label), custom)

  // Replayed like any ?t=, which makes it the frame that URL shows: from the
  // nearest snapshot on the seek schedule, which is the same state as from zero.
  const snapshots = createSnapshotCache()
  const replay    = (time: number) => {
    const fresh = createRun(journey)
    seekSimulation(fresh, time, d.dt, snapshots)

    const at       = buildFrame(fresh, time, inputs)
    const uniforms = withOverrides(at.custom)
    draw(time, uniforms, at.state)
    return { label: labelText(at.label), uniforms }
  }

  window.__harnessChecker = (from, step, frames) => measureChecker({ journey, renderer, gl, canvas, inputs, dt: d.dt }, from, step, frames)

  holdPage({
    frame: time => {
      const { label } = replay(time)
      return { label, rgba: readRgba(gl, canvas) }
    },
    seek: time => {
      const { label, uniforms } = replay(time)
      publish(time, label, uniforms)
    },
    onset:   limit => signalOnset(journey, d.dt, limit),
    scale:   (time, scales) => measureScale({ journey, gl, canvas, inputs, debug: d }, time, scales),
    upscale: (time, scale) => measureUpscale({ journey, gl, canvas, inputs, debug: d }, time, scale),
    again:   () => draw(t, custom, frame.state),
  })

  function publish (time: number, label: string, uniforms: typeof custom): void {
    publishDebugState({
      journey: slug,
      time,
      label,
      seeking: true,
      ready:   true,
      width:   canvas.width,
      height:  canvas.height,
      fps:     0,
      paused:  false,
      speed:   1,
      pan:     [ 0, 0 ],
      uniforms,
    })
  }
}
