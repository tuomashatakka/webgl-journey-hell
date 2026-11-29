import type { Cli } from './args'

/** One `wjh <name>` subcommand: a module under commands/ exports one of these. */
export interface Command {
  name:    string
  summary: string
  usage:   string
  run:     (cli: Cli) => Promise<void>
}
