// The shader rules a compiler does not enforce (gotchas.md, "Shaders"). It reads the
// programs shader-digest hashes (tools/programs.ts), under bun, with no browser.
//
//   bun tools/glsl-lint.ts            # check; exit 1 on any new violation
//   bun tools/glsl-lint.ts --write    # regenerate baselines/glsl-lint.json from today's pow hits
//
// pow: `pow(x, y)` with a negative x is NaN, and a NaN reaches gl_FragColor as a black
// frame with nothing logged. The first argument must be wrapped in abs, max or clamp,
// or be a non-negative literal. The hits that predate the rule are an allowlist per
// program in baselines/glsl-lint.json: only a hit beyond it fails, so the list can
// shrink as they are fixed and never grows unnoticed.
//
// previews: the landing-page preview of each journey (meta.preview) runs with nothing
// but the clock and the viewport, so it may declare only the uniforms in PREVIEW_UNIFORMS.
//
// version: a #version directive must open its shader, and there is only one.

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { JOURNEYS } from '../src/journeys/catalog'
import { shaderPrograms } from './programs'


const ROOT             = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASELINE         = path.join(ROOT, 'baselines/glsl-lint.json')
const PREVIEW_UNIFORMS = new Set([ 'iTime', 'iResolution', 'uPointer', 'uHeavy', 'uLod' ])

/** The allowlists: per rule, the hits that predate it, keyed by program id (pow) or journey slug (preview). */
interface Baseline {
  pow:     Record<string, string[]>;
  preview: Record<string, string[]>;
}

await main()

async function main (): Promise<void> {
  const write              = process.argv[2] === '--write'
  const programs           = await shaderPrograms()
  const pow                = new Map<string, string[]>()
  const preview            = new Map<string, string[]>()
  const failures: string[] = []

  for (const { id, src } of programs) {
    const args = unsafePowArgs(stripComments(src))
    if (args.length)
      pow.set(id, args)

    const version = versionFailure(src)
    if (version)
      failures.push(`version  ${id}: ${version}`)
  }

  for (const journey of JOURNEYS) {
    const extra = previewUniforms(journey.preview).filter(name => !PREVIEW_UNIFORMS.has(name))
    if (extra.length)
      preview.set(journey.slug, extra)
  }

  if (write) {
    const baseline: Baseline = { pow: Object.fromEntries(pow), preview: Object.fromEntries(preview) }
    writeFileSync(BASELINE, `${JSON.stringify(baseline, null, 2)}\n`)
    console.log(`${pow.size} programs with pow hits, ${preview.size} previews with extra uniforms -> ${path.relative(ROOT, BASELINE)}`)
  }
  else {
    const was: Baseline = JSON.parse(readFileSync(BASELINE, 'utf8'))
    for (const [ id, arg ] of uncovered(pow, was.pow))
      failures.push(`pow      ${id}: first argument \`${arg}\` is not abs, max or clamp, nor a literal (gotchas.md)`)
    for (const [ slug, name ] of uncovered(preview, was.preview))
      failures.push(`preview  ${slug}: declares uniform ${name}; a preview may use only ${[ ...PREVIEW_UNIFORMS ].join(', ')}`)
    console.log(`${programs.length} programs checked`)
  }

  for (const line of failures)
    console.log(line)
  console.log(failures.length ? `${failures.length} violations` : 'glsl-lint: clean')
  process.exitCode = failures.length ? 1 : 0
}

/** Comments out, so a rule never reads prose about a shader. */
function stripComments (src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
}

function squash (s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

/** Index of the parenthesis closing the one at `open`, or -1. */
function closeOf (s: string, open: number): number {
  let depth = 0
  for (let i = open; i < s.length; i++)
    if (s[i] === '(')
      depth += 1
    else if (s[i] === ')' && --depth === 0)
      return i
  return -1
}

/** The text before the first comma that is outside any parentheses. */
function firstArg (args: string): string {
  let depth = 0
  for (let i = 0; i < args.length; i++)
    if (args[i] === '(')
      depth += 1
    else if (args[i] === ')')
      depth -= 1
    else if (args[i] === ',' && depth === 0)
      return squash(args.slice(0, i))
  return squash(args)
}

function provablyNonNegative (arg: string): boolean {
  if ((/^(\d+\.?\d*|\.\d+)$/).test(arg))
    return true

  const call = (/^(abs|max|clamp)\s*\(/).exec(arg)
  return call !== null && closeOf(arg, call[0].length - 1) === arg.length - 1
}

/** The first argument of every pow() call in `code` that is not provably non-negative. */
function unsafePowArgs (code: string): string[] {
  const out: string[] = []
  for (const m of code.matchAll(/(?<![\w.])pow\s*\(/g)) {
    const open  = m.index + m[0].length - 1
    const close = closeOf(code, open)
    if (close < 0)
      continue

    const first = firstArg(code.slice(open + 1, close))
    if (!provablyNonNegative(first))
      out.push(first)
  }
  return out
}

/** The hits in `now` that the allowlist `was` does not cover, matching each allowed entry once. */
function unallowed (now: string[], was: string[]): string[] {
  const spare = [ ...was ]
  return now.filter(arg => {
    const at = spare.indexOf(arg)
    if (at < 0)
      return true
    spare.splice(at, 1)
    return false
  })
}

/** The (key, hit) pairs in `now` that the allowlist `was` does not cover. */
function uncovered (now: Map<string, string[]>, was: Record<string, string[]>): [ string, string ][] {
  return [ ...now ].flatMap(([ key, hits ]) => unallowed(hits, was[key] ?? []).map((hit): [ string, string ] => [ key, hit ]))
}

function versionFailure (src: string): string | null {
  const count = src.match(/#version\b/g)?.length ?? 0
  if (count === 0)
    return null
  if (count > 1)
    return `${count} #version directives`
  return src.startsWith('#version') ? null : '#version is not on the first line'
}

function previewUniforms (src: string): string[] {
  const names: string[] = []
  for (const m of stripComments(src).matchAll(/\buniform\s+(?:(?:lowp|mediump|highp)\s+)?\w+\s+([^;]+);/g))
    for (const decl of m[1].split(','))
      names.push(decl.replace(/\[.*$/, '').trim())
  return names
}
