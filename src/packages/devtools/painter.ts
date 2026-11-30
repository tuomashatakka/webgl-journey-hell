// The graph overlay's painter: one row per channel over a 2D canvas, drawn on
// top of the journey. Framework-free: it takes a 2D context and the two
// sources (the precomputed timeline and the live trace) and paints; the hook
// decides when.
//
// The layout, top to bottom:
//   a mini-map of the whole precomputed timeline, the section bands and the
//   playhead, with the page shown at its left;
//   the rows of the current page, each a translucent strip with the channel's
//   label at the left, its precomputed envelope (grey; red when the continuity
//   judge flags it) and its live line (bright) across the window, and the value
//   at the right. Behind the rows: section bands, dashed lap lines, the solid
//   signal-loss line and the playhead.
//
// The window runs from t - windowSeconds * playhead to t + windowSeconds *
// (1 - playhead): the playhead is two thirds of the way across, so the next
// ten seconds of the precomputed sweep are visible ahead of it.

import { analyse, judge } from '𑁦/journey/continuity'
import type { Channel, ContinuityKind } from '𑁦/journey/continuity'
import { forEachLap, forEachRun, signalStart } from './bands'
import type { Run } from './bands'
import { envelope } from './envelope'
import type { GraphFilter } from './filter'
import { shownBy } from './filter'
import type { LiveSeries, LiveTrace } from './trace'
import type { Timeline } from './timeline'
import { sampleAt } from './timeline'


const MARK_NAMES = [ 'section', 'loop', 'progress', 'signalAge', 'terminal' ] as const

/** The overlay's colours, read once from the `--graph-*` custom properties (base.css). */
export interface GraphColours {
  strip:    string;
  bandA:    string;
  bandB:    string;
  env:      string;
  live:     string;
  jump:     string;
  lap:      string;
  signal:   string;
  playhead: string;
  mismatch: string;
  text:     string;
  dim:      string;
}

/** The tunables the painter reads, in CSS pixels and seconds (CONFIG.tools.graph). */
export interface GraphLayout {
  windowSeconds:     number;
  playhead:          number;
  rowHeight:         number;
  labelWidth:        number;
  readoutWidth:      number;
  mapHeight:         number;
  agreeEpsilon:      number;
  precomputeSeconds: number;
}

export interface GraphPainter {

  /** Fits the painter to a CSS box at a device pixel ratio. The caller sets the canvas's backing store to match. */
  resize(width: number, height: number, dpr: number): void;

  /** Paints the overlay for journey time `t`. */
  draw(t: number): void;

  /** Turns the pages of rows: +1 the next, -1 the previous. */
  page(delta: number): void;
}

interface Row {
  label: string;
  kind:  ContinuityKind | null;

  /** The precomputed samples, or null for a channel the walk never saw. */
  values: number[] | null;

  /** The live ring for this channel, once the engine has drawn it. */
  live: LiveSeries | null;

  /** Judged by the continuity rule (or never to be: marks, live-only channels). */
  judged: boolean;
  jump:   boolean;
}

export function createGraphPainter (
  ctx: CanvasRenderingContext2D,
  colours: GraphColours,
  timeline: Timeline,
  trace: LiveTrace,
  layout: GraphLayout,
  filter: GraphFilter,
): GraphPainter {
  const rows: Row[] = []
  const byLabel     = new Map<string, Row>()
  let shown: Row[]   = []
  let syncedChannels = 0
  let syncedSeries   = 0
  let marksDecided   = false
  let judgeCursor    = 0
  let page           = 0
  let width          = 0
  let height         = 0
  let lo             = new Float64Array(0)
  let hi             = new Float64Array(0)

  // The mini-map's runs and the signal's start, recomputed when the timeline grows.
  const mapRuns: Run[]          = []
  let mapSteps                = -1
  let signalAt: number | null = null

  // The view of the draw in progress, read by the visitors below.
  let t0         = 0
  let t1         = 1
  let plotL      = 0
  let plotR      = 0
  let plotW      = 1
  let top        = 0
  let rowsBottom = 0
  let i0         = 0
  let i1         = 0

  // The value range of the row over the window, set by fitWindow.
  let vMin = 0
  let vMax = 1

  // The samples the envelope spans, unclamped: a column before the first sample is a gap, not a stretch of the first.
  let e0        = 0
  let e1        = 0
  let bandIndex = 0
  let dt        = timeline.dt

  const settled = Math.max(1, Math.floor(layout.precomputeSeconds / timeline.dt))
  const xOf     = (t: number): number => plotL + (t - t0) / (t1 - t0) * plotW

  const addRow = (label: string, kind: ContinuityKind | null, values: number[] | null): Row => {
    const row: Row = { label, kind, values, live: null, judged: kind === null, jump: false }
    rows.push(row)
    byLabel.set(label, row)
    return row
  }

  const rebuildShown = (): void => {
    shown = rows.filter(r => shownBy(filter, r.label))
  }

  // A channel is one row; the marks are rows after the channels, as the sweep lays them out.
  const sync = (): void => {
    const channels: Channel[] = timeline.channels
    if (channels.length === syncedChannels && trace.series.length === syncedSeries && marksDecided)
      return

    let changed = false
    for (let i = syncedChannels; i < channels.length; i++) {
      const c   = channels[i]
      const row = byLabel.get(c.label)
      if (!row) {
        addRow(c.label, timeline.kindOf(c.channel), c.values)
        changed = true
      }
      else if (!row.values) {
        // A live channel first seen before the walk had any: its row now gets the precomputed samples.
        row.values = c.values
        row.kind   = timeline.kindOf(c.channel)
        row.judged = false
        changed    = true
      }
    }
    syncedChannels = channels.length

    if (!marksDecided && timeline.steps > 0) {
      marksDecided = true
      if (timeline.marks.marked.includes(true))
        for (const name of MARK_NAMES) {
          addRow(`mark.${name}`, null, timeline.marks[name])
          changed = true
        }
    }

    for (const s of trace.series) {
      const row = byLabel.get(s.label)
      if (row)
        row.live = s
      else if (!s.label.startsWith('mark.')) {
        addRow(s.label, null, null).live = s
        changed = true
      }
    }
    syncedSeries = trace.series.length

    if (changed)
      rebuildShown()
  }

  // One row's continuity verdict per frame, once its whole precomputed span is walked: the judge is a sort, not a frame's work.
  const judgeOne = (): void => {
    for (let n = 0; n < rows.length; n++) {
      const row = rows[(judgeCursor + n) % rows.length]
      if (row.judged || !row.values || row.values.length < settled)
        continue
      judgeCursor = (judgeCursor + n + 1) % rows.length
      row.jump   = judge(row.kind ?? 'C1', analyse(row.values).ratio) === 'jump'
      row.judged = true
      return
    }
  }

  const refreshMap = (steps: number): void => {
    mapRuns.length = 0
    forEachRun(timeline.marks, dt, 0, steps, r => mapRuns.push({ ...r }))
    signalAt = signalStart(timeline.marks, dt, 0, steps)
    mapSteps = steps
  }

  // A row is scaled to the values its window shows, so a slow channel still has a visible envelope.
  const yOf = (v: number, y: number, rh: number): number => {
    const span = vMax - vMin
    const f    = span > 0 ? Math.min(1, Math.max(0, (v - vMin) / span)) : 0.5
    return y + 3 + (1 - f) * (rh - 8)
  }

  const paintRun = (run: Run): void => {
    const x0 = xOf(Math.max(run.t0, t0))
    const x1 = xOf(Math.min(run.t1, t1))
    if (x1 <= x0)
      return
    ctx.fillStyle = bandIndex % 2 ? colours.bandB : colours.bandA
    ctx.fillRect(x0, top, x1 - x0, rowsBottom - top)
    if (x1 - x0 > 36) {
      ctx.fillStyle = colours.dim
      ctx.textAlign = 'left'
      ctx.fillText(run.loop > 0 ? `${run.loop}.${run.section}` : `${run.section}`, x0 + 4, top - 3)
    }
    bandIndex += 1
  }

  const paintLap = (t: number): void => {
    const x         = xOf(t)
    ctx.strokeStyle = colours.lap
    ctx.beginPath()
    ctx.moveTo(x, top)
    ctx.lineTo(x, rowsBottom)
    ctx.stroke()
  }

  const drawBands = (): void => {
    bandIndex = 0
    forEachRun(timeline.marks, dt, i0, i1, paintRun)
    ctx.setLineDash([ 3, 3 ])
    ctx.lineWidth = 1
    forEachLap(timeline.marks, dt, i0, i1, paintLap)
    ctx.setLineDash([])
    if (signalAt !== null && signalAt >= t0 && signalAt <= t1) {
      const x         = xOf(signalAt)
      ctx.strokeStyle = colours.signal
      ctx.lineWidth   = 1.5
      ctx.beginPath()
      ctx.moveTo(x, top)
      ctx.lineTo(x, rowsBottom)
      ctx.stroke()
      ctx.fillStyle = colours.signal
      ctx.textAlign = 'left'
      ctx.fillText('signal lost', x + 4, top - 3)
    }
  }

  // The newest live value against the precomputed one at the same time: a seek or a
  // determinism bug shows here as a disagreement beyond the epsilon of the window's range.
  const disagrees = (row: Row): boolean => {
    const s = row.live
    const j = trace.newest
    if (!s || !row.values || j < 0)
      return false

    const v   = s.values[j]
    const pre = sampleAt(row.values, dt, trace.times[j])
    if (!Number.isFinite(v) || !Number.isFinite(pre))
      return false
    return Math.abs(v - pre) > layout.agreeEpsilon * Math.max(vMax - vMin, 1e-9)
  }

  const readout = (row: Row, t: number): number => {
    const j = trace.newest
    if (row.live && j >= 0 && Number.isFinite(row.live.values[j]))
      return row.live.values[j]
    return row.values ? sampleAt(row.values, dt, t) : NaN
  }

  /**
   * The window's envelope: the min and max per column into lo and hi, and the
   * range of the row over the window into vMin and vMax. False when the window
   * has no precomputed samples to show.
   */
  const fitWindow = (row: Row): boolean => {
    const v = row.values
    if (!v || e1 <= e0)
      return false

    envelope(v, e0, e1, plotW, lo, hi)
    vMin = Infinity
    vMax = -Infinity
    for (let c = 0; c < plotW; c++) {
      if (!Number.isFinite(hi[c]))
        continue
      vMin = Math.min(vMin, lo[c])
      vMax = Math.max(vMax, hi[c])
    }
    return Number.isFinite(vMin) && Number.isFinite(vMax)
  }

  // One filled polygon per run of columns that have samples; a column with none is a gap.
  const fillRun = (row: Row, y: number, rh: number, c0: number, c1: number): void => {
    ctx.beginPath()
    for (let c = c0; c < c1; c++) {
      const x = plotL + c + 0.5
      if (c === c0)
        ctx.moveTo(x, yOf(hi[c], y, rh))
      else
        ctx.lineTo(x, yOf(hi[c], y, rh))
    }
    for (let c = c1 - 1; c >= c0; c--)
      ctx.lineTo(plotL + c + 0.5, yOf(lo[c], y, rh))
    ctx.closePath()
    ctx.fill()
  }

  const paintEnvelope = (row: Row, has: boolean, y: number, rh: number): void => {
    if (!has)
      return

    ctx.fillStyle = row.jump ? colours.jump : colours.env
    if (!(vMax > vMin)) {
      ctx.fillRect(plotL, y + rh / 2, plotW, 1)
      return
    }

    let c0 = -1
    for (let c = 0; c <= plotW; c++) {
      const present = c < plotW && Number.isFinite(hi[c])
      if (present && c0 < 0)
        c0 = c
      else if (!present && c0 >= 0) {
        fillRun(row, y, rh, c0, c)
        c0 = -1
      }
    }
  }

  // The live line: each sample at its journey time, oldest to newest. A sample outside the
  // plot lifts the pen, so a long ring costs only what is on screen.
  const paintLive = (row: Row, y: number, rh: number): void => {
    const s = row.live
    const n = trace.count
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

      const x = xOf(trace.times[j])
      const p = x >= plotL - 1 && x <= plotR + 1
      const q = yOf(v, y, rh)
      if (p && pen)
        ctx.lineTo(x, q)
      else if (p)
        ctx.moveTo(x, q)
      pen = p
    }
    ctx.strokeStyle = colours.live
    ctx.lineWidth   = 1.5
    ctx.stroke()

    const j = trace.newest
    if (j >= 0 && Number.isFinite(s.values[j])) {
      const x = xOf(trace.times[j])
      if (x >= plotL && x <= plotR) {
        ctx.fillStyle = colours.live
        ctx.fillRect(x - 1.5, yOf(s.values[j], y, rh) - 1.5, 3, 3)
      }
    }
  }

  const drawRow = (row: Row, y: number, t: number): void => {
    const rh      = layout.rowHeight
    const mid     = y + rh / 2
    ctx.fillStyle = colours.strip
    ctx.fillRect(0, y, width, rh - 2)

    const has = fitWindow(row)
    const bad = disagrees(row)
    ctx.save()
    ctx.beginPath()
    ctx.rect(plotL, top, plotW, rowsBottom - top)
    ctx.clip()
    paintEnvelope(row, has, y, rh)
    paintLive(row, y, rh)
    ctx.restore()

    ctx.textAlign = 'left'
    ctx.fillStyle = row.jump ? colours.jump : colours.text
    ctx.fillText(row.label, 8, mid + 4)

    const v       = readout(row, t)
    ctx.textAlign = 'right'
    ctx.fillStyle = bad ? colours.mismatch : colours.text
    ctx.fillText(format(v), width - 8, mid + 4)
    if (bad) {
      ctx.fillStyle = colours.mismatch
      ctx.fillRect(plotL - 5, y + 3, 3, rh - 8)
    }
  }

  const drawMap = (t: number, steps: number, pages: number): void => {
    if (mapSteps !== steps)
      refreshMap(steps)

    const h     = layout.mapHeight
    const total = Math.max(layout.precomputeSeconds, steps * dt, t + layout.windowSeconds)
    const x     = (time: number): number => plotL + Math.min(1, Math.max(0, time / total)) * plotW

    ctx.fillStyle = colours.strip
    ctx.fillRect(0, 0, width, h + 6)
    mapRuns.forEach((run, i) => {
      ctx.fillStyle = i % 2 ? colours.bandB : colours.bandA
      ctx.fillRect(x(run.t0), 2, Math.max(0.5, x(run.t1) - x(run.t0)), h)
    })
    ctx.strokeStyle = colours.playhead
    ctx.lineWidth   = 1
    ctx.strokeRect(x(t0) + 0.5, 2.5, Math.max(1, x(t1) - x(t0) - 1), h - 1)
    ctx.fillStyle = colours.playhead
    ctx.fillRect(x(t) - 0.5, 0, 1.5, h + 6)

    ctx.font      = '10px ui-monospace, Menlo, monospace'
    ctx.textAlign = 'left'
    ctx.fillStyle = colours.dim
    ctx.fillText(`${page + 1}/${pages} · ${shown.length}`, 8, h - 1)

    const walked = steps * dt / layout.precomputeSeconds
    if (walked < 1) {
      ctx.textAlign = 'right'
      ctx.fillText(`precomputing ${Math.floor(walked * 100)}%`, plotR, h - 1)
    }
  }

  return {
    resize (w, h, dpr) {
      width  = w
      height = h
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const n = Math.max(1, Math.floor(w - layout.labelWidth - layout.readoutWidth))
      if (lo.length < n) {
        lo = new Float64Array(n)
        hi = new Float64Array(n)
      }
    },

    page (delta) {
      page = Math.max(0, page + delta)
    },

    draw (t) {
      if (width <= 0 || height <= 0)
        return

      sync()
      dt     = timeline.dt

      const steps = timeline.steps
      t0     = t - layout.windowSeconds * layout.playhead
      t1     = t0 + layout.windowSeconds
      plotL  = layout.labelWidth
      plotR  = width - layout.readoutWidth
      plotW  = Math.max(1, Math.floor(plotR - plotL))
      e0     = Math.floor(t0 / dt) - 1
      e1     = Math.ceil(t1 / dt) + 1
      i0     = Math.max(0, Math.min(steps, e0))
      i1     = Math.max(0, Math.min(steps, e1))
      top    = layout.mapHeight + 14

      const rh      = layout.rowHeight
      const perPage = Math.max(1, Math.floor((height - top) / rh))
      const pages   = Math.max(1, Math.ceil(shown.length / perPage))
      page          = Math.min(page, pages - 1)

      const first = page * perPage
      const last  = Math.min(shown.length, first + perPage)
      rowsBottom    = top + (last - first) * rh

      ctx.clearRect(0, 0, width, height)
      ctx.font = '11px ui-monospace, Menlo, monospace'
      judgeOne()

      drawMap(t, steps, pages)
      drawBands()
      for (let r = first; r < last; r++)
        drawRow(shown[r], top + (r - first) * rh, t)

      ctx.strokeStyle = colours.playhead
      ctx.lineWidth   = 1
      ctx.beginPath()
      ctx.moveTo(xOf(t), top)
      ctx.lineTo(xOf(t), rowsBottom)
      ctx.stroke()
    },
  }
}

/** A readout's text: the value, at a precision its size can carry. */
function format (v: number): string {
  if (!Number.isFinite(v))
    return '—'
  return Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(3)
}

export function readColours (read: (name: string) => string): GraphColours {
  const token = (name: string) => read(`--graph-${name}`).trim()
  return {
    strip:    token('strip'),
    bandA:    token('band-a'),
    bandB:    token('band-b'),
    env:      token('env'),
    live:     token('live'),
    jump:     token('jump'),
    lap:      token('lap'),
    signal:   token('signal'),
    playhead: token('playhead'),
    mismatch: token('mismatch'),
    text:     token('text'),
    dim:      token('dim'),
  }
}
