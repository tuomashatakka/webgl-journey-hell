// Is this clone set up the way the repository assumes? One line per check, ok or warn.
//
//   node tools/doctor.mjs        # or: bun run doctor
//
// The checks are the ones whose failure has already cost a session time: a Node
// too old for the tools' type stripping, a headless Chromium that never paints a
// journey, a public/ or package-lock.json the repository deliberately does not
// have, a missing LFS filter for the films, and the AI Studio sync resurrecting
// files that history deleted (gotchas.md, "Repo and tooling").

import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findChromium } from './chromium.mjs'


const ROOT     = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIN_NODE = [ 22, 18 ]

main()

async function main () {
  const lines = [
    nodeVersion(),
    await chromium(),
    absent('public/', 'there is no public/ directory: every image is in assets/ and imported (gotchas.md)'),
    absent('package-lock.json', 'bun.lock is the one lockfile (gotchas.md)'),
    lfsFilter(),
    ...resurrected(),
  ]
  for (const [ status, text ] of lines)
    console.log(`${status.padEnd(4)} ${text}`)
}

function git (...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: [ 'ignore', 'pipe', 'ignore' ]})
}

function nodeVersion () {
  const [ major, minor ] = process.versions.node.split('.').map(Number)
  const ok               = major > MIN_NODE[0] || major === MIN_NODE[0] && minor >= MIN_NODE[1]
  return [ ok ? 'ok' : 'warn', `node ${process.versions.node} (needs >= ${MIN_NODE.join('.')} for the tools' type stripping)` ]
}

async function chromium () {
  const exe = await findChromium()
  if (!exe)
    return [ 'warn', 'no Chromium in the Playwright cache: run `bunx playwright install chromium`, or set JOURNEY_CHROMIUM' ]
  if ((/headless/i).test(exe))
    return [ 'warn', `only the headless shell is installed (${exe}): it has no GPU process and a journey never paints; install the full build` ]
  return [ 'ok', `full Chromium: ${exe}` ]
}

function absent (rel, why) {
  return existsSync(path.join(ROOT, rel))
    ? [ 'warn', `${rel} exists; ${why}` ]
    : [ 'ok', `no ${rel}` ]
}

function lfsFilter () {
  let value = ''
  try {
    value = git('config', '--get', 'filter.lfs.process').trim()
  }
  catch {
    // git config exits 1 when the key is unset.
  }
  return value
    ? [ 'ok', 'git lfs filter configured (the archive films are LFS objects)' ]
    : [ 'warn', 'git lfs filter not configured: run `git lfs install` before committing a film (assets/archive)' ]
}

/** Untracked files whose paths history deleted: the AI Studio sync brings them back. */
function resurrected () {
  let deleted,
    untracked
  try {
    deleted   = new Set(git('log', '--diff-filter=D', '--name-only', '--format=').split('\n')
      .filter(Boolean))
    untracked = git('ls-files', '--others', '--exclude-standard').split('\n')
      .filter(Boolean)
  }
  catch {
    return [[ 'warn', 'not a git work tree: cannot check for resurrected files' ]]
  }

  const back = untracked.filter(f => deleted.has(f))
  if (back.length === 0)
    return [[ 'ok', 'no untracked file whose path history deleted' ]]
  return [
    [ 'warn', `${back.length} untracked file(s) were deleted in git history (the sync resurrects them):` ],
    ...back.slice(0, 20).map(f => [ 'warn', `  ${f}` ]),
  ]
}
