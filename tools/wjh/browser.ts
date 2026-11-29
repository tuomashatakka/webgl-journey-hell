// The one browser launcher. Built on tools/chromium.mjs, which finds a full
// Chromium (never the headless shell: it has no GPU process) and picks the GL
// backend, so every tool gets the same browser and the same flags.

import { chromium } from 'playwright-core'
import type { Browser, Page } from 'playwright-core'
import { findChromium, glArgs } from '../chromium.mjs'


const PHONE = {
  isMobile:          true,
  hasTouch:          true,
  userAgent:         'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  viewport:          { width: 390, height: 844 },
  deviceScaleFactor: 3,
}

export type GlMode = 'gpu' | 'swiftshader'

export interface LaunchOptions {

  /** The GL backend; default from JOURNEY_GL, else SwiftShader on Linux. */
  gl?: GlMode

  /** Every page is a phone: Playwright's isMobile, touch, and a phone user agent. */
  mobile?: boolean
}

export interface PageOptions {
  viewport?:          { width: number, height: number }
  deviceScaleFactor?: number

  /** Written to localStorage before any page script runs (the settings panel reads it). */
  storage?: { key: string, value: unknown }
}

export interface Launched {
  browser: Browser

  /** A page in a context of its own. Close it with `page.context().close()`. */
  newPage: (options?: PageOptions) => Promise<Page>
  close:   () => Promise<void>
}

export async function launch ({ gl, mobile = false }: LaunchOptions = {}): Promise<Launched> {
  const browser = await chromium.launch({ executablePath: await findChromium(), args: glArgs(gl) })
  return {
    browser,
    newPage: async (options: PageOptions = {}) => {
      const context = await browser.newContext({
        ...mobile ? PHONE : {},
        ...options.viewport ? { viewport: options.viewport } : {},
        ...options.deviceScaleFactor ? { deviceScaleFactor: options.deviceScaleFactor } : {},
      })
      if (options.storage) {
        const { key, value } = options.storage
        await context.addInitScript(seed => localStorage.setItem(seed.key, seed.value), { key, value: JSON.stringify(value) })
      }
      return context.newPage()
    },
    close: () => browser.close(),
  }
}
