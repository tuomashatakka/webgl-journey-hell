// glslangValidator on every shader the journeys compile, at the profile it is meant for
// (ES 1.00 or ES 3.00), so a lite, diagnostic, preview or stage-pair build that no page
// loads in CI still has to compile. A compile error is reported at the TypeScript line
// it came from.
//
//   bun run glslang          # every program and variant; exit 1 on any error
//
// What is checked:
//   - every program in tools/programs.ts (the full and lite ladders, the probe builds,
//     the previews, the effect and film passes), as it is, but for an effect's fragment
//     (a `.fragment` of an EffectSpec), which gets the prelude the pipeline compiles it
//     with (withEffectPrelude: `uSceneView` and the `texture` that reads through it);
//   - every flag a program tests with #ifdef, #ifndef or defined() but does not define,
//     one at a time: the diagnostic, probe and checkerboard builds the runtime makes by
//     withDefines (the feature is compiled in, not only the one build that ships it);
//   - the hollow orchard's stage pairs, one per pair the simulation can show (STAGE_A,
//     STAGE_B), on both of its builds.
// A source with no `precision` and no `#version` that is a fragment is a piece of a
// program (a chunk the assembler includes): it does not compile alone, so it is checked
// inside each program that contains it, and listed here as a piece.
//
// The mapping: the validator reports the line of the assembled text. program() does not
// keep where each line came from, so the line is matched back to the TypeScript source by
// its text: each line takes the next place, in order, that holds the same text (the module
// that exports the program first). A line the source does not hold (a define the assembler
// added, an interpolated value) is reported at the nearest line that is mapped.
//
// The validator is glslang (apt: glslang-tools; CI installs it); `GLSLANG` overrides the
// binary. Its version is printed with the summary.

import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { HOLLOW_ORCHARD_BUILDS, hollowOrchardVariants } from '../src/journeys/hollow-orchard/shader'
import { STAGE_COMPOST } from '../src/journeys/hollow-orchard/kinematics'
import { withEffectPrelude } from '../src/packages/journey/pipeline'
import { shaderPrograms } from './programs'


const ROOT    = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BINARY  = process.env.GLSLANG ?? 'glslangValidator'
const COMMENT = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g
const JOBS    = Math.max(2, os.cpus().length)

/** A line of the TypeScript source: the file, relative to the repository root, and its line from 1. */
interface Place {
  file: string;
  line: number;
}

/** A program to validate: the text as the GPU would be given it, and where it came from. */
export interface Job {
  label: string;
  hint:  string;
  text:  string;
  stage: 'vert' | 'frag';
}

/** A program as the validator gets it: its stage, and its text, with a version line when it has none (an ES 1.00 program). */
interface Assembled {
  text:  string;
  stage: 'vert' | 'frag';
}

/** A compile error at a line of the validated text. */
interface Diagnostic {
  line:    number;
  message: string;
}

/** Every line of the TypeScript source, by its trimmed text: the places a line of GLSL can come from. */
type SourceIndex = Map<string, Place[]>

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url))
  await main()

async function main (): Promise<void> {
  const started = performance.now()
  const version = await validatorVersion()
  if (!version) {
    console.log(`glslang: ${BINARY} is not installed (apt install glslang-tools; GLSLANG overrides the path)`)
    process.exitCode = 1
    return
  }

  const { jobs, pieces, flags, pairs } = await collect()
  const index                          = sourceIndex()
  const dir                            = mkdtempSync(path.join(os.tmpdir(), 'wjh-glslang-'))
  try {
    const results = await pool(jobs, job => validate(job, dir))
    let errors = 0
    results.forEach((diagnostics, i) => {
      const job   = jobs[i]
      const lines = placeLines(job.text, job.hint, index)
      for (const d of diagnostics) {
        errors += 1
        console.log(`${locate(lines, d.line, job.hint)}: ${d.message}  [${job.label}]`)
      }
    })

    const seconds = ((performance.now() - started) / 1000).toFixed(1)
    console.log(`glslang ${version}: ${jobs.length} builds (${jobs.length - flags - pairs} programs, ${flags} flag variants, ${pairs} stage pairs; ${pieces} pieces inside them), ${errors} errors, ${seconds} s`)
    process.exitCode = errors ? 1 : 0
  }
  finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** The text a program is validated as, and its stage (a vertex stage writes gl_Position). */
export function assemble (text: string): Assembled {
  const bare  = text.replace(COMMENT, c => c.replace(/[^\n]/g, ' '))
  const stage = (/\bgl_Position\s*=/).test(bare) ? 'vert' : 'frag'
  return { text: text.startsWith('#version') ? text : `#version 100\n${text}`, stage }
}

/** The programs and their variants, and how many of each. */
export async function collect (): Promise<{ jobs: Job[]; pieces: number; flags: number; pairs: number }> {
  const jobs: Job[] = []
  let pieces = 0
  let flags  = 0
  let pairs  = 0
  for (const { id, src } of await shaderPrograms()) {
    const hint            = id.split('#')[0]
    const bare            = src.replace(COMMENT, c => c.replace(/[^\n]/g, ' '))
    const { text, stage } = assemble((/\.fragment$/).test(id) ? withEffectPrelude(src) : src)
    if (stage === 'frag' && !(/\bprecision\s+\w+\s+(float|int)\b/).test(bare)) {
      pieces += 1
      continue
    }
    jobs.push({ label: id, hint, text, stage })

    const defined = new Set([ ...bare.matchAll(/#\s*define\s+(\w+)/g) ].map(m => m[1]))
    const tested  = new Set([ ...bare.matchAll(/#\s*ifn?def\s+(\w+)|defined\s*\(?\s*(\w+)\s*\)?/g) ].map(m => m[1] ?? m[2]))
    for (const flag of tested) {
      if (defined.has(flag))
        continue
      flags += 1
      jobs.push({ label: `${id} +${flag}`, hint, text: withDefine(text, flag), stage })
    }
  }

  HOLLOW_ORCHARD_BUILDS.forEach((build, b) => {
    for (let a = 1; a <= STAGE_COMPOST; a++) {
      const key = `${a}.${Math.min(a + 1, STAGE_COMPOST)}`
      pairs += 1

      const { text, stage } = assemble(hollowOrchardVariants.source(build, key))
      jobs.push({ label: `hollow-orchard STAGE_A ${key} of build ${b}`, hint: 'src/journeys/hollow-orchard/shader.ts', text, stage })
    }
  })
  return { jobs, pieces, flags, pairs }
}

/** A define with no value, after the #version line (the way withDefines adds one). */
function withDefine (text: string, name: string): string {
  const at = text.startsWith('#version') ? text.indexOf('\n') + 1 : 0
  return `${text.slice(0, at)}#define ${name}\n${text.slice(at)}`
}

/** Writes one job to the scratch directory and runs the validator on it. */
async function validate (job: Job, dir: string): Promise<Diagnostic[]> {
  const file = path.join(dir, `${Math.random().toString(36)
    .slice(2)}.${job.stage}`)
  writeFileSync(file, job.text)

  const out  = await run([ '-S', job.stage, file ])
  return parseDiagnostics(out.text, out.status)
}

/** The diagnostics glslangValidator printed, at the line of the validated text; a failure it did not report at a line comes back as line 0. */
export function parseDiagnostics (output: string, status: number): Diagnostic[] {
  const found: Diagnostic[] = []
  for (const raw of output.split('\n')) {
    const error = raw.match(/^ERROR: 0:(\d+): (.*)$/)
    if (error && !(/^'' : compilation terminated/).test(error[2]))
      found.push({ line: Number(error[1]), message: error[2].trim() || 'compilation error' })
    else if ((/Error:/).test(raw))
      found.push({ line: 0, message: raw.trim() })
  }
  if (!found.length && status !== 0)
    found.push({ line: 0, message: `${BINARY} exited ${status} without a diagnostic` })
  return found
}

/** The version the validator reports, or null when it is not installed. */
async function validatorVersion (): Promise<string | null> {
  const out  = await run([ '--version' ]).catch(() => null)
  const line = out?.text.split('\n').find(l => l.startsWith('Glslang Version:'))
  return line ? line.replace('Glslang Version:', '').trim() : null
}

function run (args: string[]): Promise<{ text: string; status: number }> {
  return new Promise((resolve, reject) => {
    execFile(BINARY, args, { encoding: 'utf8', maxBuffer: 1 << 24 }, (error, stdout, stderr) => {
      if (error && typeof error.code !== 'number')
        return reject(error)
      resolve({ text: `${stdout}\n${stderr}`, status: error ? Number(error.code) : 0 })
    })
  })
}

/** Maps over the jobs `JOBS` at a time, keeping the order of the results. */
async function pool<T, R> (items: T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  let next       = 0
  await Promise.all(Array.from({ length: JOBS }, async () => {
    while (next < items.length) {
      const i = next++
      out[i]  = await fn(items[i])
    }
  }))
  return out
}

function sourceIndex (): SourceIndex {
  const index: SourceIndex = new Map()
  for (const file of sourceFiles(path.join(ROOT, 'src'))) {
    const rel = path.relative(ROOT, file)
    readFileSync(file, 'utf8').split('\n')
      .forEach((raw, i) => {
        const s = raw.trim()
        if (!s)
          return

        const list = index.get(s) ?? []
        list.push({ file: rel, line: i + 1 })
        index.set(s, list)
      })
  }
  return index
}

function sourceFiles (dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory())
      return sourceFiles(full)
    return (/\.tsx?$/).test(name) && !(/\.test\./).test(name) ? [ full ] : []
  })
}

/**
 * The place of each line of `text` (index 0 is line 1), or null for a line the source does
 * not hold. Lines are matched in order: a line takes the first place after the previous
 * match in the same file, else the first place in `hint` (the module that exports the
 * program), else the first place anywhere.
 */
export function placeLines (text: string, hint: string, index: SourceIndex): (Place | null)[] {
  let at: Place | null = null
  return text.split('\n').map(raw => {
    const s     = raw.trim()
    const found = s ? index.get(s) : undefined
    if (!found)
      return null

    const after = at && found.filter(p => p.file === at!.file && p.line > at!.line).sort((a, b) => a.line - b.line)[0]
    const pick  = after || found.find(p => p.file === hint) || found[0]
    at          = pick
    return pick
  })
}

/** The place of a line of the validated text: the mapped line, or the nearest mapped one before it, marked as such. */
export function locate (lines: (Place | null)[], line: number, hint: string): string {
  const exact = lines[line - 1]
  if (exact)
    return `${exact.file}:${exact.line}`
  for (let i = Math.min(line - 1, lines.length - 1); i >= 0; i--)
    if (lines[i])
      return `${lines[i]!.file}:${lines[i]!.line} (near line ${line} of the assembled text)`
  return `${hint}:? (line ${line} of the assembled text)`
}
