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
import { createPipeline } from '𑁦/journey/pipeline'
import type { Pipeline } from '𑁦/journey/pipeline'
import { labelText } from '𑁦/journey/label'
import type { DebugParams } from '𑁦/web/debugParams'
import { renderFor, seededRun, withOverrides } from './shared'


/** The GL entry points that put storage on the GPU. */
const ALLOCATORS = [ 'createTexture', 'createRenderbuffer', 'createFramebuffer', 'texImage2D', 'texStorage2D', 'renderbufferStorage', 'renderbufferStorageMultisample' ] as const

interface ScaleStep {
  scale:  number;
  width:  number;
  height: number;

  /** GL allocation calls made drawing this frame in the kept targets, by entry point. */
  allocs: Record<string, number>;

  /** Against the same frame drawn by a pipeline allocated at this size: the largest byte difference and the mean. */
  maxDiff: number;
  mae:     number;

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

export async function measureScale (setup: ScaleSetup, time: number, scales: number[]): Promise<ScaleReport> {
  const { journey, gl, canvas, inputs, debug } = setup
  const spec                                   = renderFor(journey)
  const run                                    = seededRun(journey, time, debug.dt)
  const frame                                  = buildFrame(run, time, inputs)
  const draw                                   = { ...frame, custom: withOverrides(frame.custom) }
  const full                                   = { w: canvas.width, h: canvas.height }

  const read = (): Uint8Array => {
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

    const counted = spy(gl)
    kept.draw(draw, { scene: size, max: full, crt: null })

    const keptPx = read()
    counted.stop()

    reference.draw(draw, { scene: size, crt: null })

    const refPx = read()
    let abs   = 0
    let worst = 0
    for (let i = 0; i < keptPx.length; i++)
      if (i % 4 !== 3) {
        const d = Math.abs(keptPx[i] - refPx[i])
        abs    += d
        worst   = Math.max(worst, d)
      }
    steps.push({
      scale,
      width:     size.w,
      height:    size.h,
      allocs:    counted.counts,
      maxDiff:   worst,
      mae:       abs / (keptPx.length / 4 * 3),
      kept:      base64(keptPx),
      reference: base64(refPx),
    })
  }
  kept.dispose()
  reference.dispose()
  return { label: labelText(frame.label), width: full.w, height: full.h, steps }
}
