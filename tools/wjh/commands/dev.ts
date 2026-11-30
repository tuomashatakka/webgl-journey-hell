import { CONFIG } from '𑁦/config/config'
import { startDevHarness } from '../../harness/dev/server'
import { num } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { slugOf } from '../journey'

/** The dev harness: watch src/, rebuild, hot-swap the renderer in the same context, and a DOM panel. */
export const dev: Command = {
  name:    'dev',
  summary: 'the harness in dev mode: watch src/, hot-swap, a panel (tools/harness/dev)',
  usage:   'wjh dev [slug] [--port=4174]',
  run,
}

async function run (cli: Cli): Promise<void> {
  const slug    = cli.args[0] === undefined ? undefined : slugOf(cli.args[0])
  const harness = await startDevHarness({ port: num(cli.opts.port, CONFIG.tools.devPort) })
  console.log(`dev harness: ${harness.url}${slug ? `/dev/${slug}` : '/'}`)
  console.log('watching src/ and tools/harness/; ctrl-c to stop')

  await new Promise<void>(resolve => {
    process.once('SIGINT', () => {
      harness.close().then(resolve, resolve)
    })
  })
}
