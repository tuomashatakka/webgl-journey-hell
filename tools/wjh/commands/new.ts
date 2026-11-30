import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { CONFIG } from '𑁦/config/config'
import { str, UsageError } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { ROOT } from '../paths'
import { journeyFiles, namesOf, SLUG_PATTERN, specMd } from '../scaffold'
import type { Names } from '../scaffold'

/**
 * A new journey, whole: its folder, its registrations (catalog, loader, the
 * posters' config, its spec) and its poster, captured from the bare harness.
 * docs/adding-a-journey.md is the list this writes.
 */
export const newJourney: Command = {
  name:    'new',
  summary: 'scaffold a whole journey: folder, registrations, spec, poster',
  usage:   'wjh new <slug> --title="NAME"',
  run,
}

/** The instant the scaffold's poster is taken at: inside its first room. */
const POSTER_T = 10

export interface ScaffoldOptions {

  /** Capture the poster from the bare harness (a child `wjh posters`) and import it in meta. */
  poster: boolean;

  /** Run eslint --fix over the folder with the repo's config. */
  lint: boolean;
}

async function run (cli: Cli): Promise<void> {
  const slug  = cli.args[0]
  const title = str(cli.opts.title)
  if (!slug)
    throw new UsageError('a slug is needed')
  scaffold(ROOT, slug, title ?? '', { poster: true, lint: true })
  console.log(`\n${slug}: scaffolded. Next: bun run check, then bun run wjh probe ${slug} and bun run wjh shot ${slug}.`)
}

/**
 * Write a journey into the repository at `root`: the folder, the spec, the
 * registrations, and (per the options) the poster and the lint. Every
 * registration is computed before anything is written, so a missing anchor
 * refuses the whole scaffold and leaves the repository as it was. Returns the
 * names the files were written with.
 */
export function scaffold (root: string, slug: string, title: string, options: ScaffoldOptions): Names {
  if (!SLUG_PATTERN.test(slug))
    throw new UsageError(`a slug of lower-case letters, digits and dashes is needed, got ${JSON.stringify(slug)}`)
  if (!title.trim() || (/['"\\\n]/).test(title))
    throw new UsageError('--title="NAME" is needed, without quotes or backslashes (it is written into a TypeScript string)')

  const dir = path.join(root, 'src/journeys', slug)
  if (existsSync(dir))
    throw new UsageError(`a journey folder ${slug} exists already`)

  const names = namesOf(slug, title.trim())
  const edits = registrations(root, names)
  writeFolder(root, dir, names)
  for (const [ rel, text ] of edits)
    writeRepo(root, rel, text)
  writeRepo(root, `docs/journeys/${slug}.md`, specMd(names))
  if (options.poster) {
    capturePoster(root, slug)
    givePosterImport(root, names)
  }
  if (options.lint)
    tidy(root, dir)
  return names
}

/** The folder's files, each written once. */
function writeFolder (root: string, dir: string, names: Names): void {
  mkdirSync(dir, { recursive: true })
  for (const [ name, text ] of Object.entries(journeyFiles(names)))
    writeRepo(root, path.relative(root, path.join(dir, name)), text)
}

function writeRepo (root: string, rel: string, text: string): void {
  const file = path.join(root, rel)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text)
  console.log(`  wrote ${rel}`)
}

/**
 * The new text of each registered file, computed from its current text. Each
 * change finds its anchor or throws: the registrations are all or none.
 */
function registrations (root: string, n: Names): [ string, string ][] {
  const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8')

  const catalogRel = 'src/journeys/catalog.ts'
  const catalog    = read(catalogRel)
  const imports    = [ ...catalog.matchAll(/^import \w+ from '\.\/[^']+\/meta'$/gm) ]
  const lastImport = imports.at(-1)
  const list       = catalog.indexOf('export const JOURNEYS')
  if (!lastImport || list < 0)
    throw new Error(`${catalogRel}: no meta imports or no JOURNEYS list`)

  const importAt   = lastImport.index + lastImport[0].length + 1
  const withImport = `${catalog.slice(0, importAt)}import ${n.camel} from './${n.slug}/meta'\n${catalog.slice(importAt)}`
  const close      = withImport.indexOf('\n]', withImport.indexOf('export const JOURNEYS'))
  const catalogNew = `${withImport.slice(0, close + 1)}  ${n.camel},\n${withImport.slice(close + 1)}`

  const loadRel    = 'src/journeys/load.ts'
  const load       = read(loadRel)
  const loaders    = [ ...load.matchAll(/^ {2}'[a-z0-9-]+': {1,}\(\) => import\([^\n]*\n/gm) ]
  const lastLoader = loaders.at(-1)
  if (!lastLoader)
    throw new Error(`${loadRel}: no loader lines to follow`)

  // The arrows line up under the longest key: the new key is padded to the same column.
  const col     = lastLoader[0].indexOf('(')
  const loadAt  = lastLoader.index + lastLoader[0].length
  const loadNew = `${load.slice(0, loadAt)}  ${`'${n.slug}':`.padEnd(col - 2)}() => import('./${n.slug}/journey'),\n${load.slice(loadAt)}`

  const configRel = 'src/packages/config/config.ts'
  const config    = read(configRel)
  const shotsAt   = config.indexOf('      shots: [')
  const shotsEnd  = config.indexOf('\n      ],', shotsAt)
  if (shotsAt < 0 || shotsEnd < 0)
    throw new Error(`${configRel}: no posters.shots list`)

  const escaped   = n.title.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const configNew = `${config.slice(0, shotsEnd + 1)}        { slug: '${n.slug}', section: '${escaped}' },\n${config.slice(shotsEnd + 1)}`
    .replace(/(bare: \{[^\n]*?) \},/, `$1, '${n.slug}': ${POSTER_T} },`)
  if (!configNew.includes(`'${n.slug}': ${POSTER_T} }`))
    throw new Error(`${configRel}: no posters.bare map to add the instant to`)

  return [[ catalogRel, catalogNew ], [ loadRel, loadNew ], [ configRel, configNew ]]
}

/**
 * The poster, from the bare harness at the scaffold's instant. The posters
 * command is a child process so it reads the config this run has just written.
 */
function capturePoster (root: string, slug: string): void {
  const run = spawnSync('bun', [ 'run', 'wjh', 'posters', slug ], { cwd: root, stdio: 'inherit' })
  if (run.status !== 0)
    throw new Error(`the poster for ${slug} did not capture (wjh posters ${slug}); the registrations are in place`)
  if (!existsSync(path.join(root, CONFIG.tools.posters.dir, `${slug}.jpg`)))
    throw new Error(`no poster was written for ${slug}`)
}

/**
 * The folder linted with the repo's own config and fixed where it can be: a
 * generated file should need no hand edit to pass `bun run check`. Errors that
 * are left stop the scaffold, so a half-tidy journey is not reported as done.
 */
function tidy (root: string, dir: string): void {
  const run = spawnSync(path.join(root, 'node_modules/.bin/eslint'), [ '--fix', path.relative(root, dir) ], { cwd: root, stdio: 'inherit' })
  if (run.status !== 0)
    throw new Error(`eslint --fix left errors in ${path.relative(root, dir)}`)
}

/** The meta imports its poster once it exists: the build cannot resolve the file before. */
function givePosterImport (root: string, n: Names): void {
  const file = path.join(root, 'src/journeys', n.slug, 'meta.ts')
  const text = readFileSync(file, 'utf8')
  const next = text
    .replace("import type { JourneyMeta } from '𑁦/journey/definition'\n", `import type { JourneyMeta } from '𑁦/journey/definition'\nimport { staticUrl } from '𑁦/web/assetUrl'\nimport poster from '../../../assets/posters/${n.slug}.jpg'\n`)
    .replace("  poster:   '',", '  poster:   staticUrl(poster),')
  if (next === text)
    throw new Error(`${n.slug}/meta.ts: the poster line did not change`)
  writeFileSync(file, next)
  console.log(`  meta.ts imports its poster`)
}
