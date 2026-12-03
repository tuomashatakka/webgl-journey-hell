import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { str } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { slugOf } from '../journey'
import { readCanvas } from '../pixels'
import { encodePng } from '../png'
import { withSession } from '../session'

/**
 * How far the pre-march (𑁦/gl/premarch) is from the frame it seeds: for each
 * --at instant the same pinned frame is drawn without the seeds and with them
 * (`?premarch=1`), and the finished pictures (8-bit, the canvas) are compared
 * byte for byte. The seeds are conservative, so the difference is a march
 * that started later in the same air: it should be none, or a level on a few
 * pixels. Prints the differing pixels, the largest channel difference, the
 * mean error and PSNR, and saves whole | premarch | difference (x8) as PNGs.
 */
export const premarch: Command = {
  name:    'premarch',
  summary: 'the pre-march against the frame without it, byte for byte',
  usage:   'wjh premarch <slug> [--at=10,40,70,100] [--out=/tmp/<slug>-premarch] [--w= --h=]',
  run,
}

interface Shot {
  width:  number
  height: number
  rgba:   Buffer
}

async function run (cli: Cli): Promise<void> {
  const slug     = slugOf(cli.args[0])
  const { opts } = cli
  const dir      = str(opts.out) ?? `/tmp/${slug}-premarch`
  const at       = String(opts.at ?? '10,40,70,100').split(',')
    .map(Number)
  await mkdir(dir, { recursive: true })

  await withSession(opts, async ({ page, seek }) => {
    const shoot = async (t: number, extra: Record<string, string>): Promise<Shot> => {
      await seek(slug, t, opts, extra)

      const read = await page.evaluate(readCanvas)
      return { width: read.width, height: read.height, rgba: Buffer.from(read.rgba, 'base64') }
    }

    for (const t of at) {
      const whole                   = await shoot(t, {})
      const seeded                  = await shoot(t, { premarch: '1' })
      const { width: w, height: h } = whole

      let pixels = 0
      let worst  = 0
      let abs    = 0
      let sq     = 0
      for (let i = 0; i < whole.rgba.length; i += 4) {
        let differs = false
        for (let c = 0; c < 3; c++) {
          const e = Math.abs(whole.rgba[i + c] - seeded.rgba[i + c])
          abs    += e
          sq     += e * e
          worst   = Math.max(worst, e)
          differs ||= e > 0
        }
        pixels += differs ? 1 : 0
      }

      const n    = w * h * 3
      const psnr = sq ? 10 * Math.log10(255 * 255 / (sq / n)) : Infinity
      const file = path.join(dir, `${slug}-${t}.png`)
      await writeFile(file, sideBySide(whole, seeded))
      console.log(`${slug} t=${String(t).padStart(5)}  ${w}x${h}  differing pixels ${pixels} (${(100 * pixels / (w * h)).toFixed(3)}%)  max channel diff ${worst}  MAE ${(abs / n).toFixed(4)}  PSNR ${Number.isFinite(psnr) ? psnr.toFixed(1) : 'identical'}  -> ${file}`)
    }
  })
}

/** Whole | premarch | |difference| x8, as a PNG; the page's rows run bottom first. */
function sideBySide (a: Shot, b: Shot): Buffer {
  const { width: w, height: h } = a

  const rgb = new Uint8Array(w * 3 * h * 3)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 3; c++) {
        const from      = ((h - 1 - y) * w + x) * 4 + c
        const to        = (y * w * 3 + x) * 3 + c
        rgb[to]         = a.rgba[from]
        rgb[to + w * 3] = b.rgba[from]
        rgb[to + w * 6] = Math.min(255, Math.abs(a.rgba[from] - b.rgba[from]) * 8)
      }
  return encodePng(w * 3, h, rgb)
}
