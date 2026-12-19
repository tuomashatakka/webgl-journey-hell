import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { inflateSync } from 'node:zlib'
import { CONFIG } from '𐕣/config/config'
import { str, UsageError } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { slugOf } from '../journey'
import { ROOT } from '../paths'

/**
 * Which time ranges of a journey changed between two archived films. Each
 * archive folder holds the plates of every film (`<slug>.plates.json`); the two
 * newest folders are compared frame by frame at their shared instants, and each
 * run of changed frames is printed as the time range it covers.
 *
 * --since=<stamp> compares the newest folder with that one instead of the one
 * before it.
 */
export const filmDiff: Command = {
  name:    'film-diff',
  summary: 'the time ranges of a journey that changed between two archived films',
  usage:   'wjh film-diff <slug> [--since=<yyyymmdd><noon|eve>]',
  run,
}

interface Plates {
  size:   number
  every:  number
  frames: { t: number, plate: string }[]
}

/** A frame of the newer film against the older one at the same instant. */
type Status = 'same' | 'changed' | 'added' | 'removed'

interface Mark {
  t:     number
  state: Status
  diff:  number
}

/** A run of frames in one state, from its first instant to its last. */
interface Range {
  state: Status
  from:  number
  to:    number
  marks: Mark[]
}

async function run (cli: Cli): Promise<void> {
  const slug  = slugOf(cli.args[0])
  const root  = path.join(ROOT, CONFIG.tools.gifs.dir)
  const found = await archivesWith(root, slug)
  if (found.length < 2)
    throw new UsageError(`${found.length} archive(s) hold ${slug}.plates.json: two are needed to compare`)

  const since = str(cli.opts.since)
  let older: string
  let newer: string
  if (since) {
    if (!found.includes(since))
      throw new UsageError(`no archive ${since} holds ${slug}.plates.json (have: ${found.join(', ')})`)
    older = since
    newer = found.at(-1)!
  }
  else {
    older = found.at(-2)!
    newer = found.at(-1)!
  }

  const before = await load(root, older, slug)
  const after  = await load(root, newer, slug)
  const marks  = compare(before, after)
  const ranges = group(marks)

  console.log(`${slug}: ${older} -> ${newer}  (plates every ${after.every} s, ${CONFIG.tools.filmDiff.threshold} grey levels)`)
  if (!ranges.length) {
    console.log(`  identical: ${marks.length} frames`)
    return
  }
  for (const r of ranges) {
    const what  = r.state === 'changed' ? 'changed' : r.state === 'added' ? `only in ${newer}` : `only in ${older}`
    const worst = r.state === 'changed' ? `, worst mean difference ${Math.max(...r.marks.map(m => m.diff)).toFixed(1)}` : ''
    console.log(`  ${what.padEnd(28)} t=${r.from.toFixed(1)} .. ${r.to.toFixed(1)} s  (${r.marks.length} frames${worst})`)
  }
}

/** The archive folders that hold this journey's plates, oldest first. */
async function archivesWith (root: string, slug: string): Promise<string[]> {
  const folders = (await readdir(root, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && stampKey(entry.name) !== null)
    .map(entry => entry.name)
    .filter(name => existsSync(path.join(root, name, `${slug}.plates.json`)))
  return folders.sort((a, b) => stampKey(a)! - stampKey(b)!)
}

/** <yyyymmdd><noon|eve> as a sortable number: noon before eve on the same day. */
function stampKey (name: string): number | null {
  const m = (/^(\d{8})(noon|eve)$/).exec(name)
  return m ? Number(m[1]) * 2 + (m[2] === 'eve' ? 1 : 0) : null
}

async function load (root: string, stamp: string, slug: string): Promise<Plates> {
  return JSON.parse(await readFile(path.join(root, stamp, `${slug}.plates.json`), 'utf8')) as Plates
}

/**
 * Frames are matched on their instant: both films sample the same grid of
 * `every` seconds, so an instant in one is an instant in the other, and a frame
 * one film has and the other does not is a range added or removed.
 */
function compare (before: Plates, after: Plates): Mark[] {
  const old           = new Map(before.frames.map(f => [ f.t.toFixed(3), f ]))
  const seen          = new Set<string>()
  const marks: Mark[] = []
  for (const f of after.frames) {
    const key = f.t.toFixed(3)
    seen.add(key)

    const prev = old.get(key)
    if (!prev) {
      marks.push({ t: f.t, state: 'added', diff: 0 })
      continue
    }

    const diff = meanDifference(prev.plate, f.plate, after.size)
    marks.push({ t: f.t, state: diff > CONFIG.tools.filmDiff.threshold ? 'changed' : 'same', diff })
  }
  for (const f of before.frames)
    if (!seen.has(f.t.toFixed(3)))
      marks.push({ t: f.t, state: 'removed', diff: 0 })
  return marks.sort((a, b) => a.t - b.t)
}

function meanDifference (a: string, b: string, size: number): number {
  const x = inflateSync(Buffer.from(a, 'base64'))
  const y = inflateSync(Buffer.from(b, 'base64'))
  let acc   = 0
  for (let i = 0; i < size * size; i++)
    acc += Math.abs(x[i] - y[i])
  return acc / (size * size)
}

/** Consecutive frames in the same non-same state, as the ranges they cover. */
function group (marks: Mark[]): Range[] {
  const out: Range[] = []
  let open           = false
  for (const m of marks) {
    // An unchanged frame closes the range before it: two changed runs with a
    // same frame between them are two ranges.
    if (m.state === 'same') {
      open = false
      continue
    }

    const last = out.at(-1)
    if (open && last && last.state === m.state) {
      last.to = m.t
      last.marks.push(m)
    }
    else
      out.push({ state: m.state, from: m.t, to: m.t, marks: [ m ]})
    open = true
  }
  return out
}
