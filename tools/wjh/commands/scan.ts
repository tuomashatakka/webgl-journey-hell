import { writeFile } from 'node:fs/promises'
import { CONFIG } from '𐕣/config/config'
import { num, str } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { instants, slugOf } from '../journey'
import { pixelStats } from '../pixels'
import { withSession } from '../session'

/**
 * Walk time finely and report where the image jumps. The delta is the mean
 * absolute difference between successive plates per second of step, so it reads
 * as "change per second" across --step values. Camera motion gives a broad,
 * roughly constant baseline; a discontinuity is a spike several times it.
 */
export const scan: Command = {
  name:    'scan',
  summary: 'where the image jumps between neighbouring instants',
  usage:   'wjh scan <slug> [--from=0 --to=60 --step=0.25] [--top=15] [--json[=path]]',
  run,
}

interface Sample {
  t:     number
  label: string
  delta: number
  mean:  number
}

async function run (cli: Cli): Promise<void> {
  const slug     = slugOf(cli.args[0])
  const { opts } = cli
  const from     = num(opts.from, 0)
  const to       = num(opts.to, 60)
  const step     = num(opts.step, 0.25)
  const top      = num(opts.top, 15)

  const samples: Sample[] = []
  await withSession(opts, async ({ page, seek }) => {
    let prev: number[] | null = null
    for (const t of instants(from, to, step)) {
      const dbg = await seek(slug, t)
      const st  = await page.evaluate(pixelStats, CONFIG.tools.plates.size)

      let delta = 0
      if (prev) {
        let acc = 0
        for (let i = 0; i < st.plate.length; i++)
          acc += Math.abs(st.plate[i] - prev[i])
        delta = acc / st.plate.length / step
      }
      samples.push({ t: +t.toFixed(3), label: dbg.label, delta: +delta.toFixed(2), mean: +st.mean.toFixed(1) })
      prev = st.plate
    }
  })

  const deltas = samples.slice(1).map(s => s.delta)
    .sort((a, b) => a - b)
  const median = deltas[Math.floor(deltas.length / 2)] || 0

  console.log(`baseline (median) delta/s: ${median.toFixed(2)}`)
  console.log(`\nworst ${top} discontinuities:`)
  console.log('       t  label                   delta/s  xBaseline')
  for (const s of [ ...samples.slice(1) ].sort((a, b) => b.delta - a.delta).slice(0, top))
    console.log(`${String(s.t).padStart(8)}  ${s.label.padEnd(22)} ${String(s.delta).padStart(8)}` +
                `  ${(s.delta / (median || 1)).toFixed(1)}x`)

  const json = str(opts.json) ?? (opts.json ? '/tmp/scan.json' : undefined)
  if (json)
    await writeFile(json, JSON.stringify(samples, null, 2))
}
