import path from 'node:path'
import type { Page } from 'playwright-core'
import { launch } from '../browser'
import type { Command } from '../command'
import { devBase } from '../journey'
import { ROOT } from '../paths'

/**
 * The README's screenshots of the app chrome, assets/screenshots/app-*.png. Needs
 * the dev server (`bun run dev`): the chrome is the Next app, not the harness.
 */
export const ui: Command = {
  name:    'ui',
  summary: 'the README\'s screenshots of the app chrome (needs bun run dev)',
  usage:   'wjh ui',
  run,
}

const DESK  = { width: 1280, height: 800 }
const PHONE = { width: 390, height: 844 }

interface Viewport {
  width:  number
  height: number
}

async function run (): Promise<void> {
  const out  = path.join(ROOT, 'assets/screenshots')
  const base = devBase()

  await shot(DESK, 'app-index', out, async p => {
    await p.goto(base); await p.waitForTimeout(3000); await p.hover('a[href*="journeys/stairwell"]').catch(() => {}); await p.waitForTimeout(3000)
  })
  await shot(DESK, 'app-journey', out, p => journey(p, base))
  await shot(DESK, 'app-tooltip', out, async p => {
    await journey(p, base); await p.hover('#fullscreen-btn'); await p.waitForTimeout(800)
  })
  await shot(DESK, 'app-settings', out, async p => {
    await journey(p, base); await p.click('#settings-btn'); await p.waitForTimeout(800)
  })
  await shot(PHONE, 'app-phone', out, p => journey(p, base), { mobile: true })
}

async function journey (p: Page, base: string): Promise<void> {
  await p.goto(`${base}/journeys/natatorium`)
  // data-journey-ready is a debug-mode signal; a live page is waited out past its opening.
  await p.waitForSelector('#gl-canvas')
  await p.waitForTimeout(12_000)
  await p.mouse.move(640, 400)
}

async function shot (vp: Viewport, name: string, out: string, fn: (p: Page) => Promise<void>, { mobile = false } = {}): Promise<void> {
  const session = await launch({ mobile })
  const p       = await session.newPage({ viewport: vp, deviceScaleFactor: 2 })
  p.on('pageerror', e => console.error(name, e.message))
  try {
    await fn(p)
    await p.screenshot({ path: `${out}/${name}.png` })
    console.log('ok', name)
  }
  finally {
    await session.close()
  }
}
