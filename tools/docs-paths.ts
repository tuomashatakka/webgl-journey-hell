// Every repo path the docs name must exist, and so must every `𐕣/<pkg>/<module>` alias.
//
//   bun tools/docs-paths.ts      prints each missing path (file:line) and exits 1
//
// Scanned: docs/**/*.md, README.md, AGENTS.md, gotchas.md. A path starts at one of
// the repo's top folders and ends at the first character that cannot be in a path,
// so `src/journeys/<slug>/journey.ts` checks `src/journeys/` and `frame.ts:47` checks
// nothing past the colon. A `*` after the path is a glob: some entry must start with
// the text before it. A module may be named without its extension.
//
// A script named after `node` or `bun` (`node tools/journey.mjs`, `bun ./check.ts`) is
// checked wherever it sits, at the root too, and must exist exactly as written: no
// extension is guessed, so a stale file name in a command fails.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'


const ROOT   = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const EXTS   = [ '', '.ts', '.tsx', '.mjs', '.js', '.css', '.json', '.md', '.txt', '.mts' ]
const PATH   = /(?<![\w./@-])((?:src|tools|docs|baselines|assets|perf)\/[\w.@/-]*)(\*?)/g
const ALIAS  = /𐕣\/([\w-]+)\/([\w-]+)/g
const SCRIPT = /(?<![\w./@-])(?:node|bun)\s+(?:run\s+)?(\.?\/?[\w@][\w.@/-]*\.(?:mjs|mts|cjs|tsx|ts|js))(?![\w/])/g
const TOP    = [ 'README.md', 'AGENTS.md', 'gotchas.md' ]

await main()

async function main (): Promise<void> {
  const found = new Set<string>()
  for (const file of docFiles()) {
    const lines = readFileSync(path.join(ROOT, file), 'utf8').split('\n')
    lines.forEach((line, i) => {
      for (const m of line.matchAll(SCRIPT)) {
        const rel = m[1].replace(/^\.\//, '')
        if (!existsSync(path.join(ROOT, rel)))
          found.add(`${file}:${i + 1}: ${rel} (named after node or bun)`)
      }
      for (const m of line.matchAll(PATH)) {
        const rel = m[1].replace(/\.+$/, '')
        if (!exists(rel, m[2] === '*'))
          found.add(`${file}:${i + 1}: ${rel}${m[2]}`)
      }
      for (const m of line.matchAll(ALIAS)) {
        const rel = `src/packages/${m[1]}/${m[2]}`
        if (!exists(rel, false))
          found.add(`${file}:${i + 1}: 𐕣/${m[1]}/${m[2]}`)
      }
    })
  }

  const problems = [ ...found ]
  for (const p of problems)
    console.log(`missing  ${p}`)
  console.log(problems.length ? `${problems.length} missing` : 'all doc paths exist')
  process.exit(problems.length ? 1 : 0)
}

/** The docs and the top-level notes, relative to the root. */
function docFiles (): string[] {
  const out: string[] = []
  const walk          = (dir: string) => {
    for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = path.join(dir, entry.name)
      if (entry.isDirectory())
        walk(rel)
      else if (entry.name.endsWith('.md'))
        out.push(rel)
    }
  }
  walk('docs')
  return [ ...out, ...TOP ].sort()
}

function exists (rel: string, glob: boolean): boolean {
  const abs = path.join(ROOT, rel)
  if (glob) {
    const dir    = rel.endsWith('/') ? abs : path.dirname(abs)
    const prefix = rel.endsWith('/') ? '' : path.basename(abs)
    return existsSync(dir) && readdirSync(dir).some(f => f.startsWith(prefix))
  }
  return EXTS.some(ext => existsSync(abs + ext))
}
