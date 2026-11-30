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

async function run (cli: Cli): Promise<void> {
  const slug  = cli.args[0]
  const title = str(cli.opts.title)
  if (!slug || !SLUG_PATTERN.test(slug))
    throw new UsageError(`a slug of lower-case letters, digits and dashes is needed, got ${JSON.stringify(slug ?? '')}`)
  if (!title || !title.trim() || (/['"\\\n]/).test(title))
    throw new UsageError('--title="NAME" is needed, without quotes or backslashes (it is written into a TypeScript string)')

  const dir = path.join(ROOT, 'src/journeys', slug)
  if (existsSync(dir) || CONFIG.tools.posters.shots.some(s => s.slug === slug))
    throw new UsageError(`a journey named ${slug} exists already`)

  const names = namesOf(slug, title.trim())
  scaffoldFolder(dir, names)
  register(names)
  writeFile(path.join(ROOT, 'docs/journeys', `${slug}.md`), specMd(names))
  capturePoster(slug)
  givePosterImport(names)
  tidy(dir)

  console.log(`\n${slug}: scaffolded. Next: bun run check, then bun run wjh probe ${slug} and bun run wjh shot ${slug}.`)
}

/** The folder's files, each written once; a file that exists is never overwritten. */
function scaffoldFolder (dir: string, names: Names): void {
  mkdirSync(dir, { recursive: true })
  for (const [ name, text ] of Object.entries(journeyFiles(names)))
    writeFile(path.join(dir, name), text)
}

function writeFile (file: string, text: string): void {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text)
  console.log(`  wrote ${path.relative(ROOT, file)}`)
}

/** The four places a journey is named, each by an anchor line that exists in every journey's list. */
function register (n: Names): void {
  editRepo('src/journeys/catalog.ts', text => {
    const imports = [ ...text.matchAll(/^import \w+ from '\.\/[^']+\/meta'$/gm) ]
    const last    = imports.at(-1)
    if (!last)
      throw new Error('catalog.ts: no meta imports to follow')

    const at         = last.index + last[0].length + 1
    const withImport = `${text.slice(0, at)}import ${n.camel} from './${n.slug}/meta'\n${text.slice(at)}`
    const list       = withImport.indexOf('export const JOURNEYS')
    const close      = withImport.indexOf('\n]', list)
    if (list < 0 || close < 0)
      throw new Error('catalog.ts: no JOURNEYS list')
    return `${withImport.slice(0, close + 1)}  ${n.camel},\n${withImport.slice(close + 1)}`
  })

  editRepo('src/journeys/load.ts', text => {
    const loaders = [ ...text.matchAll(/^ {2}'[a-z0-9-]+': {1,}\(\) => import\([^\n]*\n/gm) ]
    const last    = loaders.at(-1)
    if (!last)
      throw new Error('load.ts: no loader lines to follow')

    const at  = last.index + last[0].length
    // The arrows line up under the longest key: the new key is padded to the same column.
    const col = last[0].indexOf('(')
    return `${text.slice(0, at)}  ${`'${n.slug}':`.padEnd(col - 2)}() => import('./${n.slug}/journey'),\n${text.slice(at)}`
  })

  editRepo('src/packages/config/config.ts', text => {
    const shotsAt = text.indexOf('      shots: [')
    const close   = text.indexOf('\n      ],', shotsAt)
    if (shotsAt < 0 || close < 0)
      throw new Error('config.ts: no posters.shots list')

    const escaped = n.title.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    let out       = `${text.slice(0, close + 1)}        { slug: '${n.slug}', section: '${escaped}' },\n${text.slice(close + 1)}`
    out           = out.replace(/(bare: \{[^\n]*?) \},/, `$1, '${n.slug}': ${POSTER_T} },`)
    return out
  })
}

/** Read, change, write: a change that finds no anchor throws, so a registration never goes in half. */
function editRepo (rel: string, change: (text: string) => string): void {
  const file = path.join(ROOT, rel)
  const was  = readFileSync(file, 'utf8')
  const now  = change(was)
  if (now === was)
    throw new Error(`${rel}: the registration changed nothing`)
  writeFileSync(file, now)
  console.log(`  registered in ${rel}`)
}

/**
 * The poster, from the bare harness at the scaffold's instant. The posters
 * command is a child process so it reads the config this run has just written.
 */
function capturePoster (slug: string): void {
  const run = spawnSync('bun', [ 'run', 'wjh', 'posters', slug ], { cwd: ROOT, stdio: 'inherit' })
  if (run.status !== 0)
    throw new Error(`the poster for ${slug} did not capture (wjh posters ${slug}); the registrations are in place`)
  if (!existsSync(path.join(ROOT, CONFIG.tools.posters.dir, `${slug}.jpg`)))
    throw new Error(`no poster was written for ${slug}`)
}

/**
 * The folder linted with the repo's own config and fixed where it can be: a
 * generated file should need no hand edit to pass `bun run check`. Errors that
 * are left stop the scaffold, so a half-tidy journey is not reported as done.
 */
function tidy (dir: string): void {
  const run = spawnSync(path.join(ROOT, 'node_modules/.bin/eslint'), [ '--fix', path.relative(ROOT, dir) ], { cwd: ROOT, stdio: 'inherit' })
  if (run.status !== 0)
    throw new Error(`eslint --fix left errors in ${path.relative(ROOT, dir)}`)
}

/** The meta imports its poster once it exists: the build cannot resolve the file before. */
function givePosterImport (n: Names): void {
  const file = path.join(ROOT, 'src/journeys', n.slug, 'meta.ts')
  const text = readFileSync(file, 'utf8')
  const next = text
    .replace("import type { JourneyMeta } from '𑁦/journey/definition'\n", `import type { JourneyMeta } from '𑁦/journey/definition'\nimport { staticUrl } from '𑁦/web/assetUrl'\nimport poster from '../../../assets/posters/${n.slug}.jpg'\n`)
    .replace("  poster:   '',", '  poster:   staticUrl(poster),')
  if (next === text)
    throw new Error(`${n.slug}/meta.ts: the poster line did not change`)
  writeFileSync(file, next)
  console.log(`  meta.ts imports its poster`)
}
