import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { flag, num, str } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { slugOf } from '../journey'
import { encodePng } from '../png'
import { withSession } from '../session'

/**
 * The governor moving the picture's size, as the pipeline takes it (docs/pipeline.md,
 * "One allocation"): the frame at --t is drawn at each of --scales into targets
 * allocated once at the display's size. For each, the GL calls that allocate
 * storage are counted (there must be none), and the picture upscaled to the
 * canvas is compared with the one a pipeline allocated at exactly that size draws
 * (the same, but for the rounding of a uv scaled into a larger texture: a few
 * texels a frame a few levels off where a hard edge meets the sharpen;
 * a picture that fills the whole target is the same bytes).
 * Exits 1 on either. With --checker each scale is a short live sequence drawn as
 * a checkerboard (a raymarch that has the rung), the last frame compared. Each is saved as kept | reference |
 * difference (x8).
 */
export const scale: Command = {
  name:    'scale',
  summary: 'moving the render scale: no reallocation, the same picture as a fresh allocation',
  usage:   'wjh scale <slug> [--t=40] [--scales=1,0.75,0.5,0.62,0.9,0.35,1] [--checker] [--w= --h=] [--out=/tmp/<slug>-scale]',
  run,
}

/**
 * The most a byte may differ from a fresh allocation's, and the mean over the frame, past which the
 * picture is not the same. The rounding of a uv scaled into a larger texture moves a few isolated
 * texels by a few levels where a hard edge meets the output pass's sharpen (the scenic route's
 * 0.62: 14, five bytes; skybridges' 0.75: 4), so the largest step is 16; the mean is the strict
 * 0.01 it was before the EASU pass, which a whole-frame fault (a multisample resolve, a stale
 * rectangle) cannot pass.
 */
const MAX_DIFF = 16
const MAX_MAE  = 0.01

interface Step {
  scale:     number
  width:     number
  height:    number
  allocs:    Record<string, number>
  maxDiff:   number
  mae:       number
  outliers:  number
  kept:      string
  reference: string
}

/** What the harness answers (tools/harness/scale.ts). */
interface Report {
  label:  string
  width:  number
  height: number
  steps:  Step[]
}

async function run (cli: Cli): Promise<void> {
  const slug     = slugOf(cli.args[0])
  const { opts } = cli
  const t        = num(opts.t, 40)
  const live     = flag(opts.checker, false)
  const dir      = str(opts.out) ?? `/tmp/${slug}-scale`
  const scales   = String(opts.scales ?? '1,0.75,0.5,0.62,0.9,0.35,1').split(',')
    .map(Number)
  await mkdir(dir, { recursive: true })

  let bad = 0
  await withSession(opts, async ({ page, seek }) => {
    await seek(slug, t, opts, live ? { checker: '1' } : {})

    const report = await page.evaluate(([ time, list, on ]) => (window as unknown as { __harnessScale: (a: number, b: number[], c: boolean) => Promise<Report> }).__harnessScale(time as number, list as number[], on as boolean), [ t, scales, live ])
    console.log(`${slug} t=${t} ${report.label}  display ${report.width}x${report.height}`)
    for (const s of report.steps) {
      const allocs = Object.entries(s.allocs).map(([ k, n ]) => `${k} ${n}`)
        .join(', ')
      const fail   = allocs !== '' || s.maxDiff > (s.scale === 1 ? 0 : MAX_DIFF) || s.mae > MAX_MAE
      bad         += fail ? 1 : 0

      const file   = path.join(dir, `${slug}-${String(s.scale).replace('.', '_')}.png`)
      await writeFile(file, sideBySide(s, report.width, report.height))
      console.log(`  scale ${String(s.scale).padEnd(5)} ${s.width}x${s.height}  allocations: ${allocs || 'none'}  vs fresh: max ${s.maxDiff} mean ${s.mae.toFixed(4)} over 3: ${(s.outliers * 100).toFixed(3)}%  ${fail ? 'FAIL' : 'ok'}  ${file}`)
    }
  })
  if (bad)
    process.exitCode = 1
}

/** Kept | reference | |difference| x8, as a PNG; the page's rows run bottom first. */
function sideBySide (s: Step, w: number, h: number): Buffer {
  const kept = Buffer.from(s.kept, 'base64')
  const ref  = Buffer.from(s.reference, 'base64')
  const rgb  = new Uint8Array(w * 3 * h * 3)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 3; c++) {
        const from      = ((h - 1 - y) * w + x) * 4 + c
        const to        = (y * w * 3 + x) * 3 + c
        rgb[to]         = kept[from]
        rgb[to + w * 3] = ref[from]
        rgb[to + w * 6] = Math.min(255, Math.abs(kept[from] - ref[from]) * 8)
      }
  return encodePng(w * 3, h, rgb)
}
