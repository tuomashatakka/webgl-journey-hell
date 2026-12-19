import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { CONFIG } from '𐕣/config/config'
import { startPerfLab } from '../../harness/perf/server'
import { flag, num, str, UsageError } from '../args'
import type { Cli } from '../args'
import { launch } from '../browser'
import type { GlMode } from '../browser'
import type { Command } from '../command'

/**
 * The perf lab: every journey at every section's instant, timed on the device
 * that opens the page. Default: serve it, on the LAN with --lan, and print the
 * addresses. --auto: open it headless here, write the JSON, exit (the proof run).
 */
export const perfLab: Command = {
  name:    'perf-lab',
  summary: 'the perf lab page (tools/harness/perf): timings per journey and section',
  usage:   'wjh perf-lab [--lan] [--port=4175]  |  wjh perf-lab --auto --out=<file.json> [--journeys=a,b] [--sizes=640x360] [--gl=swiftshader]',
  run,
}

async function run (cli: Cli): Promise<void> {
  const { opts } = cli
  const port     = num(opts.port, CONFIG.tools.perf.port)
  const auto     = flag(opts.auto, false)
  const lab      = await startPerfLab({ port, lan: flag(opts.lan, false) })

  const query = new URLSearchParams()
  if (str(opts.journeys))
    query.set('journeys', str(opts.journeys)!)
  if (str(opts.sizes))
    query.set('sizes', str(opts.sizes)!)

  if (!auto) {
    console.log('perf lab, open on the device to time (the page measures the device it runs on):')
    for (const address of lab.addresses)
      console.log(`  ${address}/__perf`)
    console.log('ctrl-c to stop')
    await new Promise<void>(resolve => process.once('SIGINT', () => lab.close().then(resolve, resolve)))
    return
  }

  try {
    const out = str(opts.out)
    if (!out)
      throw new UsageError('--auto needs --out=<file.json>')

    const gl      = str(opts.gl)
    const session = await launch({ gl: gl === 'gpu' || gl === 'swiftshader' ? gl as GlMode : undefined })
    try {
      const page = await session.newPage()
      page.on('pageerror', e => console.error(`  [pageerror] ${e.message}`))
      query.set('auto', '1')
      await page.goto(`${lab.url}/__perf?${query}`, { waitUntil: 'load' })
      await page.waitForFunction(() => (window as unknown as { __wjhPerfDone?: boolean }).__wjhPerfDone === true, null, { timeout: num(opts.timeout, 1_800_000) })

      const result = await page.evaluate(() => (window as unknown as { __wjhPerfResult: unknown }).__wjhPerfResult)
      await mkdir(path.dirname(path.resolve(out)), { recursive: true })
      await writeFile(out, `${JSON.stringify(result, null, 2)}\n`)
      console.log(`wrote ${out}`)
    }
    finally {
      await session.close()
    }
  }
  finally {
    await lab.close()
  }
}
