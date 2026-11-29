import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { deflateSync } from 'node:zlib'
import path from 'node:path'
import { CONFIG } from '𑁦/config/config'
import { encodeGif } from '../../gif.mjs'
import { startHarness } from '../../harness/serve.mjs'
import { flag, str, UsageError } from '../args'
import type { Cli } from '../args'
import { launch } from '../browser'
import type { Launched } from '../browser'
import type { Command } from '../command'
import { waitReady } from '../journey'
import { ROOT } from '../paths'
import { greyPlate } from '../pixels'

/**
 * The archive: a film of each journey that changed, from its first frame until
 * its signal is gone, to assets/archive/<yyyymmdd><noon|eve>/<slug>.gif, with
 * the frames' plates beside it (<slug>.plates.json) for `wjh film-diff`.
 *
 * No dev server: the bare harness holds one page per journey and is asked for
 * each instant in turn, so a film costs one bundle and one shader compile.
 */
export const gifs: Command = {
  name:    'gifs',
  summary: 'film the journeys that changed (or --all) into assets/archive',
  usage:   'wjh gifs [slug…] [--all] [--stamp=20261112eve]',
  run,
}

/** The window hooks the bare harness publishes for a film. */
interface FilmWindow {
  __harnessOnset?:  (limit: number) => number
  __harnessFrame?:  (time: number) => { label: string, rgba: string }
  __harnessErrors?: string[]
}

async function run (cli: Cli): Promise<void> {
  const { gifs: cfg } = CONFIG.tools
  const journeysDir   = path.join(ROOT, 'src/journeys')
  const known         = (await readdir(journeysDir, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && existsSync(path.join(journeysDir, entry.name, 'journey.ts')))
    .map(entry => entry.name)
    .sort()

  const requested = cli.args
  const unknown   = requested.filter(slug => !known.includes(slug))
  if (unknown.length)
    throw new UsageError(`unknown journey slug: ${unknown.join(', ')}`)

  // The films are kept in Git LFS (.gitattributes). Without its filter the next
  // commit would put megabytes of GIF into the repository itself.
  if (!lfsReady())
    console.warn('warning: Git LFS is not set up here (git lfs install): the films would be committed as plain files')

  const stamp = str(cli.opts.stamp) ?? stampOf(new Date())
  const slugs = requested.length ? requested : flag(cli.opts.all, false) ? known : changedJourneys(known)
  if (!slugs.length) {
    console.log('no journey has changed since the last archive: nothing to film (--all films every journey)')
    return
  }

  const out = path.join(ROOT, cfg.dir, stamp)
  await mkdir(out, { recursive: true })

  const harness          = await startHarness()
  const session          = await launch()
  const failed: string[] = []
  try {
    for (const slug of slugs)
      try {
        await film(session, harness.url, slug, out)
      }
      catch (error) {
        failed.push(slug)
        console.error(`${slug}: ${(error as Error).message.split('\n')[0]}`)
      }
  }
  finally {
    await session.close()
    await harness.close()
  }

  if (failed.length) {
    console.error(`failed: ${failed.join(', ')}`)
    process.exitCode = 1
    return
  }
  console.log(`-> ${path.relative(ROOT, out)}`)
}

/**
 * One journey: a page of its own, so one journey's trouble cannot cost the rest.
 *
 * Frames fall on the documented grid, one every `everySeconds` of journey time
 * from 0 and past the end of the film. Two archives of the same spacing share
 * their instants, which is what lets film-diff compare them frame for frame. A
 * film too long for maxFrames is thinned evenly to end on its last frame.
 */
async function film (session: Launched, base: string, slug: string, out: string): Promise<void> {
  const { gifs: cfg } = CONFIG.tools
  const page          = await session.newPage()
  try {
    await page.goto(`${base}/journeys/${slug}?t=0&w=${cfg.width}&h=${cfg.height}&hud=0&debug=0`, { waitUntil: 'commit' })
    await waitReady(page, 300_000)

    const onset   = await page.evaluate(limit => (window as unknown as FilmWindow).__harnessOnset!(limit), cfg.maxSeconds)
    const end     = onset + CONFIG.signal.rampSeconds + cfg.holdSeconds
    const spacing = Math.max(cfg.everySeconds, end / (cfg.maxFrames - 1))
    const count   = Math.min(cfg.maxFrames, Math.max(2, Math.ceil(end / spacing) + 1))

    const frames: Buffer[]                       = []
    const plates: { t: number, plate: string }[] = []
    for (let i = 0; i < count; i++) {
      const t    = +(i * spacing).toFixed(6)
      const shot = await page.evaluate(time => (window as unknown as FilmWindow).__harnessFrame!(time), t)
      const rgba = flipRows(Buffer.from(shot.rgba, 'base64'), cfg.width, cfg.height)
      frames.push(rgba)
      // Deflated: a plate is smooth, and a film's worth is committed with the GIF.
      plates.push({ t: +t.toFixed(3), plate: deflateSync(greyPlate(rgba, cfg.width, cfg.height)).toString('base64') })
    }

    // A shader that fails to compile still hands back frames: black ones.
    const errors = await page.evaluate(() => (window as unknown as FilmWindow).__harnessErrors ?? [])
    if (errors.length)
      throw new Error(errors[0])

    const gif = encodeGif({ width: cfg.width, height: cfg.height, frames, delayMs: cfg.frameMs, colours: cfg.colours })
    await writeFile(path.join(out, `${slug}.gif`), gif)
    await writeFile(path.join(out, `${slug}.plates.json`), `${JSON.stringify({ size: CONFIG.tools.plates.size, every: +spacing.toFixed(6), frames: plates })}\n`)
    console.log(`${slug}: ${count} frames to ${(spacing * (count - 1)).toFixed(0)} s, ${Math.round(gif.length / 1024)} KB`)
  }
  finally {
    await page.context().close()
  }
}

/** The journeys with a file changed since the last commit that added to the archive. */
function changedJourneys (known: string[]): string[] {
  const { gifs: cfg } = CONFIG.tools
  const git           = (...argv: string[]) => execFileSync('git', argv, { cwd: ROOT, encoding: 'utf8' }).trim()
  const base          = git('log', '-1', '--format=%H', '--', cfg.dir)
  const scope         = [ '--', 'src/journeys' ]
  const files         = [
    ...base ? git('diff', '--name-only', base, ...scope).split('\n') : known.map(slug => `src/journeys/${slug}/`),
    ...git('ls-files', '--others', '--exclude-standard', ...scope).split('\n'),
  ]
  const slugs = new Set(files.map(file => file.split('/')[2]).filter(slug => known.includes(slug)))
  return known.filter(slug => slugs.has(slug))
}

/** <yyyymmdd><noon|eve>, on the machine's own clock. */
function stampOf (now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  const day = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`
  return `${day}${now.getHours() < CONFIG.tools.gifs.eveFromHour ? 'noon' : 'eve'}`
}

/** readPixels hands rows over bottom first; a GIF wants the top one first. */
function flipRows (rgba: Buffer, width: number, height: number): Buffer {
  const row     = width * 4
  const flipped = Buffer.alloc(rgba.length)
  for (let y = 0; y < height; y++)
    rgba.copy(flipped, y * row, (height - 1 - y) * row, (height - y) * row)
  return flipped
}

function lfsReady (): boolean {
  try {
    return execFileSync('git', [ 'config', '--get', 'filter.lfs.clean' ], { cwd: ROOT, encoding: 'utf8' }).trim() !== ''
  }
  catch {
    return false
  }
}
