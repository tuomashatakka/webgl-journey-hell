import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { num, str } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { slugOf } from '../journey'
import { encodePng } from '../png'
import { withSession } from '../session'

/**
 * How well the output pass's upscales fill a canvas from a smaller picture
 * (docs/pipeline.md, "The output pass and resolution"). The frame at each --at
 * instant is drawn at 1/--k of the canvas's size (and, apart, the full frame averaged down to it) and filled out by Catmull-Rom and by
 * EASU, each with and without the RCAS-style sharpen, and compared with the same
 * frame drawn at the canvas's own size: mean absolute error and PSNR over the
 * 8-bit picture. Saved as the full-size frame | Catmull-Rom + RCAS | EASU + RCAS
 * on top and their differences (x4) below.
 */
export const upscale: Command = {
  name:    'upscale',
  summary: 'Catmull-Rom against EASU upscaling, measured against the full-size frame',
  usage:   'wjh upscale <slug> [--at=40,100] [--k=2] [--w=640 --h=360] [--out=/tmp/<slug>-upscale]',
  run,
}

interface Result {
  name: string
  mae:  number
  psnr: number
  rgba: string | null
}

/** What the harness answers (tools/harness/scale.ts, `__harnessUpscale`). */
interface Report {
  label:     string
  width:     number
  height:    number
  reference: string
  results:   Result[]
  ideal:     Result[]
}

async function run (cli: Cli): Promise<void> {
  const slug     = slugOf(cli.args[0])
  const { opts } = cli
  const k        = num(opts.k, 2)
  const dir      = str(opts.out) ?? `/tmp/${slug}-upscale`
  const at       = String(opts.at ?? '40').split(',')
    .map(Number)
  await mkdir(dir, { recursive: true })

  await withSession(opts, async ({ page, seek }) => {
    for (const t of at) {
      await seek(slug, t, opts)

      const report = await page.evaluate(([ time, f ]) => (window as unknown as { __harnessUpscale: (a: number, b: number) => Promise<Report> }).__harnessUpscale(time, f), [ t, k ])
      const file   = path.join(dir, `${slug}-${t}-k${k}`)
      await writeFile(`${file}-rendered.png`, sheet(report, report.results))
      await writeFile(`${file}-ideal.png`, sheet(report, report.ideal))
      console.log(`${slug} t=${t} ${report.label}  ${report.width}x${report.height} from 1/${k}  -> ${file}-{rendered,ideal}.png`)
      for (const [ i, r ] of report.results.entries())
        console.log(`  ${r.name.padEnd(16)} rendered at 1/${k}: MAE ${r.mae.toFixed(3)} PSNR ${r.psnr.toFixed(2)} dB   averaged down: MAE ${report.ideal[i].mae.toFixed(3)} PSNR ${report.ideal[i].psnr.toFixed(2)} dB`)
    }
  })
}

/** Reference | Catmull-Rom + RCAS | EASU + RCAS, then the two differences (x4); the page's rows run bottom first. */
function sheet (r: Report, results: Result[]): Buffer {
  const { width: w, height: h } = r

  const ref = Buffer.from(r.reference, 'base64')
  const cat = Buffer.from(results.find(x => x.name === 'catmull+rcas0.4')!.rgba!, 'base64')
  const eas = Buffer.from(results.find(x => x.name === 'easu+rcas0.4')!.rgba!, 'base64')
  const rgb = new Uint8Array(w * 3 * h * 2 * 3)
  const row = w * 3 * 3
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 3; c++) {
        const from       = ((h - 1 - y) * w + x) * 4 + c
        const top        = y * row + x * 3 + c
        const low        = (y + h) * row + x * 3 + c
        rgb[top]         = ref[from]
        rgb[top + w * 3] = cat[from]
        rgb[top + w * 6] = eas[from]
        rgb[low + w * 3] = Math.min(255, Math.abs(cat[from] - ref[from]) * 4)
        rgb[low + w * 6] = Math.min(255, Math.abs(eas[from] - ref[from]) * 4)
      }
  return encodePng(w * 3, h * 2, rgb)
}
