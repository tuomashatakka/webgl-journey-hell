import { num } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { slugOf } from '../journey'
import { uvStats } from '../pixels'
import { withSession } from '../session'

/**
 * Texture-space sanity, for when the image is stable but looks wrong: tiles
 * stretched into streaks because a surface picked the wrong projection axis.
 */
export const uv: Command = {
  name:    'uv',
  summary: 'horizontal against vertical detail, for images that are stable but wrong',
  usage:   'wjh uv <slug> [--t=30]',
  run,
}

async function run (cli: Cli): Promise<void> {
  const slug     = slugOf(cli.args[0])
  const { opts } = cli
  const t        = num(opts.t, 0)
  await withSession(opts, async ({ page, seek }) => {
    const dbg = await seek(slug, t)
    const st  = await page.evaluate(uvStats)
    console.log(`t=${t}  ${dbg.label}`)
    console.log(`  horizontal detail ${st.hDetail.toFixed(2)}`)
    console.log(`  vertical detail   ${st.vDetail.toFixed(2)}`)
    console.log(`  h/v ratio         ${st.ratio.toFixed(2)}   (far from 1.0 = smeared on one axis)`)
  })
}
