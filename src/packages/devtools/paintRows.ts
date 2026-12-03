// Painting one row: its strip, the window's envelope (grey, red when judged a
// jump), its live line (bright), its label and readout, and the mismatch mark.
//
// A row is scaled to the values its own window shows, so a slow channel still
// has a visible envelope and a ramp reads as a slope. The mismatch mark is
// drawn only on a frozen frame (`?t=`): there the live state was seeked on the
// same fixed step the walk uses, so it must match the precomputed value, and a
// difference beyond the epsilon of the window's range is a real bug. A live
// frame is stepped on its real, variable frame time, so it is not compared.

import { envelope } from './envelope'
import type { GraphColours } from './colours'
import type { Row } from './rows'
import type { LiveTrace } from './trace'
import type { GraphLayout, View } from './view'
import { xOf, yOf } from './view'
import { sampleAt } from './timeline'


/** Everything a row is painted with. Built once per painter; only the view changes per draw. */
export interface RowPaint {
  ctx:     CanvasRenderingContext2D;
  colours: GraphColours;
  layout:  GraphLayout;
  view:    View;
  trace:   LiveTrace;
  cols:    Columns;
  frozen:  boolean;
}

/** The envelope's scratch columns: the least and greatest value of each column. */
export interface Columns {
  lo: Float64Array;
  hi: Float64Array;
  ensure(n: number): void;
}

export function createColumns (): Columns {
  const cols: Columns = {
    lo: new Float64Array(0),
    hi: new Float64Array(0),
    ensure (n) {
      if (cols.lo.length >= n)
        return
      cols.lo = new Float64Array(n)
      cols.hi = new Float64Array(n)
    },
  }
  return cols
}


/**
 * Sets the view's value range to the row's over the window, and the columns to
 * its envelope. False when the window has no precomputed samples to show.
 */
function fitWindow (p: RowPaint, values: number[] | null): boolean {
  const v = p.view
  if (!values || v.e1 <= v.e0)
    return false

  p.cols.ensure(v.plotW)
  envelope(values, v.e0, v.e1, v.plotW, p.cols.lo, p.cols.hi)
  v.vMin = Infinity
  v.vMax = -Infinity
  for (let c = 0; c < v.plotW; c++) {
    if (!Number.isFinite(p.cols.hi[c]))
      continue
    v.vMin = Math.min(v.vMin, p.cols.lo[c])
    v.vMax = Math.max(v.vMax, p.cols.hi[c])
  }
  return Number.isFinite(v.vMin) && Number.isFinite(v.vMax)
}

/** One filled polygon per run of columns that have samples; a column with none is a gap. */
function fillRun (p: RowPaint, y: number, rh: number, c0: number, c1: number): void {
  const { ctx, view, cols } = p
  ctx.beginPath()
  for (let c = c0; c < c1; c++) {
    const x = view.plotL + c + 0.5
    if (c === c0)
      ctx.moveTo(x, yOf(view, cols.hi[c], y, rh))
    else
      ctx.lineTo(x, yOf(view, cols.hi[c], y, rh))
  }
  for (let c = c1 - 1; c >= c0; c--)
    ctx.lineTo(view.plotL + c + 0.5, yOf(view, cols.lo[c], y, rh))
  ctx.closePath()
  ctx.fill()

  // A smooth channel's envelope is thinner than a pixel, so its mid-line is stroked too: a slope always reads.
  ctx.beginPath()
  for (let c = c0; c < c1; c++) {
    const mid = (cols.lo[c] + cols.hi[c]) / 2
    if (c === c0)
      ctx.moveTo(view.plotL + c + 0.5, yOf(view, mid, y, rh))
    else
      ctx.lineTo(view.plotL + c + 0.5, yOf(view, mid, y, rh))
  }
  ctx.strokeStyle = ctx.fillStyle
  ctx.lineWidth   = 1.25
  ctx.stroke()
}

function paintEnvelope (p: RowPaint, row: Row, has: boolean, y: number, rh: number): void {
  const { ctx, colours, view, cols } = p
  if (!has)
    return

  ctx.fillStyle = row.jump ? colours.jump : colours.env
  if (!(view.vMax > view.vMin)) {
    ctx.fillRect(view.plotL, y + rh / 2, view.plotW, 1)
    return
  }

  let c0 = -1
  for (let c = 0; c <= view.plotW; c++) {
    const present = c < view.plotW && Number.isFinite(cols.hi[c])
    if (present && c0 < 0)
      c0 = c
    else if (!present && c0 >= 0) {
      fillRun(p, y, rh, c0, c)
      c0 = -1
    }
  }
}

/** The live line, oldest sample to newest. A sample outside the plot lifts the pen. */
function paintLive (p: RowPaint, row: Row, y: number, rh: number): void {
  const { ctx, colours, view, trace } = p
  const s                             = row.live
  const n                             = trace.count
  if (!s || n === 0)
    return

  const cap   = trace.capacity
  const start = (trace.newest - n + 1 + cap) % cap
  ctx.beginPath()

  let pen = false
  for (let k = 0; k < n; k++) {
    const j = (start + k) % cap
    const v = s.values[j]
    if (!Number.isFinite(v)) {
      pen = false
      continue
    }

    const x      = xOf(view, trace.times[j])
    const inside = x >= view.plotL - 1 && x <= view.plotR + 1
    const q      = yOf(view, v, y, rh)
    if (inside && pen)
      ctx.lineTo(x, q)
    else if (inside)
      ctx.moveTo(x, q)
    pen = inside
  }
  ctx.strokeStyle = colours.live
  ctx.lineWidth   = 1.5
  ctx.stroke()

  const j = trace.newest
  if (j >= 0 && Number.isFinite(s.values[j])) {
    const x = xOf(view, trace.times[j])
    if (x >= view.plotL && x <= view.plotR) {
      ctx.fillStyle = colours.live
      ctx.fillRect(x - 1.5, yOf(view, s.values[j], y, rh) - 1.5, 3, 3)
    }
  }
}

/** The newest live value against the precomputed one at its time, beyond the epsilon of the window's range. Frozen frames only. */
function disagrees (p: RowPaint, row: Row): boolean {
  const s = row.live
  const j = p.trace.newest
  if (!p.frozen || !s || !row.values || j < 0)
    return false

  const v   = s.values[j]
  const pre = sampleAt(row.values, p.view.dt, p.trace.times[j])
  if (!Number.isFinite(v) || !Number.isFinite(pre))
    return false
  return Math.abs(v - pre) > p.layout.agreeEpsilon * Math.max(p.view.vMax - p.view.vMin, 1e-9)
}

/** The value a row reads at the playhead: the live sample if there is one, else the precomputed. */
function readout (p: RowPaint, row: Row, t: number): number {
  const j = p.trace.newest
  if (row.live && j >= 0 && Number.isFinite(row.live.values[j]))
    return row.live.values[j]
  return row.values ? sampleAt(row.values, p.view.dt, t) : NaN
}

/** A readout's text: the value, at a precision its size can carry. */
function format (v: number): string {
  if (!Number.isFinite(v))
    return '—'
  return Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(3)
}

/** Paints one row at `y`, the journey at time `t`. */
export function paintRow (p: RowPaint, row: Row, y: number, t: number): void {
  const { ctx, colours, layout, view } = p
  const rh                             = layout.rowHeight
  const mid                            = y + rh / 2
  ctx.fillStyle                        = colours.strip
  ctx.fillRect(0, y, view.width, rh - 2)

  const has = fitWindow(p, row.values)
  const bad = disagrees(p, row)
  ctx.save()
  ctx.beginPath()
  ctx.rect(view.plotL, view.top, view.plotW, view.rowsBottom - view.top)
  ctx.clip()
  paintEnvelope(p, row, has, y, rh)
  paintLive(p, row, y, rh)
  ctx.restore()

  ctx.textAlign = 'left'
  ctx.fillStyle = row.jump ? colours.jump : colours.text
  ctx.fillText(row.label, 8, mid + 4)

  ctx.textAlign = 'right'
  ctx.fillStyle = bad ? colours.mismatch : colours.text
  ctx.fillText(format(readout(p, row, t)), view.width - 8, mid + 4)
  if (bad) {
    ctx.fillStyle = colours.mismatch
    ctx.fillRect(view.plotL - 5, y + 3, 3, rh - 8)
  }
}
