// Drive a journey from the command line, deterministically.
//
// Every subcommand here is built on the ?t= seek (see lib/debugParams): the
// journey replays its simulation to an exact instant and holds there, so a shot
// taken now and the same shot taken next week are the same pixels. Nothing in
// this file sleeps waiting for a journey to reach a section — it asks for the
// moment it wants.
//
//   bun run dev                      # in another shell
//   node tools/journey.mjs <cmd> …
//
//   shot   natatorium --t=30 --out=/tmp/a.png
//   film   natatorium --from=26 --to=34 --step=0.5 --out=/tmp/film
//   probe  natatorium --from=0 --to=60 --step=2 [--json]
//   probe  natatorium --bare --check     # against baselines/probe/natatorium.json; exit 1 on any change
//   probe  natatorium --bare --update    # rewrite that baseline
//   scan   natatorium --from=0 --to=60 --step=0.25 [--top=15]
//   uv     natatorium --t=30
//   hud    natatorium --from=0 --to=60 --step=2
//   fps    natatorium --at=11,24,48 --w=1200 --h=760
//   contact loop-line --from=0 --to=120 --step=10 [--cols=4] --out=/tmp/sheet.jpg
//   glsl   loop-line                  # compile every program, print errors, exit 1 on any
//
// `--bare` skips the dev server entirely: tools/harness/serve.mjs bundles the
// journey's own renderer and simulation with bun and serves them on a plain
// canvas, speaking the same ?t= / data-journey-ready protocol. It covers every
// journey, and is what to reach for when the question is "what does this frame
// look like" rather than "does the route work". Under --bare one page is held
// for the whole run and asked for each further instant (`__harnessSeek`): the
// shader compiles once instead of once per instant, which is most of the cost. `contact` is the cheap way to look: one image, a
// grid of small frames, each labelled with its time and section.
//
// `scan` is the one worth knowing about. It walks time in small increments and
// measures how much the image changed between neighbouring frames. A journey is
// continuous, so that delta should be small and smooth; a spike means something
// popped — a material switching, a block vanishing, a light changing frame — and
// the timestamp it prints is exactly where to point `shot` next.
//
// `uv` samples texture-space statistics rather than pixels: it is for the class
// of bug where the image is *stable* but wrong, e.g. tiles stretched into
// streaks because a surface picked the wrong projection axis.
//
// `hud` measures the DOM overlays rather than the canvas, because they are laid
// out by CSS and CSS is not on the journey's clock. It prints each overlay's box
// per timestamp and flags any that moves, which is the only reliable way to tell
// an overlay that is genuinely drifting from one that merely looks like it is
// because the picture behind it changed.

import { chromium } from 'playwright-core'

import { mkdir, readFile, writeFile } from 'node:fs/promises'

import path from 'node:path'

import { startHarness } from './harness/serve.mjs'

import { CONFIG } from '../src/packages/config/config.ts'

import { findChromium, glArgs } from './chromium.mjs'

// Reassigned by --bare to the in-process harness.
let BASE = process.env.JOURNEY_BASE_URL ?? `${CONFIG.tools.devOrigin}${CONFIG.site.basePath}`

const DEF_W = CONFIG.tools.defaultWidth

const DEF_H = CONFIG.tools.defaultHeight

// Every fixed piece of chrome, and what each is anchored to. An overlay that
// moves between two timestamps is a layout bug; one that stays put is not, no
// matter what the frame behind it did.
// #journey-transport is deliberately absent: every command here drives `?t=`,
// and the transport hides itself in frozen mode so the seek stays a pure
// function of the URL. A gate that can never pass is noise, so it is not one.
// The section headings are absent for the same reason (and are a full-viewport
// canvas besides: fixed by construction).
const HUD_IDS = CONFIG.tools.hudIds

const COMMANDS = {
  shot:    cmdShot,
  film:    cmdFilm,
  probe:   cmdProbe,
  scan:    cmdScan,
  uv:      cmdUv,
  hud:     cmdHud,
  fps:     cmdFps,
  contact: cmdContact,
  glsl:    cmdGlsl,
}

const { cmd, journey, opts } = parseArgs(process.argv.slice(2))

if (!COMMANDS[cmd] || !journey) {
  console.error('usage: node tools/journey.mjs <shot|film|probe|scan|uv|hud|fps|contact|glsl> <journey> [--bare] [--opts]')
  process.exit(1)
}

let harness = null

// The harness page the run is holding, keyed by its URL without `t`: another
// instant with the same everything-else is a redraw on that page, not a load.
let heldKey = null

if (flag(opts.bare, false)) {
  harness = await startHarness()
  BASE    = harness.url
}

try {
  await withBrowser(page => COMMANDS[cmd](page, journey, opts))
}
finally {
  await harness?.close()
}

function num (v, d) {
  return v === undefined ? d : Number(v)
}

function hudFn (ids) {
  return ids.map(id => {
    const el = document.getElementById(id)
    if (!el)
      return { id, present: false }

    const r = el.getBoundingClientRect()
    return {
      id,
      present: true,
      text:    (el.textContent ?? '').trim(),
      // The CENTRE is what the eye tracks, and for a centred overlay it is the
      // thing that is supposed to be invariant while the width is not.
      cx:      +((r.left + r.right) / 2).toFixed(1),
      cy:      +((r.top + r.bottom) / 2).toFixed(1),
      w:       +r.width.toFixed(1),
      h:       +r.height.toFixed(1),
    }
  })
}

// Flags arrive as STRINGS, and "0" is truthy in JavaScript — so `opts.hud ? …`
// answered yes to --hud=0 and every "clean plate" ever taken with it came back
// with the whole HUD still on it. Anything that reads as an off-switch is off.
function flag (v, d) {
  return v === undefined ? d : !(/^(0|false|no|off)$/i).test(String(v))
}

function parseArgs (argv) {
  const [ cmd, journey, ...rest ] = argv
  const opts                      = {}
  for (const a of rest) {
    const m = (/^--([^=]+)(?:=(.*))?$/).exec(a)
    if (m)
      opts[m[1]] = m[2] === undefined ? true : m[2]
  }
  return { cmd, journey, opts }
}

function url (journey, t, opts, extra = {}) {
  const q = new URLSearchParams({
    t:     String(t),
    w:     String(num(opts.w, DEF_W)),
    h:     String(num(opts.h, DEF_H)),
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
  // the quality ladder (web/debugParams).
  for (const k of [ 'tier', 'lod' ])
    if (opts[k] !== undefined)
      q.set(k, String(opts[k]))
  // --u.uName=value: a uniform override, honoured by the bare harness.
  for (const [ k, v ] of Object.entries(opts))
    if (k.startsWith('u.'))
      q.set(k, String(v))
  return `${BASE}/journeys/${journey}?${q}`
}

/**
 * Seek to `t` and wait for the frame to actually be on the canvas.
 *
 * The wait is on data-journey-ready, which the page sets only after draw() has
 * returned for the seeked frame — so this cannot race, and it does not need a
 * timeout guess. That attribute existing is the whole reason this file can be
 * short.
 */
async function seek (page, journey, t, opts, extra) {
  const target = url(journey, t, opts, extra)
  const key    = target.replace(/([?&])t=[^&]*/, '$1')
  if (harness && key === heldKey)
    await page.evaluate(time => window.__harnessSeek(time), t)
  else {
    await page.goto(target, { waitUntil: 'commit' })
    await page.waitForSelector('html[data-journey-ready="1"]', { state: 'attached', timeout: 60_000 })
    heldKey = harness && await page.evaluate(() => typeof window.__harnessSeek === 'function') ? key : null
  }

  const dbg = await page.evaluate(() => window.__journeyDebug)
  // The bare harness collects console.error into a list; a failed compile there
  // still produces a frame (black), so the list is the only way to know.
  const errs = await page.evaluate(() => window.__harnessErrors ?? [])
  for (const e of errs.splice(0))
    console.error(`  [harness] ${e.slice(0, 2000)}`)
  return dbg
}

/**
 * The instants from `from` to `to` by `step`, each computed rather than
 * accumulated: `t += 0.1` drifts, and a drifted `t` replays a different number
 * of seek steps than the same instant typed into a URL.
 */
function instants (from, to, step) {
  const out = []
  for (let i = 0; from + i * step <= to + 1e-9; i++)
    out.push(+(from + i * step).toFixed(6))
  return out
}

// NOTE: these run in the page, so they are passed to evaluate() as real
// functions and serialised by Playwright. Passing them as strings looks
// equivalent and is not — a string is evaluated as an *expression*, which
// yields the function without calling it, and evaluate() then tries to send a
// function back across the bridge and quietly resolves undefined.

/** Mean luminance, clipping counts, and a small plate for frame comparison. */
function statsFn () {
  const c = document.querySelector('canvas')
  // A canvas hands back only the context it was created with, so asking for
  // 'webgl' on a WebGL2 journey (the rasterized ones) returns null. Try the
  // newer one first and fall back, rather than assuming every journey is a
  // full-screen quad -- which stopped being true with loop-line.
  const gl = c.getContext('webgl2') || c.getContext('webgl')
  const w  = c.width,
    h      = c.height
  const px = new Uint8Array(w * h * 4)
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)

  let sum = 0,
    dark  = 0,
    blown = 0,
    rSum  = 0,
    gSum  = 0,
    bSum  = 0
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i],
      g     = px[i + 1],
      b     = px[i + 2]
    rSum += r; gSum += g; bSum += b

    const l = (r + g + b) / 3
    sum += l
    if (l < 4)
      dark++
    if (l > 250)
      blown++
  }

  const n = w * h
  return {
    mean:  sum / n,
    r:     rSum / n,
    g:     gSum / n,
    b:     bSum / n,
    dark:  dark / n,
    blown: blown / n,
    // Base64 of a downsampled grey plate, for frame-to-frame comparison. Full
    // resolution would be accurate and far too slow to ship between processes.
    plate: (() => {
      const S   = 48
      const out = new Uint8Array(S * S)
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const sx       = Math.floor(x * w / S),
            sy           = Math.floor(y * h / S)
          const i        = (sy * w + sx) * 4
          out[y * S + x] = (px[i] + px[i + 1] + px[i + 2]) / 3
        }
      return Array.from(out)
    })(),
  }
}

async function withBrowser (fn) {
  const browser = await chromium.launch({
    executablePath: await findChromium(),
    // Compare plates only within one backend: SwiftShader and a real GPU agree
    // on what is in the frame but not on the last bit of every colour.
    args:           glArgs(),
  })
  try {
    const page = await browser.newPage()
    page.on('pageerror', e => console.error('  [pageerror]', e.message))
    page.on('console', m => {
      if (m.type() === 'error')
        console.error('  [console]', m.text().slice(0, 300))
    })
    return await fn(page)
  }
  finally {
    await browser.close()
  }
}

// --- commands --------------------------------------------------------------

async function cmdShot (page, journey, opts) {
  const t   = num(opts.t, 0)
  const dbg = await seek(page, journey, t, opts)
  const out = opts.out ?? `/tmp/${journey}-${t}.png`
  await mkdir(path.dirname(out), { recursive: true })
  // --full grabs the page, chrome and all, which is the only way to see the DOM
  // overlays; the default is the canvas alone so a plate is just the picture.
  await (opts.full ? page : page.locator('canvas')).screenshot({ path: out })
  console.log(`t=${t}  ${dbg.label}  ${dbg.width}x${dbg.height}  -> ${out}`)
}

async function cmdFilm (page, journey, opts) {
  const from = num(opts.from, 0)
  const to   = num(opts.to, from + 10)
  const step = num(opts.step, 1)
  const dir  = opts.out ?? `/tmp/${journey}-film`
  await mkdir(dir, { recursive: true })

  for (const t of instants(from, to, step)) {
    const dbg  = await seek(page, journey, t, opts)
    const name = `${String(t.toFixed(2)).padStart(8, '0')}.png`
    await page.locator('canvas').screenshot({ path: path.join(dir, name) })
    console.log(`  t=${t.toFixed(2)}  ${dbg.label}`)
  }
  console.log(`-> ${dir}`)
}

async function cmdProbe (page, journey, opts) {
  const range = opts.check || opts.update ? CONFIG.tools.probe : {}
  const from  = num(opts.from, range.from ?? 0)
  const to    = num(opts.to, range.to ?? 60)
  const step  = num(opts.step, range.step ?? 2)
  const rows  = []

  for (const t of instants(from, to, step)) {
    const dbg = await seek(page, journey, t, opts)
    const st  = await page.evaluate(statsFn)
    rows.push({ t:        +t.toFixed(2),
      label:    dbg.label,
      mean:     +st.mean.toFixed(1),
      dark:     +st.dark.toFixed(3),
      blown:    +st.blown.toFixed(4),
      uniforms: dbg.uniforms })
  }

  if (opts.check || opts.update)
    return probeBaseline(journey, rows, opts)
  if (opts.json) {
    console.log(JSON.stringify(rows, null, 2))
    return
  }
  console.log('    t  label                    mean   dark  blown')
  for (const r of rows)
    console.log(`${String(r.t).padStart(5)}  ${r.label.padEnd(22)} ${String(r.mean).padStart(6)} ` +
                `${String(r.dark).padStart(6)} ${String(r.blown).padStart(6)}`)
}

/**
 * The committed baseline: `--update` rewrites it, `--check` prints each row
 * that moved — which statistics, which uniforms, the label — and exits 1. A
 * refactor is a run with nothing printed. Compare like with like: the
 * baselines are SwiftShader's, taken under --bare.
 */
async function probeBaseline (journey, rows, opts) {
  const file = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'baselines', 'probe', `${journey}.json`)
  if (opts.update) {
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, `${JSON.stringify(rows, null, 2)}\n`)
    console.log(`${journey}: ${rows.length} rows -> baselines/probe/${journey}.json`)
    return
  }

  const was   = JSON.parse(await readFile(file, 'utf8'))
  let changed = 0
  for (const row of rows) {
    const old = was.find(r => r.t === row.t)
    const why = probeDiff(old, row)
    if (!why.length)
      continue
    changed += 1
    console.log(`  t=${String(row.t).padStart(6)}  ${why.join('  ')}`)
  }
  console.log(changed ? `${journey}: ${changed} of ${rows.length} rows changed` : `${journey}: all ${rows.length} rows identical`)
  process.exitCode = changed ? 1 : process.exitCode
}

function probeDiff (old, row) {
  if (!old)
    return [ 'not in the baseline' ]

  const why = []
  if (old.label !== row.label)
    why.push(`label "${old.label}" -> "${row.label}"`)
  for (const k of [ 'mean', 'dark', 'blown' ])
    if (old[k] !== row[k])
      why.push(`${k} ${old[k]} -> ${row[k]}`)

  const keys  = [ ...new Set([ ...Object.keys(old.uniforms ?? {}), ...Object.keys(row.uniforms ?? {}) ]) ]
  const moved = keys.filter(k => JSON.stringify(old.uniforms?.[k]) !== JSON.stringify(row.uniforms?.[k]))
  if (moved.length)
    why.push(`uniforms ${moved.join(',')}`)
  if (!why.length && JSON.stringify(Object.keys(old.uniforms ?? {})) !== JSON.stringify(Object.keys(row.uniforms ?? {})))
    why.push('uniform order')
  return why
}

/**
 * Walk time finely and report where the image jumps.
 *
 * The delta is mean absolute difference between successive downsampled plates,
 * normalised by the step so that it reads as "change per second" and can be
 * compared across different --step values. Camera motion produces a broad,
 * roughly constant baseline; a discontinuity produces a spike several times it.
 */
async function cmdScan (page, journey, opts) {
  const from = num(opts.from, 0)
  const to   = num(opts.to, 60)
  const step = num(opts.step, 0.25)
  const top  = num(opts.top, 15)

  const samples = []
  let prev = null

  for (const t of instants(from, to, step)) {
    const dbg = await seek(page, journey, t, opts)
    const st  = await page.evaluate(statsFn)

    let delta = 0
    if (prev) {
      let acc = 0
      for (let i = 0; i < st.plate.length; i++)
        acc += Math.abs(st.plate[i] - prev[i])
      delta = acc / st.plate.length / step
    }
    samples.push({ t: +t.toFixed(3), label: dbg.label, delta: +delta.toFixed(2), mean: +st.mean.toFixed(1) })
    prev = st.plate
  }

  const deltas = samples.slice(1).map(s => s.delta)
    .sort((a, b) => a - b)
  const median = deltas[Math.floor(deltas.length / 2)] || 0

  console.log(`baseline (median) delta/s: ${median.toFixed(2)}`)
  console.log(`\nworst ${top} discontinuities:`)
  console.log('       t  label                   delta/s  xBaseline')
  for (const s of [ ...samples.slice(1) ].sort((a, b) => b.delta - a.delta).slice(0, top))
    console.log(`${String(s.t).padStart(8)}  ${s.label.padEnd(22)} ${String(s.delta).padStart(8)}` +
                `  ${(s.delta / (median || 1)).toFixed(1)}x`)

  if (opts.json)
    await writeFile(opts.json === true ? '/tmp/scan.json' : opts.json,
                    JSON.stringify(samples, null, 2))
}

/**
 * Texture-space sanity, for when the image is stable but looks wrong.
 *
 * Reports local contrast in narrow horizontal and vertical bands. Tile is a grid
 * of roughly square cells, so a healthy surface has comparable detail on both
 * axes; a surface projected onto the wrong plane smears into stripes and one of
 * the two collapses. The ratio is the tell, not either number alone.
 */
function uvFn () {
  const c = document.querySelector('canvas')
  // A canvas hands back only the context it was created with, so asking for
  // 'webgl' on a WebGL2 journey (the rasterized ones) returns null. Try the
  // newer one first and fall back, rather than assuming every journey is a
  // full-screen quad -- which stopped being true with loop-line.
  const gl = c.getContext('webgl2') || c.getContext('webgl')
  const w  = c.width,
    h      = c.height
  const px = new Uint8Array(w * h * 4)
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)

  const L = (x, y) => {
    const i = (y * w + x) * 4; return (px[i] + px[i + 1] + px[i + 2]) / 3
  }
  let hAcc = 0,
    vAcc   = 0,
    n      = 0
  for (let y = 2; y < h - 2; y += 2)
    for (let x = 2; x < w - 2; x += 2) {
      hAcc += Math.abs(L(x + 1, y) - L(x - 1, y))
      vAcc += Math.abs(L(x, y + 1) - L(x, y - 1))
      n++
    }
  return { hDetail: hAcc / n, vDetail: vAcc / n, ratio: hAcc / n / Math.max(vAcc / n, 1e-6) }
}

async function cmdHud (page, journey, opts) {
  const from = num(opts.from, 0)
  const to   = num(opts.to, 60)
  const step = num(opts.step, 2)
  const rows = []

  for (const t of instants(from, to, step)) {
    const dbg = await seek(page, journey, t, { ...opts, hud: true })
    rows.push({ t: +t.toFixed(2), label: dbg.label, els: await page.evaluate(hudFn, HUD_IDS) })
  }

  if (opts.json) {
    console.log(JSON.stringify(rows, null, 2))
    return
  }

  for (const id of HUD_IDS) {
    const seen = rows.map(r => ({ t: r.t, label: r.label, e: r.els.find(x => x.id === id) }))
      .filter(x => x.e && x.e.present)
    if (!seen.length) {
      console.log(`${id.padEnd(15)} absent`)
      continue
    }

    const xs    = seen.map(x => x.e.cx)
    const ys    = seen.map(x => x.e.cy)
    const dx    = Math.max(...xs) - Math.min(...xs)
    const dy    = Math.max(...ys) - Math.min(...ys)
    const moves = dx > 0.5 || dy > 0.5
    console.log(`${id.padEnd(15)} ${moves ? 'MOVES' : 'fixed'}  centre drift  x ${dx.toFixed(1)}px  y ${dy.toFixed(1)}px`)
    if (moves)
      for (const x of seen)
        console.log(`    t=${String(x.t).padStart(5)}  cx ${String(x.e.cx).padStart(7)}  cy ${String(x.e.cy).padStart(6)} ` +
                    ` w ${String(x.e.w).padStart(6)}  ${x.e.text}`)
  }
}

// Frames per second at a held instant. The journey caps itself at 60 by default
// (frameLoopManager), so use --res/--w/--h to take the cap off and measure what
// the shader actually costs: a locked 60 tells you it is affordable, not by how
// much. Held rather than moving, so the number belongs to one place on the route.
async function cmdFps (page, journey, opts) {
  const ms = num(opts.ms, 2000)
  for (const t of String(opts.at ?? '0').split(',')
    .map(Number)) {
    // loop=1: the bare harness draws a held frame once and then idles at the
    // display's rate, which says nothing; with it the frame is drawn every tick.
    const dbg = await seek(page, journey, t, opts, { loop: '1' })
    const fps = await page.evaluate(d => new Promise(res => {
      let n = 0
      const t0   = performance.now()
      const loop = () => {
        n++

        const el = performance.now() - t0
        if (el < d)
          requestAnimationFrame(loop)
        else
          res(n / (el / 1000))
      }
      requestAnimationFrame(loop)
    }), ms)
    console.log(`t=${String(t).padStart(5)}  ${dbg.label.padEnd(22)} ${fps.toFixed(1)} fps  ${dbg.width}x${dbg.height}`)
  }
}

async function cmdUv (page, journey, opts) {
  const t   = num(opts.t, 0)
  const dbg = await seek(page, journey, t, opts)
  const uv  = await page.evaluate(uvFn)
  console.log(`t=${t}  ${dbg.label}`)
  console.log(`  horizontal detail ${uv.hDetail.toFixed(2)}`)
  console.log(`  vertical detail   ${uv.vDetail.toFixed(2)}`)
  console.log(`  h/v ratio         ${uv.ratio.toFixed(2)}   (far from 1.0 = smeared on one axis)`)
}

/**
 * A contact sheet: many instants, one image. The token-cheap way to look at a
 * journey — a dozen sections in a single picture, each tile labelled with its
 * time and HUD label, so "does every section read as itself" is one glance.
 * Times come from --at=a,b,c or --from/--to/--step.
 */
async function cmdContact (page, journey, opts) {
  const times = opts.at
    ? String(opts.at).split(',')
      .map(Number)
    : instants(num(opts.from, 0), num(opts.to, 60), num(opts.step, 10))
  const cols  = num(opts.cols, 4)
  const tiles = []
  for (const t of times) {
    const dbg  = await seek(page, journey, t, opts)
    const data = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'))
    tiles.push({ t, label: dbg.label, data })
    console.log(`  t=${String(t).padStart(7)}  ${dbg.label}`)
  }

  const sheet = await page.evaluate(async ({ tiles, cols }) => {
    const imgs = await Promise.all(tiles.map(tile => new Promise(res => {
      const im  = new Image()
      im.onload = () => res(im)
      im.src    = tile.data
    })))
    const w  = imgs[0].width,
      h      = imgs[0].height,
      rows   = Math.ceil(imgs.length / cols)
    const c  = document.createElement('canvas')
    c.width  = cols * w + (cols + 1) * 2
    c.height = rows * h + (rows + 1) * 2

    const g     = c.getContext('2d')
    g.fillStyle = '#111'
    g.fillRect(0, 0, c.width, c.height)
    imgs.forEach((im, i) => {
      const x = 2 + i % cols * (w + 2),
        y     = 2 + Math.floor(i / cols) * (h + 2)
      g.drawImage(im, x, y)

      const text  = `${tiles[i].t}s  ${tiles[i].label}`
      g.font      = `${Math.max(9, Math.round(h / 16))}px monospace`
      g.fillStyle = 'rgba(0,0,0,0.6)'
      g.fillRect(x, y + h - Math.round(h / 11), w, Math.round(h / 11))
      g.fillStyle = '#fff'
      g.fillText(text, x + 4, y + h - Math.round(h / 40))
    })
    return c.toDataURL('image/jpeg', 0.82)
  }, { tiles, cols })

  const out = opts.out ?? `/tmp/${journey}-contact.jpg`
  await mkdir(path.dirname(out), { recursive: true })
  await writeFile(out, Buffer.from(sheet.split(',')[1], 'base64'))
  console.log(`-> ${out}`)
}

/**
 * Compile check. Loads one instant and reports every console error the page
 * raised while building its programs — a shader that fails to compile still
 * leaves a (black) frame behind, so pixels alone cannot tell you. Exits 1 on
 * any error, so it can gate a commit.
 */
async function cmdGlsl (page, journey, opts) {
  const errors = []
  page.on('console', m => {
    if (m.type() === 'error')
      errors.push(m.text())
  })

  const dbg     = await seek(page, journey, num(opts.t, 0), { w: 64, h: 40, ...opts })
  const harness = await page.evaluate(() => window.__harnessErrors ?? [])
  const all     = [ ...new Set([ ...errors, ...harness ]) ]
  if (all.length) {
    console.log(`${journey}: ${all.length} error(s)`)
    process.exitCode = 1
  }
  else
    console.log(`${journey}: ok  (${dbg.label})`)
}
