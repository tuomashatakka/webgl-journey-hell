import { num } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { slugOf } from '../journey'
import { withSession } from '../session'

/**
 * Frames per second at held instants. The journey caps itself at 60, so pass
 * --w/--h above the default to measure what the shader costs. loop=1 makes the
 * bare harness redraw the held frame on every tick; without it the count is the
 * display's rate, whatever the shader costs.
 */
export const fps: Command = {
  name:    'fps',
  summary: 'frames per second at held instants',
  usage:   'wjh fps <slug> [--at=11,24,48] [--ms=2000] [--w= --h=]',
  run,
}

async function run (cli: Cli): Promise<void> {
  const slug     = slugOf(cli.args[0])
  const { opts } = cli
  const ms       = num(opts.ms, 2000)
  const at       = String(opts.at ?? '0').split(',')
    .map(Number)

  await withSession(opts, async ({ page, seek }) => {
    for (const t of at) {
      const dbg  = await seek(slug, t, opts, { loop: '1' })
      const rate = await page.evaluate(countFrames, ms)
      console.log(`t=${String(t).padStart(5)}  ${dbg.label.padEnd(22)} ${rate.toFixed(1)} fps  ${dbg.width}x${dbg.height}`)
    }
  })
}

/** Runs in the page: animation frames over `ms`, as a rate per second. */
function countFrames (ms: number): Promise<number> {
  return new Promise(resolve => {
    let n = 0
    const t0   = performance.now()
    const loop = () => {
      n++

      const el = performance.now() - t0
      if (el < ms)
        requestAnimationFrame(loop)
      else
        resolve(n / (el / 1000))
    }
    requestAnimationFrame(loop)
  })
}
