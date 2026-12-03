#!/usr/bin/env bun
// wjh: the one command line for driving the journeys, measuring them, filming
// them and checking their shaders. Run it as `bun run wjh <command> …`.
//
//   bun run wjh shot loop-line --t=30 --out=/tmp/a.png
//   bun run wjh probe loop-line --check       # against baselines/probe; exit 1 on change
//   bun run wjh glsl previews                 # every preview shader compiles
//   bun run wjh sweep switchback --json       # uniforms and marks over 300 s, judged for continuity
//
// --bare is the default: the journey's own renderer and simulation, served by
// tools/harness/serve.mjs with no dev server. --dev seeks the Next dev server
// (`bun run dev` first). docs/tooling.md has every command.

import { parseCli, UsageError } from './args'
import type { Command } from './command'
import { contact } from './commands/contact'
import { dev } from './commands/dev'
import { perfLab } from './commands/perf-lab'
import { newJourney } from './commands/new'
import { checker } from './commands/checker'
import { premarch } from './commands/premarch'
import { scale } from './commands/scale'
import { upscale } from './commands/upscale'
import { film } from './commands/film'
import { filmDiff } from './commands/film-diff'
import { fps } from './commands/fps'
import { glsl } from './commands/glsl'
import { gifs } from './commands/gifs'
import { hud } from './commands/hud'
import { posters } from './commands/posters'
import { probe } from './commands/probe'
import { scan } from './commands/scan'
import { shot } from './commands/shot'
import { stats } from './commands/stats'
import { sweep } from './commands/sweep'
import { ui } from './commands/ui'
import { uv } from './commands/uv'


const COMMANDS: Command[] = [ shot, film, checker, premarch, scale, upscale, probe, scan, uv, hud, fps, contact, glsl, stats, filmDiff, posters, ui, gifs, sweep, dev, perfLab, newJourney ]

const cli     = parseCli(process.argv.slice(2))

const command = COMMANDS.find(c => c.name === cli.command)
function usage (): string {
  const width = Math.max(...COMMANDS.map(c => c.name.length))
  return [
    'usage: wjh <command> [args] [--flags]',
    '',
    ...COMMANDS.map(c => `  ${c.name.padEnd(width)}  ${c.summary}`),
    '',
    'every journey command: --bare (default) | --dev, --gl=gpu|swiftshader, --mobile, --w= --h=',
  ].join('\n')
}

if (!command) {
  console.error(usage())
  process.exit(cli.command === undefined || cli.command === 'help' ? 0 : 1)
}

try {
  await command.run(cli)
}
catch (error) {
  if (!(error instanceof UsageError))
    throw error
  console.error(`wjh ${command.name}: ${error.message}\n${command.usage}`)
  process.exit(2)
}
