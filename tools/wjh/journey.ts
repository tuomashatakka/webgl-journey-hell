// What every journey command shares: which slugs exist, the URL a journey is
// seeked at, the ready-wait, and the instants a command walks.
//
// A journey is a clock, so a URL is a moment: `?t=` seeks the simulation to an
// exact instant and holds there (docs/tooling.md). Nothing here sleeps waiting
// for a journey to reach a section; a command asks for the instant it wants.

import type { Page } from 'playwright-core'
import { JOURNEYS } from '𐔆/journeys/catalog'
import { CONFIG } from '𐕣/config/config'
import { flag, num, UsageError } from './args'
import type { Opts } from './args'

/** The one harness page that compiles every landing-page preview shader. */
const PREVIEWS = 'previews'

/** A journey slug from the catalog, or `previews`; anything else is refused before a browser starts. */
export function slugOf (value: string | undefined): string {
  const known = [ ...JOURNEYS.map(journey => journey.slug), PREVIEWS ]
  if (value && known.includes(value))
    return value
  throw new UsageError(`unknown journey ${JSON.stringify(value ?? '')}; one of: ${known.join(', ')}`)
}

/** The base of every journey URL: the bare harness's, else the dev server's. */
export function devBase (): string {
  return process.env.JOURNEY_BASE_URL ?? `${CONFIG.tools.devOrigin}${CONFIG.site.basePath}`
}

/**
 * The URL a journey is seeked at. Every tool builds its URLs here, so a flag
 * means the same thing in every command.
 */
export function journeyUrl (base: string, slug: string, opts: Opts, t: number, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams({
    t:     String(t),
    w:     String(num(opts.w, CONFIG.tools.defaultWidth)),
    h:     String(num(opts.h, CONFIG.tools.defaultHeight)),
    hud:   flag(opts.hud, false) ? '1' : '0',
    debug: '0',
    ...extra,
  })
  if (opts.dt)
    q.set('dt', String(opts.dt))
  if (opts.pointer)
    q.set('pointer', String(opts.pointer))
  if (opts.heavy !== undefined)
    q.set('heavy', flag(opts.heavy, true) ? '1' : '0')
  // --tier=0: the phone's budgets and its lite builds; --lod=0: the bottom of
  // the quality ladder; --ktx2=worker|main|0: the compressed materials (web/debugParams).
  for (const k of [ 'tier', 'lod', 'ktx2' ] as const)
    if (opts[k] !== undefined)
      q.set(k, String(opts[k]))
  // --build=N: the Nth of the renderer's builds (the dev panel's build select).
  if (opts.build !== undefined)
    q.set('build', String(opts.build))
  // --u.name=value: a uniform override, honoured by the bare harness.
  // --def.NAME=value: a #define in every fragment shader the page builds (tools/harness/defines.ts).
  for (const [ k, v ] of Object.entries(opts))
    if (k.startsWith('u.') || k.startsWith('def.'))
      q.set(k, String(v))
  return `${base}/journeys/${slug}?${q}`
}

/**
 * Wait until the seeked frame is on the canvas. data-journey-ready is set only
 * after draw() has returned for that frame, so this cannot race. The attribute
 * sits on the html element, which has no size: `attached`, never `visible`.
 */
export async function waitReady (page: Page): Promise<void> {
  await page.waitForSelector('html[data-journey-ready="1"]', { state: 'attached', timeout: CONFIG.tools.readyMs })
}

/**
 * The instants from `from` to `to` by `step`, each computed rather than
 * accumulated: `t += 0.1` drifts, and a drifted `t` replays a different number
 * of seek steps than the same instant typed into a URL.
 */
export function instants (from: number, to: number, step: number): number[] {
  const out: number[] = []
  for (let i = 0; from + i * step <= to + 1e-9; i++)
    out.push(+(from + i * step).toFixed(6))
  return out
}
