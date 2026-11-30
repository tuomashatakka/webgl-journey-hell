// The graph overlay's painter: one row per channel over a 2D canvas, drawn on
// top of the journey. Framework-free: it takes a 2D context and the two
// sources (the precomputed timeline and the live trace) and paints; the hook
// decides when. The geometry is in view.ts, the rows in rows.ts, a row's
// drawing in paintRows.ts, and the bands and the mini-map in paintFrame.ts.
//
// The layout, top to bottom:
//   a mini-map of the whole precomputed timeline, the section bands and the
//   playhead, with the page shown at its left;
//   the rows of the current page, each a translucent strip with the channel's
//   label at the left, its window's envelope (grey; red when the continuity
//   judge flags it), its live line (bright) and its value at the right.
//   Behind the rows: section bands, dashed lap lines, the solid signal-loss line
//   and the playhead.
//
// The window runs from t - windowSeconds * playhead to t + windowSeconds *
// (1 - playhead): the playhead is two thirds of the way across, so the next
// ten seconds of the precomputed sweep are visible ahead of it.

import type { GraphColours } from './colours'
import type { GraphFilter } from './filter'
import { createFramePaint } from './paintFrame'
import type { FramePaint } from './paintFrame'
import { createColumns, paintRow } from './paintRows'
import type { RowPaint } from './paintRows'
import { createRowSet } from './rows'
import type { RowSet } from './rows'
import type { LiveTrace } from './trace'
import type { Timeline } from './timeline'
import { createView, setWindow } from './view'
import type { GraphLayout } from './view'


export interface GraphPainter {

  /** Fits the painter to a CSS box at a device pixel ratio. The caller sets the canvas's backing store to match. */
  resize(width: number, height: number, dpr: number): void;

  /**
   * Paints the overlay for journey time `t`. `frozen` is a `?t=` frame, the
   * only kind the mismatch mark is drawn for.
   */
  draw(t: number, frozen: boolean): void;

  /** Turns the pages of rows: +1 the next, -1 the previous. */
  page(delta: number): void;
}

export function createGraphPainter (
  ctx: CanvasRenderingContext2D,
  colours: GraphColours,
  timeline: Timeline,
  trace: LiveTrace,
  layout: GraphLayout,
  filter: GraphFilter,
): GraphPainter {
  const settled           = Math.max(1, Math.floor(layout.precomputeSeconds / timeline.dt))
  const rowSet: RowSet    = createRowSet(timeline, trace, filter, settled)
  const frame: FramePaint = createFramePaint(ctx, colours, timeline, layout)
  const view              = createView()
  const paint: RowPaint   = { ctx, colours, layout, view, trace, cols: createColumns(), frozen: false }
  let page   = 0
  let width  = 0
  let height = 0

  return {
    resize (w, h, dpr) {
      width  = w
      height = h
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    },

    page (delta) {
      page = Math.max(0, page + delta)
    },

    draw (t, frozen) {
      if (width <= 0 || height <= 0)
        return

      rowSet.sync()
      setWindow(view, t, layout, width, height, timeline.dt, timeline.steps)
      paint.frozen = frozen

      const shown = rowSet.shown()
      const rh    = layout.rowHeight
      view.top    = layout.mapHeight + 14

      const perPage = Math.max(1, Math.floor((height - view.top) / rh))
      const pages   = Math.max(1, Math.ceil(shown.length / perPage))
      page          = Math.min(page, pages - 1)

      const first     = page * perPage
      const last      = Math.min(shown.length, first + perPage)
      view.rowsBottom = view.top + (last - first) * rh

      ctx.clearRect(0, 0, width, height)
      ctx.font = '11px ui-monospace, Menlo, monospace'
      rowSet.judgeOne()

      frame.map(view, layout, t, page, pages, shown.length)
      frame.behind(view)
      for (let r = first; r < last; r++)
        paintRow(paint, shown[r], view.top + (r - first) * rh, t)

      ctx.strokeStyle = colours.playhead
      ctx.lineWidth   = 1

      const x         = view.plotL + (t - view.t0) / (view.t1 - view.t0) * view.plotW
      ctx.beginPath()
      ctx.moveTo(x, view.top)
      ctx.lineTo(x, view.rowsBottom)
      ctx.stroke()
    },
  }
}
