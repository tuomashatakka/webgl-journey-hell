import { writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { UsageError, flag, num, str } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { CONFIG } from '𑁦/config/config'
import { analyse, judge, kindOf, walk } from '𑁦/journey/continuity'
import type { Channel } from '𑁦/journey/continuity'
import type { JourneyDefinition } from '𑁦/journey/definition'
import type { JourneyMarks } from '𑁦/journey/types'
import { JOURNEYS, journeyMeta } from '✦/journeys/catalog'
import { loadJourney } from '✦/journeys/load'
import { renderPage } from '../sweep-page'
import type { PageBand, PageRow } from '../sweep-page'

/**
 * A journey's uniforms and marks over time, stepped headless: no browser, the
 * simulation alone (the way the continuity test walks it). Every channel is
 * judged by the shared rule in src/packages/journey/continuity, against the
 * kind its definition declares; the marks (section, lap, progress, signal, the
 * ending) are plotted beside them as 'info', not judged. The HTML page is one
 * row per channel with the section bands behind it and the jumps in red.
 *
 * --from/--to bound the window that is plotted and analysed; the simulation is
 * always walked from zero, since that is the only way to reach an instant.
 */
export const sweep: Command = {
  name:    'sweep',
  summary: 'a journey\'s uniforms and marks over time, with continuity verdicts (HTML, --json)',
  usage:   'wjh sweep <slug> [--from=0] [--to=300] [--dt=1/60] [--out=path] [--json]',
  run,
}

interface Summary {
  slug:     string
  from:     number
  to:       number
  dt:       number
  steps:    number
  walkMs:   number
  html:     string
  jumps:    number
  channels: {
    label:     string
    group:     'uniform' | 'mark'
    kind:      string | null
    verdict:   string
    min:       number
    max:       number
    ratio:     number | null
    worstStep: number | null
    worstT:    number | null
  }[]
}

async function run (cli: Cli): Promise<void> {
  const slug = cli.args[0]
  if (!slug || !journeyMeta(slug))
    throw new UsageError(`unknown journey ${JSON.stringify(slug ?? '')}; one of: ${JOURNEYS.map(j => j.slug).join(', ')}`)

  const from = num(cli.opts.from, 0)
  const to   = num(cli.opts.to, CONFIG.tools.continuity.seconds)
  const dt   = dtOf(str(cli.opts.dt))
  if (!(from >= 0 && to > from))
    throw new UsageError('--to must be past --from, and --from not negative')

  const definition = await loadJourney(slug)
  if (!definition)
    throw new UsageError(`${slug} has no definition (src/journeys/load.ts)`)

  const marks: (JourneyMarks | null)[] = []
  const started                        = performance.now()
  const channels                       = walk(definition, to, dt, (_k, _t, m) => {
    marks.push(m)
  })
  const walkMs = performance.now() - started

  // The window: the samples at or after `from`. Sample k is the value at (k + 1) * dt.
  const k0              = Math.max(0, Math.ceil(from / dt) - 1)
  const rows: PageRow[] = channels.map(c => uniformRow(definition.continuity, c, k0, dt))
  rows.push(...markRows(marks, k0, dt))

  const loops   = loopTimes(marks, k0, dt)
  const bands   = sectionBands(marks, k0, dt)
  const signalT = signalStart(marks, k0, dt)
  const html    = str(cli.opts.out) ?? path.join(os.tmpdir(), `wjh-sweep-${slug}.html`)
  const steps   = marks.length
  const page    = renderPage({ slug, from, to, dt, steps, rows, bands, loops, signalT })
  await writeFile(html, page)

  const summary: Summary = {
    slug,
    from,
    to,
    dt,
    steps,
    walkMs:   Math.round(walkMs),
    html,
    jumps:    rows.filter(r => r.status === 'jump').length,
    channels: rows.map(r => ({
      label:     r.label,
      group:     r.status === 'info' ? 'mark' : 'uniform',
      kind:      r.kind,
      verdict:   r.status,
      min:       r.min,
      max:       r.max,
      ratio:     Number.isFinite(r.ratio) ? r.ratio : null,
      worstStep: r.worstT === null ? null : Math.round(r.worstT / dt) - 1,
      worstT:    r.worstT,
    })),
  }

  if (flag(cli.opts.json, false))
    console.log(JSON.stringify(summary, null, 2))
  else
    printSummary(summary)
}

function uniformRow (record: JourneyDefinition['continuity'], c: Channel, k0: number, dt: number): PageRow {
  const values = c.values.slice(k0)
  const a      = analyse(values)
  const kind   = kindOf(record, c.channel)
  const status = judge(kind, a.ratio)
  return {
    label:  c.label,
    status,
    kind,
    min:    a.min,
    max:    a.max,
    ratio:  a.ratio,
    worstT: a.ratio === 0 ? null : (k0 + a.at + 1) * dt,
    values,
  }
}

/** The marks as channels, so the structure reads beside the uniforms. Shown, not judged. */
function markRows (marks: (JourneyMarks | null)[], k0: number, dt: number): PageRow[] {
  if (marks.every(m => m === null))
    return []

  const pick                         = (f: (m: JourneyMarks) => number): number[] => marks.slice(k0).map(m => m ? f(m) : 0)
  const series: [string, number[]][] = [
    [ 'mark.section', pick(m => m.section) ],
    [ 'mark.loop', pick(m => m.loop) ],
    [ 'mark.progress', pick(m => m.progress) ],
    [ 'mark.signalAge', pick(m => m.signalAge ?? 0) ],
    [ 'mark.terminal', pick(m => m.terminal ? 1 : 0) ],
  ]
  return series.map(([ label, values ]) => {
    const a = analyse(values)
    return { label, status: 'info', kind: null, min: a.min, max: a.max, ratio: a.ratio, worstT: a.ratio === 0 ? null : (k0 + a.at + 1) * dt, values }
  })
}

/** Lap boundaries inside the window, in seconds: where the lap index changes. */
function loopTimes (marks: (JourneyMarks | null)[], k0: number, dt: number): number[] {
  const out: number[] = []
  for (let k = Math.max(k0, 1); k < marks.length; k++) {
    const [ before, here ] = [ marks[k - 1], marks[k] ]
    if (before && here && before.loop !== here.loop)
      out.push(k * dt)
  }
  return out
}

/** The first sample at which the signal has been lost (signalAge above zero), in seconds. */
function signalStart (marks: (JourneyMarks | null)[], k0: number, dt: number): number | null {
  for (let k = k0; k < marks.length; k++)
    if ((marks[k]?.signalAge ?? 0) > 0)
      return (k + 1) * dt
  return null
}

/** Runs of one (lap, section) pair across the window, for the bands. */
function sectionBands (marks: (JourneyMarks | null)[], k0: number, dt: number): PageBand[] {
  const out: PageBand[] = []
  let cur: PageBand | null = null
  for (let k = k0; k < marks.length; k++) {
    const m = marks[k]
    if (!m)
      continue
    if (cur && cur.section === m.section && cur.loop === m.loop) {
      cur.t1 = (k + 1) * dt
      continue
    }
    cur = { t0: k * dt, t1: (k + 1) * dt, section: m.section, loop: m.loop }
    out.push(cur)
  }
  return out
}

function dtOf (v: string | undefined): number {
  const fallback = CONFIG.tools.continuity.dt
  if (v === undefined)
    return fallback

  const [ a, b ] = v.split('/')
  const dt       = b === undefined ? Number(a) : Number(a) / Number(b)
  if (!(dt > 0 && Number.isFinite(dt)))
    throw new UsageError(`--dt=${v} is not a positive step (seconds, or a fraction such as 1/60)`)
  return dt
}

function printSummary (s: Summary): void {
  const judged = s.channels.filter(c => c.group === 'uniform').length
  console.log(`${s.slug}: ${s.to - s.from} s at dt ${s.dt.toFixed(5)}, ${s.steps} steps walked in ${s.walkMs} ms`)
  console.log(`  ${judged} uniform channels, ${s.channels.length - judged} marks, ${s.jumps} jump${s.jumps === 1 ? '' : 's'}`)
  for (const c of s.channels.filter(c => c.verdict === 'jump'))
    console.log(`  jump  ${c.label}: ${c.ratio?.toFixed(0)}x the median step, worst at ${c.worstT?.toFixed(2)} s`)
  console.log(`  ${s.html}`)
}
