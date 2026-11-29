import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { num, str } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { instants, slugOf } from '../journey'
import { withSession } from '../session'

/** A PNG per instant in a folder: the canvas at each --step from --from to --to. */
export const film: Command = {
  name:    'film',
  summary: 'a PNG per instant, from --from to --to by --step',
  usage:   'wjh film <slug> [--from=0] [--to=from+10] [--step=1] [--out=/tmp/<slug>-film]',
  run,
}

async function run (cli: Cli): Promise<void> {
  const slug     = slugOf(cli.args[0])
  const { opts } = cli
  const from     = num(opts.from, 0)
  const to       = num(opts.to, from + 10)
  const step     = num(opts.step, 1)
  const dir      = str(opts.out) ?? `/tmp/${slug}-film`
  await mkdir(dir, { recursive: true })

  await withSession(opts, async ({ page, seek }) => {
    for (const t of instants(from, to, step)) {
      const dbg  = await seek(slug, t)
      const name = `${String(t.toFixed(2)).padStart(8, '0')}.png`
      await page.locator('canvas').screenshot({ path: path.join(dir, name) })
      console.log(`  t=${t.toFixed(2)}  ${dbg.label}`)
    }
    console.log(`-> ${dir}`)
  })
}
