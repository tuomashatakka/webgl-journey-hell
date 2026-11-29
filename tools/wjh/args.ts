// The one argument parser for every wjh command.
//
// util.parseArgs in its loose mode: `--name=value` and a bare `--name` both
// work, a name no command declares is kept rather than refused, and a value
// always travels with `=`, so a separate word after a flag is a positional
// (`--json loop-line` is json and the slug). Each command reads the names it
// knows; `--u.name=value` reaches the harness as a uniform override.

import { parseArgs } from 'node:util'


export type Value = string | boolean | undefined

export type Opts = Record<string, Value>

export interface Cli {

  /** The first word: the command. */
  command: string | undefined

  /** Everything after the command that is not a flag. */
  args: string[]
  opts: Opts
}

/** A mistake on the command line: printed with the command's usage, exit 2. */
export class UsageError extends Error {}

export function parseCli (argv: string[]): Cli {
  const parsed     = parseArgs({ args: argv, strict: false, allowPositionals: true, options: {}})
  const opts: Opts = {}
  for (const [ key, value ] of Object.entries(parsed.values))
    opts[key] = Array.isArray(value) ? value.at(-1) : value

  const [ command, ...args ] = parsed.positionals
  return { command, args, opts }
}

/** A numeric flag; a missing or bare one takes the default. */
export function num (v: Value, fallback: number): number {
  return typeof v === 'string' ? Number(v) : fallback
}

export function str (v: Value): string | undefined {
  return typeof v === 'string' ? v : undefined
}

/**
 * A boolean flag. Flags arrive as strings, and "0" is truthy in JavaScript, so
 * anything that reads as an off-switch is off: --hud=0 hides the HUD.
 */
export function flag (v: Value, fallback: boolean): boolean {
  if (v === undefined)
    return fallback
  if (typeof v === 'boolean')
    return v
  return !(/^(0|false|no|off)$/i).test(v)
}
