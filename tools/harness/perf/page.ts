// The perf lab page: every journey, at every section's representative instant,
// at fixed sizes, timed on this device, and a JSON to commit as
// perf/devices/<gpu>.json (docs/tooling.md, "The perf lab").
//
// Opened on a phone over the LAN (`wjh perf-lab --lan`) or headless (`--auto`).
// Query: ?journeys=a,b (default all), ?sizes=640x360,1280x720 (default
// CONFIG.tools.perf.sizes), ?auto=1 (start on load and publish the result on
// window.__wjhPerfResult, for the headless run).
//
// The timing is GPU time from EXT_disjoint_timer_query_webgl2 where the browser
// has it, read back after the batch; a disjoint event (the GPU was throttled or
// reset mid-batch) discards that batch. Without the extension the timing is
// wall-clock closed by a one-pixel readback: gl.finish alone returned before the
// work ran on SwiftShader (0.01 ms per raymarch frame), and the readback does not.
// The result says which method each row used, and the two are not comparable,
// so the JSON carries the method on every row. Each row also carries `luma`, the
// mean of one frame read back, so a black frame cannot pass for a fast one.

import { CONFIG } from '𐕣/config/config'
import { createContext } from '𐕣/gl/context'
import { buildFrame } from '𐕣/journey/frame'
import type { JourneyDefinition } from '𐕣/journey/definition'
import { createPipeline } from '𐕣/journey/pipeline'
import type { Pipeline } from '𐕣/journey/pipeline'
import { detectDevice } from '𐕣/quality/device'
import { readDebugParams } from '𐕣/web/debugParams'
import { JOURNEYS } from '𐔆/journeys/catalog'
import { loadJourney } from '𐔆/journeys/load'
import { instantOf } from '../places'
import { frameInputs, seededRun } from '../shared'


const DT     = 1 / 60
const status = document.getElementById('status') as HTMLElement
const out    = document.getElementById('out') as HTMLElement

/** The file format committed as perf/devices/<gpu>.json. Bump `schema` when a field changes meaning. */
interface PerfResult {
  schema:  1;
  device:  DeviceRow;
  run:     RunRow;
  compile: Record<string, number>;
  results: Row[];
  skipped: { journey: string; reason: string }[];
}

interface DeviceRow {
  gpu:       string;
  vendor:    string;
  glVersion: string;
  tier:      number;
  mobile:    boolean;
  dpr:       number;
  timer:     Method;
}

interface RunRow {
  commit:         string;
  at:             string;
  sizes:          [ number, number ][];
  batch:          number;
  warmup:         number;
  representative: string;
  dt:             number;
}

type Method = 'timer-query' | 'wall+finish'

interface Row {
  journey: string;
  section: number;
  name:    string;
  t:       number;
  width:   number;
  height:  number;
  ms:      number;
  method:  Method;

  /** Mean of the frame's RGB, read back once after the draw: 0 means nothing was drawn, so the timing is not one. */
  luma: number;
}

/** The timer extension's constants, the part of it this page reads. */
interface TimerExt {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

declare global {
  interface Window {
    __wjhPerfMeta?:   { commit: string };
    __wjhPerfResult?: PerfResult;
    __wjhPerfDone?:   boolean;
  }
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

function say (text: string): void {
  status.textContent = text
}

/** The sizes asked for, as [w, h] pairs; a bad token is dropped. */
function sizesOf (raw: string | null): [ number, number ][] {
  if (!raw)
    return CONFIG.tools.perf.sizes.map(([ w, h ]) => [ w, h ])
  return raw.split(',').map(s => s.split('x').map(Number) as [ number, number ])
    .filter(([ w, h ]) => w > 0 && h > 0)
}

/**
 * Wait for the GPU to finish what was queued: gl.finish alone can return before
 * the work has run (SwiftShader, some drivers), a one-pixel readback cannot.
 */
function sync (gl: WebGL2RenderingContext): void {
  gl.finish()
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
}

/** The mean RGB of the default framebuffer, read in the same task as the draw that filled it. */
function meanLuma (gl: WebGL2RenderingContext, width: number, height: number): number {
  const px = new Uint8Array(width * height * 4)
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px)

  let sum = 0
  for (let i = 0; i < px.length; i += 4)
    sum += px[i] + px[i + 1] + px[i + 2]
  return sum / (px.length / 4 * 3)
}

/**
 * The GPU time of `batch` draws, in ms per draw. A batch is one timer query
 * around the draws (one query per draw would measure the query, not the draw).
 * Null when the query's batch was disjoint and has to be taken again.
 */
async function timerBatch (gl: WebGL2RenderingContext, ext: TimerExt, draw: () => void, batch: number): Promise<number | null> {
  const query = gl.createQuery()!
  gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
  for (let i = 0; i < batch; i++)
    draw()
  gl.endQuery(ext.TIME_ELAPSED_EXT)

  const deadline = performance.now() + CONFIG.tools.perf.timeoutMs
  while (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) && performance.now() < deadline)
    await sleep(4)

  const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean
  const ns       = Number(gl.getQueryParameter(query, gl.QUERY_RESULT))
  gl.deleteQuery(query)
  return disjoint ? null : ns / 1e6 / batch
}

/** ms per draw: the timer query's where the browser has it, else wall-clock around a finished batch. */
async function timeDraw (gl: WebGL2RenderingContext, ext: TimerExt | null, draw: () => void): Promise<{ ms: number; method: Method }> {
  const { batch, warmup } = CONFIG.tools.perf
  for (let i = 0; i < warmup; i++)
    draw()
  sync(gl)

  if (ext)
    for (let attempt = 0; attempt < 3; attempt++) {
      const ms = await timerBatch(gl, ext, draw, batch)
      if (ms !== null)
        return { ms, method: 'timer-query' }
    }

  const start = performance.now()
  for (let i = 0; i < batch; i++)
    draw()
  sync(gl)
  return { ms: (performance.now() - start) / batch, method: 'wall+finish' }
}

/** The device as the file records it. */
function deviceOf (gl: WebGL2RenderingContext, timerExt: TimerExt | null): DeviceRow {
  const device    = detectDevice()
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
  return {
    gpu:       String(gl.getParameter(debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
    vendor:    String(gl.getParameter(gl.VENDOR)),
    glVersion: String(gl.getParameter(gl.VERSION)),
    tier:      device.tier,
    mobile:    device.mobile,
    dpr:       device.dpr,
    timer:     timerExt ? 'timer-query' : 'wall+finish',
  }
}

/** Build one journey's pipeline on the device's tier, timing its compile and the wait for its assets. */
async function buildPipeline (gl: WebGL2RenderingContext, journey: JourneyDefinition, slug: string, result: PerfResult): Promise<Pipeline | null> {
  say(`${slug}: compiling`)

  const start    = performance.now()
  // The tier is the device's own: the builds and budgets a phone or a desktop really gets.
  const debug    = readDebugParams(`?tier=${result.device.tier}`)
  const pipeline = createPipeline(gl, journey.render, debug)
  if (!pipeline) {
    result.skipped.push({ journey: slug, reason: 'pipeline failed to build on this device' })
    return null
  }
  while (!pipeline.ready() && performance.now() - start < CONFIG.tools.perf.timeoutMs)
    await sleep(30)
  sync(gl)
  result.compile[slug] = Math.round(performance.now() - start)
  return pipeline
}

/** Every section of lap 1 at its midpoint, at every size: one row per pair. */
async function measureJourney (gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, slug: string, journey: JourneyDefinition, sizes: [ number, number ][], timerExt: TimerExt | null, result: PerfResult): Promise<void> {
  const pipeline = await buildPipeline(gl, journey, slug, result)
  if (!pipeline)
    return

  const debug  = readDebugParams(`?tier=${result.device.tier}`)
  const inputs = frameInputs(debug, '')
  const lap    = journey.timeline.lap
  for (let s = 0; s < lap.length; s++) {
    const t = instantOf(journey, { lap: 0, section: s, progress: 0.5 }, DT)
    if (t === null) {
      result.skipped.push({ journey: slug, reason: `section ${s + 1} is not reached` })
      continue
    }

    const seeded = seededRun(journey, t, DT)
    const frame  = buildFrame(seeded, t, inputs)
    for (const [ width, height ] of sizes) {
      canvas.width  = width
      canvas.height = height

      const draw    = () => pipeline.draw({ ...inputs, time: t, custom: frame.custom, state: frame.state }, { scene: { w: width, h: height }, crt: null })
      say(`${slug} · section ${s + 1}/${lap.length} · ${width}×${height}`)
      draw()

      const luma           = meanLuma(gl, width, height)
      const { ms, method } = await timeDraw(gl, timerExt, draw)
      result.results.push({ journey: slug, section: s, name: lap[s].name, t, width, height, ms: +ms.toFixed(3), method, luma: +luma.toFixed(2) })
      render(result)
    }
    seeded.dispose()
  }
  pipeline.dispose()
}

/** The result as a download named for the GPU, and as the window's result for a headless run. */
function publish (result: PerfResult): void {
  const gpuSlug    = result.device.gpu.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'unknown-gpu'
  const blob       = new Blob([ `${JSON.stringify(result, null, 2)}\n` ], { type: 'application/json' })
  const link       = document.createElement('a')
  link.href        = URL.createObjectURL(blob)
  link.download    = `${gpuSlug}.json`
  link.textContent = `download ${gpuSlug}.json`
  link.className   = 'button'
  document.getElementById('download')!.replaceChildren(link)

  window.__wjhPerfResult = result
  window.__wjhPerfDone   = true
}

async function run (): Promise<void> {
  const query  = new URLSearchParams(location.search)
  const wanted = query.get('journeys')?.split(',')
    .filter(Boolean) ?? JOURNEYS.map(j => j.slug)
  const sizes  = sizesOf(query.get('sizes'))
  const canvas = document.getElementById('gl-canvas') as HTMLCanvasElement
  const gl     = createContext(canvas, { preserveDrawingBuffer: false, antialias: false })
  if (!gl) {
    say('no WebGL 2 on this device: nothing to time')
    return
  }

  const timerExt           = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null
  const device             = deviceOf(gl, timerExt)
  const result: PerfResult = {
    schema:  1,
    device,
    run:     { commit: window.__wjhPerfMeta?.commit ?? 'unknown', at: new Date().toISOString(), sizes, batch: CONFIG.tools.perf.batch, warmup: CONFIG.tools.perf.warmup, representative: 'the midpoint of each section of lap 1', dt: DT },
    compile: {},
    results: [],
    skipped: [],
  }

  for (const slug of wanted) {
    const journey = await loadJourney(slug)
    if (journey)
      await measureJourney(gl, canvas, slug, journey, sizes, timerExt, result)
    else
      result.skipped.push({ journey: slug, reason: 'no loader' })
  }

  publish(result)
  say(`done: ${result.results.length} measurements, ${result.skipped.length} skipped`)
  render(result)
}

function render (result: PerfResult): void {
  const rows    = result.results.map(r => `<tr><td>${r.journey}</td><td>${r.name}</td><td>${r.width}×${r.height}</td><td>${r.ms.toFixed(2)}</td><td>${r.method}</td></tr>`).join('')
  out.innerHTML = `<p class="mono">${result.device.gpu}<br>tier ${result.device.tier} · timer ${result.device.timer}</p>` +
    `<table><thead><tr><th>journey</th><th>section</th><th>size</th><th>ms / frame</th><th>method</th></tr></thead><tbody>${rows}</tbody></table>`
}

const fail = (err: unknown) => say(`failed: ${String((err as Error)?.stack ?? err)}`)

document.getElementById('start')?.addEventListener('click', () => {
  (document.getElementById('start') as HTMLButtonElement).disabled = true
  run().catch(fail)
})

if (new URLSearchParams(location.search).get('auto') === '1')
  run().catch(fail)
