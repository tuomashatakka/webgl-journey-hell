// What the bare harness (entry.ts) and the dev harness (dev/core.ts) share: the
// frame's inputs, the query's uniform overrides, the readback and the signal's
// onset. Both run a journey exactly as the shell does, so both read these from
// one place; a second copy would be the harness lying about the page.

import type { JourneyDefinition } from '𐕣/journey/definition'
import type { RendererSpec } from '𐕣/journey/render'
import type { DebugParams } from '𐕣/web/debugParams'
import type { FrameInputs } from '𐕣/journey/frame'
import { createRun } from '𐕣/journey/run'
import { seekSimulation } from '𐕣/journey/seek'
import { CONFIG } from '𐕣/config/config'
import { qualityForTier } from '𐕣/quality/tiers'


/**
 * ?u.uName=1.5 (or =1,2,3 for a vector) overrides one uniform after the seek —
 * for bisecting a frame: hold everything else, change one input.
 */
export function withOverrides (custom: Record<string, number | number[]>, search: string = location.search): Record<string, number | number[]> {
  for (const [ key, value ] of new URLSearchParams(search))
    if (key.startsWith('u.')) {
      const v              = value.split(',').map(Number)
      custom[key.slice(2)] = v.length === 1 ? v[0] : v
    }
  return custom
}

/**
 * What every frame is drawn with besides time and uniforms. heavyEffects
 * defaults on for a desktop (𐕣/quality/settings), so the harness does too;
 * ?heavy=0 renders the cheap branches and ?tier=0 a phone's budgets.
 */
export function frameInputs (d: DebugParams, search: string = location.search): FrameInputs {
  return {
    heavy:        new URLSearchParams(search).get('heavy') === '0' ? 0 : 1,
    lod:          d.lod ?? 1,
    pointer:      d.pointer ? { x: d.pointer[0], y: d.pointer[1] } : { x: 0, y: 0 },
    quality:      qualityForTier(d.tier ?? 2),
    checkerboard: false,
    premarch:     d.premarch === true,
    pinned:       true,
  }
}

/**
 * The render spec the query asks for. ?build=N (dev panel, `wjh shot --build=N`)
 * keeps only the Nth of a renderer's builds, heaviest first, so that build is
 * the one that is compiled and drawn; a renderer without builds is unchanged.
 */
export function renderFor (journey: JourneyDefinition, search: string = location.search): RendererSpec {
  const raw        = new URLSearchParams(search).get('build')
  const { builds } = journey.render
  if (raw === null || !builds?.length)
    return journey.render

  const index = Math.min(Math.max(0, Math.floor(Number(raw))), builds.length - 1)
  return { ...journey.render, builds: [ builds[index] ], mobileFrom: 0 }
}

/** The canvas's pixels as base64 RGBA, bottom row first, the way readPixels hands them over. */
export function readRgba (gl: WebGLRenderingContext | WebGL2RenderingContext, canvas: HTMLCanvasElement): string {
  const px = new Uint8Array(canvas.width * canvas.height * 4)
  gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, px)

  let text = ''
  for (let i = 0; i < px.length; i += 0x8000)
    text += String.fromCharCode(...px.subarray(i, i + 0x8000))
  return btoa(text)
}

/**
 * The instant the signal starts to go: the first step at which the journey has
 * been in its ending for longer than the grace it is given. `limit` if it never
 * is. Walked at the seek's own timestep, like everything else here.
 */
export function signalOnset (journey: JourneyDefinition, dt: number, limit: number): number {
  const run = createRun(journey)
  for (let time = dt; time < limit; time += dt) {
    run.step(dt, time)
    if (run.marks(time).signalAge > CONFIG.signal.graceSeconds)
      return time
  }
  return limit
}

/** Replay a fresh run of `journey` to `t` with the seek's own steps; the run is returned, seeked. */
export function seededRun (journey: JourneyDefinition, t: number, dt: number) {
  const run = createRun(journey)
  seekSimulation(run, t, dt)
  return run
}
