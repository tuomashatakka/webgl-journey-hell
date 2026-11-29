// Builds of one renderer, heaviest first, and the one to build here.

import { noteGlFailure, takeGlFailure } from '𑁦/gl/program'
import { detectDevice } from '𑁦/quality/device'
import { readDebugParams } from '𑁦/web/debugParams'

/**
 * The first build that links, from the first one this device is known to
 * manage. Phones start at `mobileFrom`; anything else at the full build.
 *
 * A build that fails with the context lost has taken this device's GPU down:
 * nothing more can link until the context comes back, and when it does (the
 * engine rebuilds on restore) the chain must start past it, or it loses the
 * context again, forever. Remembered across reloads too, because a browser that
 * loses a context to the same page twice may block WebGL on it.
 */
export function firstThatLinks<T> (
  gl: WebGL2RenderingContext,
  builds: readonly string[],
  make: (source: string, tag: string) => T | null,
  mobileFrom = 0,
): T | null {
  const chain              = startsLite() ? builds.slice(mobileFrom) : builds
  const key                = `wjh.gl.from.${chain.map(b => b.length).join('.')}`
  const failures: string[] = []
  for (let i = recall(key); i < chain.length; i++) {
    const tag   = `build ${i + 1}/${chain.length}`
    const built = make(chain[i], tag)
    if (built)
      return built
    failures.push(takeGlFailure() ?? `${tag} failed`)
    if (gl.isContextLost()) {
      remember(key, i + 1)
      failures.push('context lost')
      break
    }
  }
  noteGlFailure(`${failures.join(' · ')} · ${gpuName(gl)}`)
  return null
}

/** `?diag=1`: link every named build and say which did, drawing nothing. */
export function diagnosing (): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).get('diag') === '1'
}

/** Link every probe build with `make`, release it, and put the verdicts on the failure screen. */
export function probeBuilds (
  gl: WebGL2RenderingContext,
  probe: readonly (readonly [string, string])[],
  make: (source: string, tag: string) => { dispose(): void } | null,
): void {
  const results = probe.map(([ name, source ]) => {
    const built = make(source, name)
    built?.dispose()
    takeGlFailure()
    return `${name} ${built ? 'OK' : gl.isContextLost() ? 'LOST' : 'FAIL'}`
  })
  noteGlFailure(`diag: ${results.join(' · ')} · ${gpuName(gl)}`)
}

/**
 * Whether this device starts at the lite builds: a phone or a GPU fit only for
 * tier 0. A frozen `?t=` frame starts at the full build wherever it runs, so the
 * same URL is the same program everywhere; `?tier=0` asks for the lite path.
 */
function startsLite (): boolean {
  const d = readDebugParams()
  if (d.tier !== null)
    return d.tier === 0
  return d.t === null && detectDevice().lite
}

function recall (key: string): number {
  try {
    return Number(localStorage.getItem(key)) || 0
  }
  catch {
    return 0
  }
}

function remember (key: string, from: number): void {
  try {
    localStorage.setItem(key, String(from))
  }
  catch {
    // private mode: the next reload will find out again
  }
}

/** What the GPU calls itself, where the browser will say. */
function gpuName (gl: WebGL2RenderingContext): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  if (gl.isContextLost())
    return 'GPU unknown (context lost)'
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
}
