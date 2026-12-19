import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { collect } from '../../glslang'
import { num, str } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { slugOf } from '../journey'
import { withSession } from '../session'

/**
 * Compile check. Loads one instant and reports every console error the page
 * raised while building its programs: a shader that fails to compile still
 * leaves a black frame, so pixels alone cannot tell you. Exits 1 on any error,
 * so it can gate a commit. `wjh glsl previews` compiles every preview shader.
 */
export const glsl: Command = {
  name:    'glsl',
  summary: 'every shader error raised while building a journey (exit 1 on any)',
  usage:   'wjh glsl <slug|previews> [--tier=0] [--dev]  |  wjh glsl dump [--out=/tmp/wjh-glsl]',
  run,
}

async function run (cli: Cli): Promise<void> {
  if (cli.args[0] === 'dump')
    return dump(str(cli.opts.out) ?? '/tmp/wjh-glsl')

  const slug             = slugOf(cli.args[0])
  const { opts }         = cli
  const errors: string[] = []

  await withSession(opts, async ({ page, seek }) => {
    page.on('console', m => {
      if (m.type() === 'error')
        errors.push(m.text())
    })

    const dbg     = await seek(slug, num(opts.t, 0), { ...opts, w: '64', h: '40' })
    const harness = await page.evaluate(() => (window as unknown as { __harnessErrors?: string[] }).__harnessErrors ?? [])
    const all     = [ ...new Set([ ...errors, ...harness ]) ]
    if (all.length) {
      console.log(`${slug}: ${all.length} error(s)`)
      process.exitCode = 1
    }
    else
      console.log(`${slug}: ok  (${dbg.label})`)
  })
}

/**
 * Every program the tools validate (`tools/glslang.ts`: the full and lite ladders, the
 * previews, the effect and film passes, each flag variant, the hollow orchard's stage
 * pairs), assembled as the GPU would be given it, one file each:
 * `<dir>/<journey slug or package>/<build>.<vert|frag>.glsl`. No browser: it is the text
 * the glslang job and the shader digest read, to diff by hand or hand to another compiler.
 */
async function dump (dir: string): Promise<void> {
  const { jobs } = await collect()
  const seen     = new Set<string>()
  for (const job of jobs) {
    const owner = job.hint.match(/^src\/(?:journeys|packages)\/([^/]+)\//)?.[1] ?? 'other'
    const name  = `${job.label.replace(/^src\/(?:journeys|packages)\/[^/]+\//, '').replace(/[^\w.+-]+/g, '_')}.${job.stage}.glsl`
    const file  = path.join(dir, owner, name)
    if (seen.has(file))
      throw new Error(`two builds dump to ${file}`)
    seen.add(file)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, job.text)
  }
  console.log(`${jobs.length} builds -> ${dir}`)
}
