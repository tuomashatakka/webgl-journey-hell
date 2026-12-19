// `wjh checker`'s measurement, run in the harness page: one live sequence drawn
// twice through the one pipeline, without the checkerboard rung and with it
// (𐕣/gl/checkerboard), and how far the second is from the first.

import type { JourneyDefinition } from '𐕣/journey/definition'
import type { Pipeline } from '𐕣/journey/pipeline'
import type { FrameInputs } from '𐕣/journey/frame'
import { buildFrame } from '𐕣/journey/frame'
import { createRun } from '𐕣/journey/run'
import { seekSimulation } from '𐕣/journey/seek'
import { withOverrides } from './shared'


/** What the page answers: the error per frame, and the worst frame of the two runs. */
export interface CheckerReport {
  mae:  number[];
  psnr: number[];

  /** The worst frame (the lowest PSNR), as base64 RGBA, bottom row first: drawn whole, then as a checkerboard. */
  worst:  { index: number, whole: string, checker: string };
  width:  number;
  height: number;

  /** Milliseconds a frame took to draw and read back, after the first (indicative: a software rasteriser). */
  ms: { whole: number, checker: number };
}

interface Shots {
  shots: Uint8Array[];
  ms:    number;
}

interface Deviation {
  mae:  number;
  psnr: number;
}

export interface CheckerSetup {
  journey:  JourneyDefinition;
  renderer: Pipeline;
  gl:       WebGL2RenderingContext;
  canvas:   HTMLCanvasElement;
  inputs:   FrameInputs;
  dt:       number;
}

/** `frames` live frames `step` seconds apart from `from`, as the canvas showed each. */
function sequence ({ journey, renderer, gl, canvas, inputs, dt }: CheckerSetup, from: number, step: number, frames: number, checkerboard: boolean): Shots {
  const run = createRun(journey)
  seekSimulation(run, from, dt)

  const shots: Uint8Array[] = []
  let start                 = 0
  for (let k = 0; k <= frames; k++) {
    // The first frame is the history's start (and where a program is linked): not what a frame costs.
    if (k === 1)
      start = performance.now()

    const time = from + k * step
    if (k)
      run.step(step, time)

    const at = buildFrame(run, time, { ...inputs, pinned: false, checkerboard })
    renderer.draw({ ...at, custom: withOverrides(at.custom) }, { scene: { w: canvas.width, h: canvas.height }, crt: null })
    gl.finish()

    const px = new Uint8Array(canvas.width * canvas.height * 4)
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, px)
    shots.push(px)
  }
  return { shots, ms: (performance.now() - start) / frames }
}

function base64 (px: Uint8Array): string {
  let text = ''
  for (let i = 0; i < px.length; i += 0x8000)
    text += String.fromCharCode(...px.subarray(i, i + 0x8000))
  return btoa(text)
}

/** Mean absolute error and PSNR (8-bit, over RGB) of `px` against `ref`. */
function error (px: Uint8Array, ref: Uint8Array): Deviation {
  let abs = 0
  let sq  = 0
  let n   = 0
  for (let i = 0; i < px.length; i += 4)
    for (let c = 0; c < 3; c++) {
      const e = px[i + c] - ref[i + c]
      abs += Math.abs(e)
      sq  += e * e
      n++
    }
  return { mae: abs / n, psnr: sq ? Math.min(99, 10 * Math.log10(255 * 255 / (sq / n))) : 99 }
}

export function measureChecker (setup: CheckerSetup, from: number, step: number, frames: number): CheckerReport {
  const whole = sequence(setup, from, step, frames, false)
  const fast  = sequence(setup, from, step, frames, true)
  const errs  = fast.shots.map((px, k) => error(px, whole.shots[k]))
  const psnr  = errs.map(e => e.psnr)
  const worst = psnr.indexOf(Math.min(...psnr))
  return {
    mae:    errs.map(e => e.mae),
    psnr,
    worst:  { index: worst, whole: base64(whole.shots[worst]), checker: base64(fast.shots[worst]) },
    width:  setup.canvas.width,
    height: setup.canvas.height,
    ms:     { whole: whole.ms, checker: fast.ms },
  }
}

/**
 * `wjh checker` draws with the rung from its first frame (and `wjh premarch`
 * with the seeds): a program the driver links in the background would leave
 * those frames whole, so under `?checker=1` or `?premarch=1` it links when it
 * is asked for.
 */
export function linkOnDemand (gl: WebGL2RenderingContext, search: string): void {
  const q = new URLSearchParams(search)
  if (q.get('checker') !== '1' && q.get('premarch') !== '1')
    return

  const getExtension = gl.getExtension.bind(gl)
  gl.getExtension    = (name: string) => name === 'KHR_parallel_shader_compile' ? null : getExtension(name)
}
