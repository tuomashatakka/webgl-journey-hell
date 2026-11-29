import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { flag, num, str } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { slugOf } from '../journey'
import { withSession } from '../session'

/** One frame, as a PNG: the canvas alone, or the page with --full (the DOM overlays too). */
export const shot: Command = {
  name:    'shot',
  summary: 'one frame at --t, as a PNG',
  usage:   'wjh shot <slug> [--t=30] [--out=/tmp/a.png] [--full] [--w= --h=] [--hud=1]',
  run,
}

async function run (cli: Cli): Promise<void> {
  const slug     = slugOf(cli.args[0])
  const { opts } = cli
  const t        = num(opts.t, 0)
  await withSession(opts, async ({ page, seek }) => {
    const dbg = await seek(slug, t)
    const out = str(opts.out) ?? `/tmp/${slug}-${t}.png`
    await mkdir(path.dirname(out), { recursive: true })
    await (flag(opts.full, false) ? page : page.locator('canvas')).screenshot({ path: out })
    console.log(`t=${t}  ${dbg.label}  ${dbg.width}x${dbg.height}  -> ${out}`)
  })
}
