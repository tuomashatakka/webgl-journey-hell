import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { CONFIG } from '𐕣/config/config'
import { flag, num } from '../args'
import type { Cli, Opts } from '../args'
import type { Command } from '../command'
import { instants, slugOf } from '../journey'
import { ROOT } from '../paths'
import { probeEvals } from '../evals'
import { pixelStats } from '../pixels'
import { withSession } from '../session'
import type { Debug } from '../session'

/**
 * Mean luminance, dark and blown-out fractions, and each uniform per instant.
 * With --check it compares against the committed baseline and exits 1 on any
 * change; --update rewrites the baseline. With --evals it counts scene
 * evaluations per pixel instead (tools/wjh/evals.ts).
 */
export const probe: Command = {
  name:    'probe',
  summary: 'luminance, dark and blown fractions and uniforms per instant',
  usage:   'wjh probe <slug> [--from= --to= --step=] [--json] [--check | --update] [--evals [--out=dir]]',
  run,
}

interface Row {
  t:        number
  label:    string
  mean:     number
  dark:     number
  blown:    number
  uniforms: Debug['uniforms']
}

async function run (cli: Cli): Promise<void> {
  const slug     = slugOf(cli.args[0])
  const { opts } = cli
  if (flag(opts.evals, false))
    return probeEvals(slug, opts)

  const baseline = flag(opts.check, false) || flag(opts.update, false)
  const range    = baseline ? CONFIG.tools.probe : { from: 0, to: 60, step: 2 }
  const from     = num(opts.from, range.from)
  const to       = num(opts.to, range.to)
  const step     = num(opts.step, range.step)

  const rows: Row[] = []
  await withSession(opts, async ({ page, seek }) => {
    for (const t of instants(from, to, step)) {
      const dbg = await seek(slug, t)
      const st  = await page.evaluate(pixelStats, CONFIG.tools.plates.size)
      rows.push({ t:        +t.toFixed(2),
        label:    dbg.label,
        mean:     +st.mean.toFixed(1),
        dark:     +st.dark.toFixed(3),
        blown:    +st.blown.toFixed(4),
        uniforms: dbg.uniforms })
    }
  })

  if (baseline)
    return probeBaseline(slug, rows, opts)
  if (flag(opts.json, false)) {
    console.log(JSON.stringify(rows, null, 2))
    return
  }
  console.log('    t  label                    mean   dark  blown')
  for (const r of rows)
    console.log(`${String(r.t).padStart(5)}  ${r.label.padEnd(22)} ${String(r.mean).padStart(6)} ` +
                `${String(r.dark).padStart(6)} ${String(r.blown).padStart(6)}`)
}

/**
 * The committed baseline: `--update` rewrites it, `--check` prints each row
 * that moved (which statistics, which uniforms, the label) and exits 1. A
 * refactor is a run with nothing printed. Compare like with like: the
 * baselines are SwiftShader's, taken under --bare.
 */
async function probeBaseline (slug: string, rows: Row[], opts: Opts): Promise<void> {
  const file = path.join(ROOT, 'baselines', 'probe', `${slug}.json`)
  if (flag(opts.update, false)) {
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, `${JSON.stringify(rows, null, 2)}\n`)
    console.log(`${slug}: ${rows.length} rows -> baselines/probe/${slug}.json`)
    return
  }

  const was   = JSON.parse(await readFile(file, 'utf8')) as Row[]
  let changed = 0
  for (const row of rows) {
    const old = was.find(r => r.t === row.t)
    const why = probeDiff(old, row)
    if (!why.length)
      continue
    changed += 1
    console.log(`  t=${String(row.t).padStart(6)}  ${why.join('  ')}`)
  }
  console.log(changed ? `${slug}: ${changed} of ${rows.length} rows changed` : `${slug}: all ${rows.length} rows identical`)
  process.exitCode = changed ? 1 : process.exitCode
}

function probeDiff (old: Row | undefined, row: Row): string[] {
  if (!old)
    return [ 'not in the baseline' ]

  const why: string[] = []
  if (old.label !== row.label)
    why.push(`label "${old.label}" -> "${row.label}"`)
  for (const k of [ 'mean', 'dark', 'blown' ] as const)
    if (old[k] !== row[k])
      why.push(`${k} ${old[k]} -> ${row[k]}`)

  const keys  = [ ...new Set([ ...Object.keys(old.uniforms ?? {}), ...Object.keys(row.uniforms ?? {}) ]) ]
  const moved = keys.filter(k => JSON.stringify(old.uniforms?.[k]) !== JSON.stringify(row.uniforms?.[k]))
  if (moved.length)
    why.push(`uniforms ${moved.join(',')}`)
  if (!why.length && JSON.stringify(Object.keys(old.uniforms ?? {})) !== JSON.stringify(Object.keys(row.uniforms ?? {})))
    why.push('uniform order')
  return why
}
