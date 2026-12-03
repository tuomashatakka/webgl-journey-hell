// `wjh scale`'s measurement, run in the harness page: the governor's moves,
// as the pipeline sees them (𑁦/journey/pipeline).
//
// One pipeline whose targets are allocated once at the display's size (what
// the engine hands it as `max`) draws the same frame into rectangles of several
// sizes; every call that allocates GL storage is counted from the second
// frame on, and each picture, upscaled to the canvas, is compared with the one
// a pipeline allocated at exactly that size draws (what the engine did before
// the targets were kept: a reallocation per move). They must be the same bytes.

import type { JourneyDefinition } from '𑁦/journey/definition'
import { buildFrame } from '𑁦/journey/frame'
import type { FrameInputs } from '𑁦/journey/frame'
import { createOutputPass } from '𑁦/gl/outputPass'
import { createPipeline } from '𑁦/journey/pipeline'
import type { Pipeline } from '𑁦/journey/pipeline'
import { labelText } from '𑁦/journey/label'
import type { DebugParams } from '𑁦/web/debugParams'
import { renderFor, seededRun, withOverrides } from './shared'


/** Frames a live sequence has at each scale (the first is the history's start, the rest are composed from it). */
const LIVE_FRAMES = 4

/** The GL entry points that put storage on the GPU. */
const ALLOCATORS = [ 'createTexture', 'createRenderbuffer', 'createFramebuffer', 'texImage2D', 'texStorage2D', 'renderbufferStorage', 'renderbufferStorageMultisample' ] as const

/** The variants compared: [name, edge-adaptive, RCAS stops, keep the picture]. */
const UPSCALES: readonly [string, boolean, number, boolean][] = [
  [ 'catmull', false, Infinity, false ],
  [ 'catmull+rcas0.4', false, 0.4, true ],
  [ 'easu', true, Infinity, false ],
  [ 'easu+rcas0.4', true, 0.4, true ],
  [ 'easu+rcas1', true, 1, false ],
]

interface ScaleStep {
  scale:  number;
  width:  number;
  height: number;

  /** GL allocation calls made drawing this frame in the kept targets, by entry point. */
  allocs: Record<string, number>;

  /** Against the same frame drawn by a pipeline allocated at this size: the largest byte difference, the mean, and the share of bytes more than 3 levels off. */
  maxDiff:  number;
  mae:      number;
  outliers: number;

  /** The two canvases, base64 RGBA bottom row first: kept targets, then allocated at this size. */
  kept:      string;
  reference: string;
}

export interface ScaleReport {
  label:  string;
  width:  number;
  height: number;
  steps:  ScaleStep[];
}

export interface ScaleSetup {
  journey: JourneyDefinition;
  gl:      WebGL2RenderingContext;
  canvas:  HTMLCanvasElement;
  inputs:  FrameInputs;
  debug:   DebugParams;
}

interface Spy {
  counts: Record<string, number>;
  stop:   () => void;
}

/** One way of filling the canvas from a smaller picture, and how far it is from drawing the frame at the canvas's size. */
interface UpscaleResult {
  name: string;
  mae:  number;
  psnr: number;

  /** base64 RGBA, bottom row first, for the variants worth looking at; else null. */
  rgba: string | null;
}

export interface UpscaleReport {
  label:     string;
  width:     number;
  height:    number;
  scale:     number;
  reference: string;
  results:   UpscaleResult[];
  ideal:     UpscaleResult[];
}

/** How far `px` is from `ref` (RGBA bytes): the largest difference, the mean over RGB, and the share more than 3 levels off. */
function difference (px: Uint8Array, ref: Uint8Array): Pick<ScaleStep, 'maxDiff' | 'mae' | 'outliers'> {
  let abs   = 0
  let worst = 0
  let off   = 0
  for (let i = 0; i < px.length; i++)
    if (i % 4 !== 3) {
      const d = Math.abs(px[i] - ref[i])
      abs    += d
      worst   = Math.max(worst, d)
      off    += d > 3 ? 1 : 0
    }

  const n = px.length / 4 * 3
  return { maxDiff: worst, mae: abs / n, outliers: off / n }
}

function base64 (px: Uint8Array): string {
  let text = ''
  for (let i = 0; i < px.length; i += 0x8000)
    text += String.fromCharCode(...px.subarray(i, i + 0x8000))
  return btoa(text)
}

async function ready (p: Pipeline): Promise<void> {
  const deadline = performance.now() + 20_000
  while (!p.ready() && performance.now() < deadline)
    await new Promise(r => setTimeout(r, 30))
}

/** Count every allocating call made through `gl` until `stop` is called. */
function spy (gl: WebGL2RenderingContext): Spy {
  const counts: Record<string, number> = {}
  const target                         = gl as unknown as Record<string, (...args: unknown[]) => unknown>
  const originals                      = ALLOCATORS.map(name => [ name, target[name] ] as const)
  for (const [ name, original ] of originals)
    target[name] = (...args: unknown[]) => {
      // A texImage2D without pixels is storage; one with a source is an upload.
      if (name !== 'texImage2D' || args[args.length - 1] === null)
        counts[name] = (counts[name] ?? 0) + 1
      return original.apply(gl, args)
    }
  return { counts,
    stop: () => originals.forEach(([ name, original ]) => {
      target[name] = original
    }) }
}

export async function measureScale (setup: ScaleSetup, time: number, scales: number[], live = false): Promise<ScaleReport> {
  const { journey, gl, canvas, inputs, debug } = setup
  const spec                                   = renderFor(journey)

  const run   = seededRun(journey, time, debug.dt)
  const frame = buildFrame(run, time, inputs)
  const draw  = { ...frame, custom: withOverrides(frame.custom) }
  const full  = { w: canvas.width, h: canvas.height }

  const read = (): Uint8Array<ArrayBuffer> => {
    gl.finish()

    const px = new Uint8Array(canvas.width * canvas.height * 4)
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, px)
    return px
  }

  const kept      = createPipeline(gl, spec, debug)
  const reference = createPipeline(gl, spec, debug)
  if (!kept || !reference)
    throw new Error('pipeline returned null')
  await Promise.all([ ready(kept), ready(reference) ])

  // The first frame allocates, whatever the scale.
  kept.draw(draw, { scene: full, max: full, crt: null })

  const steps: ScaleStep[] = []
  for (const scale of scales) {
    const size = { w: Math.max(1, Math.floor(full.w * scale)), h: Math.max(1, Math.floor(full.h * scale)) }

    const allocs  = {} as Record<string, number>
    let keptPx = new Uint8Array(0)
    let refPx  = new Uint8Array(0)

    // Live: a short sequence of frames, drawn as a checkerboard (𑁦/gl/checkerboard), and the last compared; else the one pinned frame.
    const sequence = live ? seededRun(journey, time, debug.dt) : run
    for (let k = 0; k < (live ? LIVE_FRAMES : 1); k++) {
      if (live && k)
        sequence.step(1 / 30, time + k / 30)

      const at      = live ? buildFrame(sequence, time + k / 30, { ...inputs, pinned: false, checkerboard: true }) : frame
      const d       = { ...at, custom: withOverrides(at.custom) }
      const counted = spy(gl)
      kept.draw(d, { scene: size, max: full, crt: null })
      counted.stop()
      Object.entries(counted.counts).forEach(([ name, n ]) => allocs[name] = (allocs[name] ?? 0) + n)
      keptPx = read()
      reference.draw(d, { scene: size, crt: null })
      refPx = read()
    }

    const diff = difference(keptPx, refPx)
    steps.push({
      scale,
      width:     size.w,
      height:    size.h,
      allocs,
      ...diff,
      kept:      base64(keptPx),
      reference: base64(refPx),
    })
  }
  kept.dispose()
  reference.dispose()
  return { label: labelText(frame.label), width: full.w, height: full.h, steps }
}

/** `px` against `ref` (RGBA bytes): mean absolute error and PSNR over RGB. */
function score (px: Uint8Array, ref: Uint8Array): Pick<UpscaleResult, 'mae' | 'psnr'> {
  let abs = 0
  let sq  = 0
  let n   = 0
  for (let i = 0; i < px.length; i++)
    if (i % 4 !== 3) {
      const d = px[i] - ref[i]
      abs    += Math.abs(d)
      sq     += d * d
      n++
    }
  return { mae: abs / n, psnr: sq ? 10 * Math.log10(255 * 255 / (sq / n)) : 99 }
}

/** `px` (w x h RGBA) averaged down by the whole factor `k`: the picture an ideal renderer would have drawn at 1/k of the size. */
function boxDown (px: Uint8Array, w: number, h: number, k: number): Uint8Array {
  const dw  = Math.floor(w / k)
  const dh  = Math.floor(h / k)
  const out = new Uint8Array(dw * dh * 4)
  for (let y = 0; y < dh; y++)
    for (let x = 0; x < dw; x++)
      for (let c = 0; c < 4; c++) {
        let sum = 0
        for (let j = 0; j < k; j++)
          for (let i = 0; i < k; i++)
            sum += px[((y * k + j) * w + x * k + i) * 4 + c]
        out[(y * dw + x) * 4 + c] = Math.round(sum / (k * k))
      }
  return out
}

/**
 * The frame at `time` filled out from a picture 1/k of the canvas's size, by each
 * of `UPSCALES`, against the same frame drawn at the canvas's own size (what an
 * infinitely fast GPU would have shown). Twice: from the frame as the renderer
 * draws it at that size (`results`: the filter, and the aliasing of shading
 * fewer pixels), and from the full frame averaged down (`ideal`: the filter
 * alone).
 */
export async function measureUpscale (setup: ScaleSetup, time: number, k: number): Promise<UpscaleReport> {
  const { journey, gl, canvas, inputs, debug } = setup
  const run                                    = seededRun(journey, time, debug.dt)
  const frame                                  = buildFrame(run, time, inputs)
  const draw                                   = { ...frame, custom: withOverrides(frame.custom) }
  const full                                   = { w: canvas.width, h: canvas.height }
  const pipeline                               = createPipeline(gl, renderFor(journey), debug)
  const output                                 = createOutputPass(gl)
  if (!pipeline || !output)
    throw new Error('pipeline returned null')
  await ready(pipeline)

  const read = (): Uint8Array<ArrayBuffer> => {
    gl.finish()

    const px = new Uint8Array(canvas.width * canvas.height * 4)
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, px)
    return px
  }

  pipeline.draw(draw, { scene: full, max: full, crt: null })

  const reference = read()
  const size      = { w: Math.floor(full.w / k), h: Math.floor(full.h / k) }
  const results   = UPSCALES.map(([ name, edgeAdaptive, sharpenStops, keep ]) => {
    pipeline.draw(draw, { scene: size, max: full, crt: null, upscale: { edgeAdaptive, sharpenStops }})

    const px = read()
    return { name, ...score(px, reference), rgba: keep ? base64(px) : null }
  })

  const small = boxDown(reference, full.w, full.h, k)
  const tex   = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size.w, size.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, small)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

  const ideal = UPSCALES.map(([ name, edgeAdaptive, sharpenStops, keep ]) => {
    output.draw({ tex: tex!, width: size.w, height: size.h, allocWidth: size.w, allocHeight: size.h }, null, { edgeAdaptive, sharpenStops })

    const px = read()
    return { name, ...score(px, reference), rgba: keep ? base64(px) : null }
  })
  gl.deleteTexture(tex)
  output.dispose()
  pipeline.dispose()
  return { label: labelText(frame.label), width: full.w, height: full.h, scale: 1 / k, reference: base64(reference), results, ideal }
}
