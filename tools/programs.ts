// The shader programs of the journeys, collected the one way every shader tool reads them
// (shader-digest for byte identity, glsl-lint for the rules a compiler does not enforce).
//
// A program is any exported string with a `void main` in it, or such a string
// inside an exported array, pair list or object (the lite ladders, the probe
// builds). A source exported from several places is counted once, under its
// plainest name: a direct named export beats a path into an object, then the
// alphabet decides.

import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'


const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SCAN = [ 'src/journeys', 'src/packages/gl', 'src/packages/glsl', 'src/packages/web', 'src/packages/delta' ]

export interface Program {
  id:  string;
  src: string;
}

/** Every shader program in the scanned modules, sorted by id; the module path is relative to the repository root. */
export async function shaderPrograms (): Promise<Program[]> {
  const found = new Map<string, string>()
  for (const file of SCAN.flatMap(d => modules(path.join(ROOT, d))).sort()) {
    const rel = path.relative(ROOT, file)
    const mod = await import(file) as Record<string, unknown>
    for (const [ name, value ] of Object.entries(mod))
      collect(found, `${rel}#${name}`, value)
  }

  const named = new Map<string, string>()
  for (const id of [ ...found.keys() ].sort(plainest)) {
    const src = found.get(id)!
    if (!named.has(src))
      named.set(src, id)
  }

  return [ ...named ]
    .map(([ src, id ]) => ({ id, src }))
    .sort((a, b) => a.id < b.id ? -1 : 1)
}

function modules (dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory())
      return modules(full)
    return (/\.ts$/).test(name) && !(/\.test\./).test(name) ? [ full ] : []
  })
}

function collect (into: Map<string, string>, id: string, value: unknown): void {
  if (typeof value === 'string') {
    if ((/void\s+main\s*\(/).test(value))
      into.set(id, value)
    return
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => Array.isArray(v) && typeof v[0] === 'string' && v.length === 2
      ? collect(into, `${id}[${v[0]}]`, v[1])
      : collect(into, `${id}[${i}]`, v))
    return
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype)
    for (const [ k, v ] of Object.entries(value))
      collect(into, `${id}.${k}`, v)
}

/** A direct named export beats a path into an object; then the alphabet decides. */
function plainest (a: string, b: string): number {
  const depth = (id: string) => (id.match(/[.[]/g) ?? []).length
  return depth(a) - depth(b) || (a < b ? -1 : 1)
}
