import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { num, str } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { slugOf } from '../journey'
import { encodePng } from '../png'
import { withSession } from '../session'

/**
 * How far the checkerboard rung (𑁦/gl/checkerboard) is from the whole frame, on
 * live frames: for each --at instant a sequence of --seconds at --fps is drawn
 * through the pipeline whole and then as a checkerboard, and the error is PSNR
 * and mean absolute error (8-bit, over the finished picture) per frame. The
 * worst frame of each is saved as whole | checkerboard | difference (x8).
 */
export const checker: Command = {
  name:    'checker',
  summary: 'the checkerboard rung against whole frames, on a live sequence',
  usage:   'wjh checker <slug> [--at=60,120] [--seconds=3] [--fps=30] [--out=/tmp/<slug>-checker] [--w= --h=]',
  run,
}

/** What the harness answers (tools/harness/entry.ts, `__harnessChecker`). */
interface Report {
  mae:    number[]
  psnr:   number[]
  worst:  { index: number, whole: string, checker: string }
  width:  number
  height: number
  ms:     { whole: number, checker: number }
}

async function run (cli: Cli): Promise<void> {
  const slug     = slugOf(cli.args[0])
  const { opts } = cli
  const seconds  = num(opts.seconds, 3)
  const fps      = num(opts.fps, 30)
  const dir      = str(opts.out) ?? `/tmp/${slug}-checker`
  const at       = String(opts.at ?? '0').split(',')
    .map(Number)
  await mkdir(dir, { recursive: true })

  await withSession(opts, async ({ page, seek }) => {
    for (const t of at) {
      const dbg    = await seek(slug, t, opts, { checker: '1' })
      const frames = Math.round(seconds * fps)
      const report = await page.evaluate(([ from, step, n ]) => (window as unknown as { __harnessChecker: (a: number, b: number, c: number) => Promise<Report> }).__harnessChecker(from, step, n), [ t, 1 / fps, frames ])

      // The first frame is the history's start, drawn whole.
      const psnr = report.psnr.slice(1)
      const mae  = report.mae.slice(1)
      const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
      const low  = Math.min(...psnr)
      const file = path.join(dir, `${slug}-${t}.png`)
      await writeFile(file, sideBySide(report))
      console.log(`t=${String(t).padStart(5)} ${dbg.label.padEnd(22)} ${frames} frames @ ${fps}  ${report.width}x${report.height}  PSNR mean ${mean(psnr).toFixed(1)} worst ${low.toFixed(1)} (frame ${report.worst.index})  MAE mean ${mean(mae).toFixed(2)} worst ${Math.max(...mae).toFixed(2)}  ms/frame ${report.ms.whole.toFixed(0)} -> ${report.ms.checker.toFixed(0)}  -> ${file}`)
    }
  })
}

/** Whole | checkerboard | |difference| x8, as a PNG; the page's rows run bottom first. */
function sideBySide (r: Report): Buffer {
  const { width: w, height: h } = r

  const whole   = Buffer.from(r.worst.whole, 'base64')
  const checked = Buffer.from(r.worst.checker, 'base64')
  const rgb     = new Uint8Array(w * 3 * h * 3)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 3; c++) {
        const from      = ((h - 1 - y) * w + x) * 4 + c
        const to        = (y * w * 3 + x) * 3 + c
        rgb[to]         = whole[from]
        rgb[to + w * 3] = checked[from]
        rgb[to + w * 6] = Math.min(255, Math.abs(whole[from] - checked[from]) * 8)
      }
  return encodePng(w * 3, h, rgb)
}
