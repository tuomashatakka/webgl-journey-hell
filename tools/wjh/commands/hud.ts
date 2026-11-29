import { flag, num } from '../args'
import type { Cli, Opts } from '../args'
import type { Command } from '../command'
import { CONFIG } from '𑁦/config/config'
import { instants, slugOf } from '../journey'
import { withSession } from '../session'

// The DOM overlays hud measures. Chrome is laid out by CSS and CSS is not on the
// journey's clock, so the overlays are measured as boxes, not pixels. #journey-transport
// is absent on purpose: every command drives `?t=`, and the transport hides
// itself in frozen mode.
const HUD_IDS = CONFIG.tools.hudIds

/**
 * Measures the DOM overlays rather than the canvas: each one's box per instant,
 * flagging any that moves. The only reliable way to tell an overlay that is
 * drifting from one that merely looks like it, because the picture behind moved.
 * The overlays are the app's chrome, which the bare harness does not draw, so
 * this seeks the dev server unless --bare is given explicitly.
 */
export const hud: Command = {
  name:    'hud',
  summary: 'the DOM overlays\' boxes per instant; flags any that move (dev server)',
  usage:   'wjh hud <slug> [--from=0 --to=60 --step=2] [--json] [--bare]',
  run,
}

interface El {
  id:      string
  present: boolean
  text?:   string
  cx?:     number
  cy?:     number
  w?:      number
  h?:      number
}

async function run (cli: Cli): Promise<void> {
  const slug                                            = slugOf(cli.args[0])
  // The dev server unless --bare or --dev says otherwise: the overlays are the app's.
  const opts: Opts                                      = cli.opts.bare === undefined && cli.opts.dev === undefined ? { ...cli.opts, dev: true } : cli.opts
  const from                                            = num(opts.from, 0)
  const to                                              = num(opts.to, 60)
  const step                                            = num(opts.step, 2)
  const rows: { t: number, label: string, els: El[] }[] = []

  await withSession(opts, async ({ page, seek }) => {
    for (const t of instants(from, to, step)) {
      const dbg = await seek(slug, t, { ...opts, hud: true })
      rows.push({ t: +t.toFixed(2), label: dbg.label, els: await page.evaluate(hudFn, HUD_IDS) })
    }
  })

  if (flag(opts.json, false)) {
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

    const xs    = seen.map(x => x.e!.cx!)
    const ys    = seen.map(x => x.e!.cy!)
    const dx    = Math.max(...xs) - Math.min(...xs)
    const dy    = Math.max(...ys) - Math.min(...ys)
    const moves = dx > 0.5 || dy > 0.5
    console.log(`${id.padEnd(15)} ${moves ? 'MOVES' : 'fixed'}  centre drift  x ${dx.toFixed(1)}px  y ${dy.toFixed(1)}px`)
    if (moves)
      for (const x of seen)
        console.log(`    t=${String(x.t).padStart(5)}  cx ${String(x.e!.cx).padStart(7)}  cy ${String(x.e!.cy).padStart(6)} ` +
                    ` w ${String(x.e!.w).padStart(6)}  ${x.e!.text}`)
  }
}

/** Runs in the page: the box of each overlay, by id. */
function hudFn (ids: readonly string[]): El[] {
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
