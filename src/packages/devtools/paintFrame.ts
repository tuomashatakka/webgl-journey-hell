// What sits behind and above the rows: the section bands, the dashed lap lines,
// the solid signal-loss line, and the mini-map of the whole precomputed timeline
// with the window and the playhead. The visitors are made once per painter and
// read the draw's state from it, so a draw allocates no closures.

import { forEachLap, forEachRun, signalStart } from './bands'
import type { Run } from './bands'
import type { GraphColours } from './colours'
import type { Timeline } from './timeline'
import type { GraphLayout, View } from './view'
import { xOf } from './view'


export interface FramePaint {

  /** The section bands, lap lines and signal-loss line behind the rows. */
  behind(view: View): void;

  /** The mini-map across the top: the timeline's bands, the window and the playhead, and the page. */
  map(view: View, layout: GraphLayout, t: number, page: number, pages: number, shownCount: number): void;
}

export function createFramePaint (ctx: CanvasRenderingContext2D, colours: GraphColours, timeline: Timeline, layout: GraphLayout): FramePaint {
  const marks = timeline.marks
  const dt    = timeline.dt

  // The map's runs, and the first signal loss, recomputed when the timeline grows.
  const mapRuns: Run[] = []
  let mapSteps                = -1
  let signalAt: number | null = null

  // Set by `behind` and read by the visitors below.
  let view: View = null as unknown as View
  let bandIndex  = 0

  const paintBand = (run: Run): void => {
    const x0 = xOf(view, Math.max(run.t0, view.t0))
    const x1 = xOf(view, Math.min(run.t1, view.t1))
    if (x1 <= x0)
      return
    ctx.fillStyle = bandIndex % 2 ? colours.bandB : colours.bandA
    ctx.fillRect(x0, view.top, x1 - x0, view.rowsBottom - view.top)
    if (x1 - x0 > 36) {
      ctx.fillStyle = colours.dim
      ctx.textAlign = 'left'
      ctx.fillText(run.loop > 0 ? `${run.loop}.${run.section}` : `${run.section}`, x0 + 4, view.top - 3)
    }
    bandIndex += 1
  }

  const paintLap = (t: number): void => {
    const x         = xOf(view, t)
    ctx.strokeStyle = colours.lap
    ctx.beginPath()
    ctx.moveTo(x, view.top)
    ctx.lineTo(x, view.rowsBottom)
    ctx.stroke()
  }

  const paintSignal = (): void => {
    if (signalAt === null || signalAt < view.t0 || signalAt > view.t1)
      return

    const x         = xOf(view, signalAt)
    ctx.strokeStyle = colours.signal
    ctx.lineWidth   = 1.5
    ctx.beginPath()
    ctx.moveTo(x, view.top)
    ctx.lineTo(x, view.rowsBottom)
    ctx.stroke()
    ctx.fillStyle = colours.signal
    ctx.textAlign = 'left'
    ctx.fillText('signal lost', x + 4, view.top - 3)
  }

  const refresh = (steps: number): void => {
    mapRuns.length = 0
    forEachRun(marks, dt, 0, steps, run => mapRuns.push({ ...run }))
    signalAt = signalStart(marks, dt, 0, steps)
    mapSteps = steps
  }

  return {
    behind (v) {
      view       = v
      bandIndex  = 0
      forEachRun(marks, dt, view.i0, view.i1, paintBand)
      ctx.setLineDash([ 3, 3 ])
      ctx.lineWidth = 1
      forEachLap(marks, dt, view.i0, view.i1, paintLap)
      ctx.setLineDash([])
      paintSignal()
    },

    map (v, lay, t, page, pages, shownCount) {
      if (mapSteps !== v.steps)
        refresh(v.steps)

      const h     = lay.mapHeight
      const total = Math.max(lay.precomputeSeconds, v.steps * dt, t + lay.windowSeconds)
      const x     = (time: number): number => v.plotL + Math.min(1, Math.max(0, time / total)) * v.plotW

      ctx.fillStyle = colours.strip
      ctx.fillRect(0, 0, v.width, h + 6)
      mapRuns.forEach((run, i) => {
        ctx.fillStyle = i % 2 ? colours.bandB : colours.bandA
        ctx.fillRect(x(run.t0), 2, Math.max(0.5, x(run.t1) - x(run.t0)), h)
      })
      ctx.strokeStyle = colours.playhead
      ctx.lineWidth   = 1
      ctx.strokeRect(x(v.t0) + 0.5, 2.5, Math.max(1, x(v.t1) - x(v.t0) - 1), h - 1)
      ctx.fillStyle = colours.playhead
      ctx.fillRect(x(t) - 0.5, 0, 1.5, h + 6)

      ctx.font      = '10px ui-monospace, Menlo, monospace'
      ctx.textAlign = 'left'
      ctx.fillStyle = colours.dim
      ctx.fillText(`${page + 1}/${pages} · ${shownCount}`, 8, h - 1)

      const walked = v.steps * dt / lay.precomputeSeconds
      if (walked < 1) {
        ctx.textAlign = 'right'
        ctx.fillText(`precomputing ${Math.floor(walked * 100)}%`, v.plotR, h - 1)
      }
    },
  }
}
