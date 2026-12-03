// The overlay's view of one draw: the time window, the plot's box, the sample
// ranges the window covers and the value range of the row being drawn. One
// object, rewritten per draw, so a draw allocates nothing for its geometry.

/** The tunables the geometry reads, in CSS pixels and seconds (CONFIG.tools.graph). */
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

export interface View {

  /** The canvas box in CSS pixels, and the sample step. */
  width:  number;
  height: number;
  dt:     number;

  /** Samples walked so far. */
  steps: number;

  /** The time window: t0 to t1. */
  t0: number;
  t1: number;

  /** The plot's horizontal box: from plotL to plotR, plotW wide. */
  plotL: number;
  plotR: number;
  plotW: number;

  /** The rows' vertical box: from top to rowsBottom. */
  top:        number;
  rowsBottom: number;

  /** The samples the envelope spans, unclamped: a column before the first sample is a gap. */
  e0: number;
  e1: number;

  /** The same span clamped to the walked samples, for the bands and laps. */
  i0: number;
  i1: number;

  /** The value range of the row being drawn over the window (fitWindow sets it). */
  vMin: number;
  vMax: number;
}

export function createView (): View {
  return { width: 0, height: 0, dt: 1, steps: 0, t0: 0, t1: 1, plotL: 0, plotR: 0, plotW: 1, top: 0, rowsBottom: 0, e0: 0, e1: 0, i0: 0, i1: 0, vMin: 0, vMax: 1 }
}

/** Sets the time window and the sample ranges for a draw at journey time `t`. */
export function setWindow (view: View, t: number, layout: GraphLayout, width: number, height: number, dt: number, steps: number): void {
  view.width  = width
  view.height = height
  view.dt     = dt
  view.steps  = steps
  view.t0     = t - layout.windowSeconds * layout.playhead
  view.t1     = view.t0 + layout.windowSeconds
  view.plotL  = layout.labelWidth
  view.plotR  = width - layout.readoutWidth
  view.plotW  = Math.max(1, Math.floor(view.plotR - view.plotL))
  view.e0     = Math.floor(view.t0 / dt) - 1
  view.e1     = Math.ceil(view.t1 / dt) + 1
  view.i0     = Math.max(0, Math.min(steps, view.e0))
  view.i1     = Math.max(0, Math.min(steps, view.e1))
}

/** Where a journey time sits across the plot, in CSS pixels. */
export function xOf (view: View, t: number): number {
  return view.plotL + (t - view.t0) / (view.t1 - view.t0) * view.plotW
}

/** The pixel row of a value within a row band from `y` (`rh` tall), scaled to the view's value range. */
export function yOf (view: View, v: number, y: number, rh: number): number {
  const span = view.vMax - view.vMin
  const f    = span > 0 ? Math.min(1, Math.max(0, (v - view.vMin) / span)) : 0.5
  return y + 3 + (1 - f) * (rh - 8)
}
