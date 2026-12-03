// `wjh probe --evals`: scene evaluations per pixel, the perf number that is the
// same on every machine (docs/tooling.md). The harness compiles the journey's
// counting twin (𑁦/glsl/evals) and reads the scene target raw, so each pixel's
// R * 256 + G is how many times it asked the scene for a distance.

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { CONFIG } from '𑁦/config/config'
import { flag, num, str } from './args'
import type { Opts } from './args'
import { instants } from './journey'
import { ROOT } from './paths'
import { readCanvas } from './pixels'
import { encodePng } from './png'
import { withSession } from './session'


interface EvalRow {
  t:    number
  mean: number
  p95:  number
  max:  number
}

interface Counted {
  row:    EvalRow
  counts: Uint16Array
  width:  number
  height: number
}

interface EvalsWindow {
  __harnessEvals?: { counting: number, coarse?: number }
}

/** The counts in a raw canvas read, bottom row first. */
function decode (rgba: Buffer): Uint16Array {
  const counts = new Uint16Array(rgba.length / 4)
  for (let i = 0; i < counts.length; i++)
    counts[i] = rgba[i * 4] * 256 + rgba[i * 4 + 1]
  return counts
}

function statsOf (t: number, counts: Uint16Array): EvalRow {
  const sorted = Uint16Array.from(counts).sort()
  const sum    = counts.reduce((a, b) => a + b, 0)
  return {
    t,
    mean: +(sum / counts.length).toFixed(2),
    p95:  sorted[Math.floor(sorted.length * 0.95)],
    max:  sorted[sorted.length - 1],
  }
}

/** Black through red and yellow to white, 0..1. */
function heat (x: number): [ number, number, number ] {
  const v = Math.min(Math.max(x, 0), 1) * 3
  return [ Math.min(v, 1), Math.min(Math.max(v - 1, 0), 1), Math.min(Math.max(v - 2, 0), 1) ].map(c => Math.round(c * 255)) as [ number, number, number ]
}

async function heatmap (file: string, { counts, width, height }: Counted, scale: number): Promise<void> {
  const rgb = new Uint8Array(width * height * 3)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      rgb.set(heat(counts[(height - 1 - y) * width + x] / scale), (y * width + x) * 3)
  await writeFile(file, encodePng(width, height, rgb))
}

/** The rows of the committed baseline, or the rows that grew past the margin, printed. */
async function baselineOf (slug: string, rows: EvalRow[], opts: Opts): Promise<void> {
  const file = path.join(ROOT, 'baselines', 'evals', `${slug}.json`)
  if (flag(opts.update, false)) {
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, `${JSON.stringify(rows, null, 2)}\n`)
    console.log(`${slug}: ${rows.length} rows -> baselines/evals/${slug}.json`)
    return
  }

  const was    = JSON.parse(await readFile(file, 'utf8')) as EvalRow[]
  const margin = CONFIG.tools.evals.margin
  let grown    = 0
  for (const row of rows) {
    const old = was.find(r => r.t === row.t)
    if (!old || row.mean > old.mean * (1 + margin)) {
      grown += 1
      console.log(`  t=${String(row.t).padStart(6)}  mean ${old?.mean ?? 'not in the baseline'} -> ${row.mean}  (p95 ${old?.p95} -> ${row.p95}, max ${old?.max} -> ${row.max})`)
    }
  }
  console.log(grown ? `${slug}: ${grown} of ${rows.length} instants cost more than ${margin * 100}% over the baseline` : `${slug}: no instant grew past ${margin * 100}%`)
  process.exitCode = grown ? 1 : process.exitCode
}

export async function probeEvals (slug: string, opts: Opts): Promise<void> {
  const baseline = flag(opts.check, false) || flag(opts.update, false)
  const range    = baseline ? CONFIG.tools.probe : { from: 0, to: 60, step: 2 }
  const from     = num(opts.from, range.from)
  const to       = num(opts.to, range.to)
  const step     = num(opts.step, range.step)

  // `--premarch`: the frames start from the pre-march's seeds, and its coarse pass is counted too.
  const premarch           = flag(opts.premarch, false)
  const cell               = CONFIG.pipeline.premarch.cell
  const coarse: number[]   = []
  const counted: Counted[] = []
  let counting             = 0
  await withSession(opts, async ({ page, seek }) => {
    for (const t of instants(from, to, step)) {
      await seek(slug, t, opts, premarch ? { evals: '1', premarch: '1' } : { evals: '1' })

      const seen = await page.evaluate(() => (window as unknown as EvalsWindow).__harnessEvals)
      counting   = seen?.counting || counting
      coarse.push((seen?.coarse ?? 0) / (cell * cell))

      const shot   = await page.evaluate(readCanvas)
      const counts = decode(Buffer.from(shot.rgba, 'base64'))
      counted.push({ row: statsOf(+t.toFixed(2), counts), counts, width: shot.width, height: shot.height })
    }
  })

  if (!counting) {
    console.log(`${slug}: no scene-evaluation tick (EVAL_TICK) in its programs; not a raymarcher`)
    return
  }

  const rows = counted.map(c => c.row)
  if (baseline)
    return baselineOf(slug, rows, opts)

  const dir   = str(opts.out) ?? path.join(os.tmpdir(), 'wjh-evals', slug)
  const scale = Math.max(...rows.map(r => r.max), 1)
  await mkdir(dir, { recursive: true })
  for (const c of counted)
    await heatmap(path.join(dir, `t${String(c.row.t).padStart(6, '0')}.png`), c, scale)

  if (flag(opts.json, false)) {
    console.log(JSON.stringify(rows, null, 2))
    return
  }
  console.log(premarch ? `    t    mean    p95    max  coarse/px   total  (the coarse pass per pixel, ${cell}x${cell} cells)` : '    t    mean    p95    max')
  rows.forEach((r, i) => {
    const extra = premarch ? `${coarse[i].toFixed(2).padStart(11)} ${(r.mean + coarse[i]).toFixed(2).padStart(7)}` : ''
    console.log(`${String(r.t).padStart(5)} ${String(r.mean).padStart(7)} ${String(r.p95).padStart(6)} ${String(r.max).padStart(6)}${extra}`)
  })
  console.log(`heatmaps (0..${scale} evaluations): ${dir}/t<instant>.png`)
}
