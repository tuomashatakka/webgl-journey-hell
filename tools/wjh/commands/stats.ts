import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { flag } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { ROOT } from '../paths'
import { shaderPrograms } from '../../programs'
import type { Program } from '../../programs'

/**
 * Per shader program: its size, its loops, and how many times it calls the
 * journey's map function (`map(`, `mapScene(`, `mapTrack(`). A program with a map
 * definition is a raymarcher. The numbers go to perf/shader-stats.json; --check
 * holds them to perf/budgets.json and exits 1 on a breach. CI runs it
 * informationally for now.
 */
export const stats: Command = {
  name:    'stats',
  summary: 'shader size, loops and map call sites per program (--check: perf/budgets.json)',
  usage:   'wjh stats [--check]',
  run,
}

const MAP_CALL = /\b(?:map|mapScene|mapTrack)\s*\(/g
const MAP_DEF  = /\b(?:float|vec[234]|void|int|bool)\s+(?:map|mapScene|mapTrack)\s*\(/g
const LOOP     = /\b(?:for|while)\s*\(/g

const PERF         = path.join(ROOT, 'perf')
const SHADER_STATS = path.join(PERF, 'shader-stats.json')
const BUDGETS      = path.join(PERF, 'budgets.json')

interface Row {
  id:           string
  journey:      string | null
  bytes:        number
  lines:        number
  loops:        number
  mapCallSites: number
  raymarch:     boolean
}

interface Budgets {
  raymarch: {

    /** A raymarch program with more map call sites than this needs a lite build in its journey. */
    mapCallSitesWithoutLiteBuild: number
  }
}

async function run (cli: Cli): Promise<void> {
  const programs = await shaderPrograms()
  const rows     = programs.map(measure)
  const lite     = await liteBuilds(rows)

  await mkdir(PERF, { recursive: true })
  await writeFile(SHADER_STATS, `${JSON.stringify({ journeys: Object.fromEntries(lite), programs: rows }, null, 2)}\n`)

  const width = Math.max(...rows.map(r => r.id.length))
  console.log(`${'bytes'.padStart(7)} ${'lines'.padStart(6)} ${'loops'.padStart(5)} ${'map()'.padStart(6)}  ${'program'.padEnd(width)}`)
  for (const r of rows)
    console.log(`${String(r.bytes).padStart(7)} ${String(r.lines).padStart(6)} ${String(r.loops).padStart(5)} ${String(r.mapCallSites).padStart(6)}  ${r.id.padEnd(width)}${r.raymarch ? '  raymarch' : ''}`)
  console.log(`\n${rows.length} programs, ${rows.filter(r => r.raymarch).length} raymarchers -> perf/shader-stats.json`)

  if (!flag(cli.opts.check, false))
    return

  const breaches = await check(rows, lite)
  for (const b of breaches)
    console.log(`budget: ${b}`)
  console.log(breaches.length ? `${breaches.length} budget breach(es) (perf/budgets.json)` : 'within perf/budgets.json')
  process.exitCode = breaches.length ? 1 : process.exitCode
}

function measure (program: Program): Row {
  const { src, id } = program
  const defs        = src.match(MAP_DEF)?.length ?? 0
  const calls       = (src.match(MAP_CALL)?.length ?? 0) - defs
  return {
    id,
    journey:      (/^src\/journeys\/([^/]+)\//).exec(id)?.[1] ?? null,
    bytes:        Buffer.byteLength(src),
    lines:        src.split('\n').length,
    loops:        src.match(LOOP)?.length ?? 0,
    mapCallSites: calls,
    raymarch:     defs > 0,
  }
}

/**
 * Whether each journey defines a lite build: any source file under its folder
 * that names one (LITE, fsSceneLite, a lite ladder). A journey with none is held
 * to the strict budget.
 */
async function liteBuilds (rows: Row[]): Promise<Map<string, boolean>> {
  const out = new Map<string, boolean>()
  for (const slug of new Set(rows.map(r => r.journey).filter((j): j is string => j !== null)))
    out.set(slug, await mentionsLite(path.join(ROOT, 'src/journeys', slug)))
  return out
}

async function mentionsLite (dir: string): Promise<boolean> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (await mentionsLite(full))
        return true
    }
    else if ((/\.ts$/).test(entry.name) && (/lite/i).test(await readFile(full, 'utf8')))
      return true
  }
  return false
}

async function check (rows: Row[], lite: Map<string, boolean>): Promise<string[]> {
  const budgets = JSON.parse(await readFile(BUDGETS, 'utf8')) as Budgets
  const limit   = budgets.raymarch.mapCallSitesWithoutLiteBuild
  return rows
    .filter(r => r.raymarch && r.journey !== null && r.mapCallSites > limit && !lite.get(r.journey))
    .map(r => `${r.id}: ${r.mapCallSites} map() call sites, more than ${limit}, and ${r.journey} defines no lite build`)
}
