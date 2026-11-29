import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Page } from 'playwright-core'
import { startHarness } from '../../harness/serve.mjs'
import { CONFIG } from '𑁦/config/config'
import { UsageError } from '../args'
import type { Cli } from '../args'
import { launch } from '../browser'
import type { Command } from '../command'
import { devBase, waitReady } from '../journey'
import { ROOT } from '../paths'
import { isBare } from '../session'

/**
 * The landing grid's stills, assets/posters/<slug>.jpg: a real frame of the
 * shader, not a mockup. Bare (the default) takes each shot from the harness at
 * its instant; --dev drives the dev server until the HUD reports the section.
 */
export const posters: Command = {
  name:    'posters',
  summary: 'the landing-grid stills into assets/posters',
  usage:   'wjh posters [slug…] [--dev]',
  run,
}

type Shot = { slug: string, section: RegExp, t?: number }

async function run (cli: Cli): Promise<void> {
  const { posters: cfg } = CONFIG.tools
  const shots: Shot[]    = cfg.shots.map(shot => ({ ...shot, section: new RegExp(shot.section) }))
  const requested        = cli.args
  const unknown          = requested.filter(slug => !shots.some(shot => shot.slug === slug))
  if (unknown.length)
    throw new UsageError(`unknown journey slug: ${unknown.join(', ')}`)

  const out = path.join(ROOT, cfg.dir)
  await mkdir(out, { recursive: true })

  if (isBare(cli.opts))
    return bareShots(cli.args, out)

  const selected         = requested.length ? shots.filter(shot => requested.includes(shot.slug)) : shots
  const failed: string[] = []
  for (const { slug, section, t } of selected) {
    const session = await launch()
    const page    = await session.newPage({ viewport: { width: cfg.width, height: cfg.height }, deviceScaleFactor: 1, storage: { key: CONFIG.settings.storageKey, value: cfg.settings }})
    page.on('crash', () => console.error(`${slug}: page crashed`))
    page.on('pageerror', e => console.error(`${slug}: ${e.message}`))
    try {
      await devShot(page, out, slug, section, t)
    }
    catch (error) {
      failed.push(slug)
      console.error(`${slug}: ${(error as Error).message.split('\n')[0]}`)
    }
    finally {
      await session.close().catch(() => {})
    }
  }

  if (failed.length) {
    console.error(`failed: ${failed.join(', ')}`)
    process.exitCode = 1
  }
}

/** The bare harness: one held page, each journey at the instant the config names for it. */
async function bareShots (requested: string[], out: string): Promise<void> {
  const { posters: cfg } = CONFIG.tools
  const harness          = await startHarness()
  const session          = await launch({ gl: 'swiftshader' })
  try {
    const page = await session.newPage()
    for (const slug of requested.length ? requested : Object.keys(cfg.bare)) {
      if (!(slug in cfg.bare)) {
        console.warn(`${slug}: not covered by the bare harness, skipped`)
        continue
      }

      const t = cfg.bare[slug as keyof typeof cfg.bare]
      await page.goto(`${harness.url}/journeys/${slug}?t=${t}&w=${cfg.width}&h=${cfg.height}&hud=0&debug=0`)
      await waitReady(page, 300_000)

      const jpeg = await page.evaluate(q => document.querySelector('canvas')!.toDataURL('image/jpeg', q / 100), cfg.quality)
      await writeFile(path.join(out, `${slug}.jpg`), Buffer.from(jpeg.split(',')[1], 'base64'))

      const label = await page.evaluate(() => (window as unknown as { __journeyDebug?: { label: string }}).__journeyDebug?.label ?? '')
      console.log(`${slug} → ${label}  (t=${t}, bare)`)
    }
  }
  finally {
    await session.close()
    await harness.close()
  }
}

/** The dev server: wait for the section's label (or the instant), settle, hide the HUD, shoot. */
async function devShot (page: Page, out: string, slug: string, section: RegExp, t?: number): Promise<void> {
  const { posters: cfg } = CONFIG.tools
  // A shot may name its instant: ?t= seeks the simulation and freezes there,
  // so the section is reached at once. ?t= implies the debug overlay; a poster
  // wants the chrome and not the panel.
  await page.goto(`${devBase()}/journeys/${slug}${t !== undefined ? `?t=${t}&debug=0` : ''}`, { waitUntil: 'load' })
  await page.waitForSelector('#gl-canvas')

  const deadline = Date.now() + cfg.sectionTimeoutMs
  let label = ''
  while (Date.now() < deadline) {
    // A frozen ?t= page publishes its label; a live one names its section on
    // the transport's state line.
    label = await page.evaluate(() =>
      (window as unknown as { __journeyDebug?: { label: string }}).__journeyDebug?.label ??
      document.querySelector('#journey-transport .jt-label')?.textContent ?? '').catch(() => '')
    if (section.test(label))
      break
    await page.waitForTimeout(1000)
  }

  await page.waitForTimeout(cfg.settleMs) // a few more frames into the section
  await page.addStyleTag({ content: cfg.hideHud })
  await page.waitForTimeout(1500)

  // JPEG, not PNG: a 1280x800 raymarch still is ~2 MB as PNG.
  await page.screenshot({ path: path.join(out, `${slug}.jpg`), type: 'jpeg', quality: cfg.quality, timeout: 180_000 })
  console.log(`${slug} → ${label || '(section not reached)'}`)
}
