// The journey CLI is wjh now (tools/wjh/cli.ts, under bun). This file is a shim
// for the docs and the journey specs, which quote `node tools/journey.mjs`: it
// forwards every argument unchanged and exits with wjh's status.
//
//   node tools/journey.mjs probe loop-line --check   ==   bun run wjh probe loop-line --check

import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'


const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), 'wjh', 'cli.ts')
const run = spawnSync('bun', [ cli, ...process.argv.slice(2) ], { stdio: 'inherit' })

if (run.error) {
  console.error(`journey.mjs: cannot run bun (${run.error.message}); the journey tools are bun's now`)
  process.exit(1)
}
process.exit(run.status ?? 1)
