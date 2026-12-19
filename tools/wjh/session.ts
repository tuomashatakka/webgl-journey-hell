// One page, one journey at a time: the seek every journey command is built on.
//
// --bare (the default) starts the bare harness (tools/harness/serve.mjs), which
// bundles the journey's own renderer and simulation and serves them on a plain
// canvas with no dev server. The page is held for the whole run and further
// instants are asked of it (window.__harnessSeek), so a shader compiles once,
// not once per instant. --dev seeks the Next dev server instead, one load per
// instant.

import type { Page } from 'playwright-core'
import { startHarness } from '../harness/serve.mjs'
import { launch } from './browser'
import type { GlMode } from './browser'
import { flag, str } from './args'
import type { Opts } from './args'
import { devBase, journeyUrl, waitReady } from './journey'

/** What a frozen frame publishes about itself on window.__journeyDebug. */
export interface Debug {
  label:     string
  width:     number
  height:    number
  uniforms?: Record<string, unknown>
}

/** The window hooks the journey page and the bare harness publish. */
interface HarnessWindow {
  __journeyDebug?:  Debug
  __harnessSeek?:   (time: number) => void
  __harnessErrors?: string[]
}

export interface Session {
  page: Page

  /** Seek the journey to `t`, wait until the frame is on the canvas, and return its debug state. */
  seek: (slug: string, t: number, opts?: Opts, extra?: Record<string, string>) => Promise<Debug>
}

/** The options a session reads, so a command can open one without knowing the flags. */
export function isBare (opts: Opts): boolean {
  return flag(opts.bare, true) && !flag(opts.dev, false)
}

function glOf (opts: Opts): GlMode | undefined {
  const gl = str(opts.gl)
  return gl === 'gpu' || gl === 'swiftshader' ? gl : undefined
}

/**
 * Open a browser page on the journey harness (or the dev server), run `fn`, and
 * close everything, even when `fn` throws.
 */
export async function withSession (opts: Opts, fn: (session: Session) => Promise<void>): Promise<void> {
  const bare    = isBare(opts)
  const harness = bare ? await startHarness() : null
  const base    = harness?.url ?? devBase()
  const browser = await launch({ gl: glOf(opts), mobile: flag(opts.mobile, false) })

  try {
    const page = await browser.newPage()
    page.on('pageerror', e => console.error('  [pageerror]', e.message))
    page.on('console', m => {
      if (m.type() === 'error')
        console.error('  [console]', m.text().slice(0, 300))
    })

    // The key of the page the run is holding, without `t`: another instant with
    // everything else the same is a redraw on that page, not a load.
    let held: string | null = null

    const seek = async (slug: string, t: number, seekOpts: Opts = opts, extra: Record<string, string> = {}): Promise<Debug> => {
      const target = journeyUrl(base, slug, seekOpts, t, extra)
      const key    = target.replace(/([?&])t=[^&]*/, '$1')
      if (harness && key === held)
        await page.evaluate(time => (window as unknown as HarnessWindow).__harnessSeek?.(time), t)
      else {
        await page.goto(target, { waitUntil: 'commit' })
        // The checkerboard's and the pre-march's programs link when the first frame asks, three where there was one.
        await waitReady(page, extra.checker || extra.premarch ? 240_000 : undefined)
        held = harness && await page.evaluate(() => typeof (window as unknown as HarnessWindow).__harnessSeek === 'function') ? key : null
      }

      const dbg = await page.evaluate(() => (window as unknown as HarnessWindow).__journeyDebug!)
      // The bare harness collects console.error into a list: a failed compile
      // there still produces a frame (black), so the list is the only way to know.
      const errs = await page.evaluate(() => (window as unknown as HarnessWindow).__harnessErrors ?? [])
      for (const e of errs.splice(0))
        console.error(`  [harness] ${e.slice(0, 2000)}`)
      return dbg
    }

    await fn({ page, seek })
  }
  finally {
    await browser.close()
    await harness?.close()
  }
}
