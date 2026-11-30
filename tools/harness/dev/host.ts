// The dev page: the canvas, the GL context and the panel, around a reloadable core.
//
// This file is never reloaded: it owns the context and the console, and the
// core (dev/core.ts) is swapped under it. The URL is the state: every control
// writes the query and the frame is drawn from the query, so a reload of the
// page comes back to the same frame and "copy repro" is the same URL.
//
// A change under src/ arrives over the server's event stream as one of:
//   render  only shader or look files: the renderer is rebuilt, the run is kept
//   full    anything else: the run is re-seeked to the same t, and the renderer rebuilt
//   page    the dev tools themselves: the page reloads
// A build error keeps the last good copy running and is logged.

import { CONFIG } from '𑁦/config/config'
import { createContext } from '𑁦/gl/context'
import type * as Core from './core'
import type { Session } from './core'
import { definesOf } from '../defines'
import type { Place } from '../places'
import { createPanel } from './panel'
import type { Panel, PanelState } from './panel'


const slug  = decodeURIComponent(location.pathname.split('/').filter(Boolean)
  .pop() ?? '')
const stage = document.getElementById('stage') as HTMLElement
const side  = document.getElementById('panel') as HTMLElement

const canvas = document.createElement('canvas')
canvas.id    = 'gl-canvas'
stage.append(canvas)

const gl = createContext(canvas, { preserveDrawingBuffer: true })

let panel: Panel | null      = null
let core: typeof Core | null = null
let session: Session | null  = null
let playing                  = false
let lastWall                 = 0
let lastUrl                  = 0
let reproText                = ''
let queue: Promise<void>     = Promise.resolve()

const origError = console.error
console.error   = (...args: unknown[]) => {
  panel?.note(args.map(String).join(' '), 'error')
  origError(...args)
}

const handlers = {
  scrub: (t: number) => seekTo(t),

  nudge (frames: number) {
    if (session)
      seekTo(session.t + frames * session.dt)
  },

  togglePlay () {
    playing = !playing
    if (playing) {
      lastWall = performance.now()
      lastUrl  = lastWall
      requestAnimationFrame(tick)
    }
    else if (session && core) {
      // Pausing replays the run to the instant on screen, so the URL reproduces the frame exactly.
      core.seek(session, session.t)
      setParam('t', session.t.toFixed(3))
      draw()
    }
    draw()
  },

  jump (place: Place | 'signal') {
    if (!session || !core)
      return
    playing = false
    if (place === 'signal') {
      const limit = CONFIG.tools.dev.scrubSeconds * 2
      const t     = core.onset(session, limit)
      if (t >= limit)
        panel?.note(`no signal loss within ${limit} s`, 'error')
      seekTo(t)
      return
    }

    const t = core.jump(session, place)
    if (t === null)
      panel?.note(`the route does not reach lap ${place.lap}, section ${place.section + 1} within the seek's step cap`, 'error')
    setParam('t', session.t.toFixed(3))
    draw()
  },

  reseek () {
    if (!session || !core)
      return
    core.reseed(session)
    draw()
    panel?.note(`re-seeked the run to t=${session.t.toFixed(3)}`)
  },

  set (key: string, value: string | null) {
    setParam(key, value)
    if (key.startsWith('def.') || key === 'tier' || key === 'build')
      rebuildAndDraw()
    else
      draw()
  },

  reset () {
    for (const [ key ] of [ ...new URLSearchParams(location.search) ])
      if (key.startsWith('u.'))
        setParam(key, null)
    draw()
  },

  copy () {
    const write = navigator.clipboard?.writeText(reproText)
    const done  = () => panel?.note('repro copied: the URL and the wjh shot command')
    if (write)
      write.then(done, () => panel?.note('copy refused by the browser; select the text in the repro block', 'error'))
    else
      panel?.note('no clipboard here; select the text in the repro block', 'error')
  },
}

function readState (): PanelState {
  const q                                 = new URLSearchParams(location.search)
  const overrides: Record<string, string> = {}
  for (const [ key, value ] of q)
    if (key.startsWith('u.'))
      overrides[key] = value
  return {
    t:       session?.t ?? (Number(q.get('t')) || 0),
    heavy:   q.get('heavy') !== '0',
    tier:    q.get('tier') ?? '',
    lod:     q.get('lod') ?? '',
    size:    `${q.get('w') ?? 640}x${q.get('h') ?? 360}`,
    build:   q.get('build') ?? '',
    defines: definesOf(q),
    overrides,
  }
}

/** The URL with one parameter set (or removed), written without a navigation: the query is the state. */
function setParam (key: string, value: string | null): void {
  const url = new URL(location.href)
  if (value === null)
    url.searchParams.delete(key)
  else
    url.searchParams.set(key, value)
  history.replaceState(null, '', url)
}

/** The command that renders the frame on screen, headless, from the same URL's parameters. */
function commandOf (t: number): string {
  const q     = new URLSearchParams(location.search)
  const flags = [ `--t=${t.toFixed(3)}`, `--w=${q.get('w') ?? 640}`, `--h=${q.get('h') ?? 360}` ]
  for (const key of [ 'heavy', 'tier', 'lod', 'build' ])
    if (q.has(key))
      flags.push(`--${key}=${q.get(key)}`)
  for (const [ key, value ] of q)
    if (key.startsWith('u.') || key.startsWith('def.'))
      flags.push(`--${key}=${value}`)
  return `bun run wjh shot ${slug} ${flags.join(' ')}`
}

function draw (): void {
  if (!session || !core || !panel)
    return

  const shown = core.draw(session)
  panel.show(shown, readState(), playing)
  reproText = `${location.href}\n\n${commandOf(shown.t)}`
  panel.repro(reproText)
}

/** Rebuild the renderer from the URL (tier, build, defines) on the next turn, so the status shows first. */
function rebuildAndDraw (): void {
  panel?.status('building the renderer…')
  setTimeout(() => {
    if (session && core) {
      core.rebuild(session)
      draw()
    }
  }, 0)
}

function seekTo (t: number): void {
  if (!session || !core)
    return
  playing = false
  core.seek(session, Math.max(0, t))
  setParam('t', session.t.toFixed(3))
  draw()
}

function tick (now: number): void {
  if (!playing || !session || !core)
    return

  const elapsed = (now - lastWall) / 1000
  lastWall      = now
  core.advance(session, session.t + elapsed * CONFIG.tools.dev.playRate)
  if (now - lastUrl > CONFIG.tools.dev.urlEveryMs) {
    setParam('t', session.t.toFixed(3))
    lastUrl = now
  }
  draw()
  requestAnimationFrame(tick)
}

async function load (version: number): Promise<typeof Core> {
  return await import(`/__dev/core.js?v=${version}`) as typeof Core
}

/** A change from the server: bring the session up to date with the new copy of the core. */
async function reload (kind: string, files: string[], version: number): Promise<void> {
  if (!session)
    return

  const next    = await load(version)
  const journey = await next.definitionOf(slug)
  if (!journey)
    throw new Error(`no definition for ${slug} after the change`)

  core            = next
  session.journey = journey
  if (kind === 'render') {
    next.rebuild(session)
    panel?.note(`${files.join(', ')}: renderer rebuilt, run kept, t=${session.t.toFixed(3)}`)
  }
  else {
    next.reseed(session)
    next.rebuild(session)
    panel?.note(`${files.join(', ')}: run re-seeked to t=${session.t.toFixed(3)}, renderer rebuilt`)
  }
  panel?.describe(next.describe(slug, journey))
  draw()
}

function connect (): void {
  const events     = new EventSource('/__dev/events')
  events.onmessage = (e: MessageEvent<string>) => {
    const msg = JSON.parse(e.data) as { type: string; kind?: string; files?: string[]; version?: number; message?: string }
    queue = queue.then(async () => {
      try {
        if (msg.type === 'page')
          location.reload()
        else if (msg.type === 'error')
          panel?.note(`build failed (kept the last good copy): ${msg.message}`, 'error')
        else if (msg.type === 'change')
          await reload(msg.kind ?? 'full', msg.files ?? [], msg.version ?? 0)
      }
      catch (err) {
        panel?.note(`reload failed: ${String(err)}`, 'error')
      }
    })
  }
}

async function boot (): Promise<void> {
  panel = createPanel(side, handlers)
  if (!gl) {
    panel.note('no WebGL 2 context in this browser', 'error')
    return
  }

  const version = Number(document.body.dataset.version ?? 1)
  core          = await load(version)

  const journey = await core.definitionOf(slug)
  if (!journey) {
    panel.note(`no journey "${slug}" (src/journeys/load.ts)`, 'error')
    return
  }

  session = core.open(slug, canvas, gl, journey)
  panel.describe(core.describe(slug, journey))
  draw()
  connect()
  window.addEventListener('keydown', e => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)
      return
    if (e.code === 'Space') {
      e.preventDefault()
      handlers.togglePlay()
    }
    else if (e.code === 'ArrowLeft')
      handlers.nudge(-1)
    else if (e.code === 'ArrowRight')
      handlers.nudge(1)
  })
}

boot().catch(err => panel?.note(String(err?.stack ?? err), 'error'))
