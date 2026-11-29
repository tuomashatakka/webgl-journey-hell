// Every exported shader program, hashed: the byte-identity gate for shader refactors.
//
//   bun tools/shader-digest.ts                  # print the table
//   bun tools/shader-digest.ts --write          # rewrite baselines/shaders.json
//   bun tools/shader-digest.ts --check          # compare against it, exit 1 on any change
//
// A program is any exported string with a `void main` in it, or such a string
// inside an exported array, pair list or object (the lite ladders, the probe
// builds). A source exported from several places is counted once, under its
// plainest name. Two hashes per program: `raw` is the md5 of the exact source,
// which a pure split or move must keep; `norm` is the md5 with comments removed
// and whitespace collapsed, which a re-indent or a comment edit keeps. A change
// that moves `norm` changes what the GPU compiles, and is gated by the probe
// instead (docs/tooling.md). A program that leaves one name and arrives under
// another byte for byte is reported as moved, not as a change.

import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { shaderPrograms } from './programs'


const ROOT     = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASELINE = path.join(ROOT, 'baselines/shaders.json')

await main()

interface Digest { raw: string; norm: string; bytes: number }

function md5 (s: string): string {
  return createHash('md5').update(s)
    .digest('hex')
    .slice(0, 16)
}

/** Comments out, whitespace collapsed: what the compiler sees, give or take a token gap. */
function normalise (src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

async function digests (): Promise<Record<string, Digest>> {
  const out: Record<string, Digest> = {}
  for (const { id, src } of await shaderPrograms())
    out[id] = { raw: md5(src), norm: md5(normalise(src)), bytes: src.length }
  return out
}

function verdictOf (a: Digest | undefined, b: Digest | undefined): string | null {
  if (!a || !b)
    return a ? 'removed' : 'added'
  if (a.raw === b.raw)
    return null
  return a.norm === b.norm ? 'reformatted' : 'CHANGED'
}

function check (was: Record<string, Digest>, now: Record<string, Digest>): number {
  const ids     = [ ...new Set([ ...Object.keys(was), ...Object.keys(now) ]) ].sort()
  const gone    = new Set(ids.filter(id => was[id] && !now[id]).map(id => was[id].raw))
  const arrived = new Set(ids.filter(id => now[id] && !was[id]).map(id => now[id].raw))
  let changed   = 0
  for (const id of ids) {
    const a     = was[id]
    const b     = now[id]
    const moved = !a && gone.has(b.raw) || !b && arrived.has(a.raw)
    if (moved) {
      if (!a)
        console.log(`moved        ${id}`)
      continue
    }

    const verdict = verdictOf(a, b)
    if (!verdict)
      continue
    changed += 1
    console.log(`${verdict.padEnd(12)} ${id}${a && b ? `  ${a.bytes} -> ${b.bytes} bytes` : ''}`)
  }
  console.log(changed ? `${changed} of ${ids.length} programs differ` : `all programs identical (${Object.keys(now).length})`)
  return changed
}

async function main (): Promise<void> {
  const now = await digests()
  const arg = process.argv[2]

  if (arg === '--write') {
    writeFileSync(BASELINE, `${JSON.stringify(now, null, 2)}\n`)
    console.log(`${Object.keys(now).length} programs -> ${path.relative(ROOT, BASELINE)}`)
  }
  else if (arg === '--check')
    process.exitCode = check(JSON.parse(readFileSync(BASELINE, 'utf8')) as Record<string, Digest>, now) ? 1 : 0
  else
    for (const [ id, d ] of Object.entries(now))
      console.log(`${d.raw}  ${d.norm}  ${String(d.bytes).padStart(7)}  ${id}`)
}
