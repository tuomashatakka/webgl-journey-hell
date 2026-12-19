'use client'

// The live graph overlay (`?graph=`, 𐕣/devtools): the React side. It owns the
// overlay's canvas and the G key's visibility state, and while visible it
// subscribes to the engine's frame listener. Nothing here renders per frame:
// the listener records the frame into the live trace, and the painter is asked
// to repaint at most CONFIG.tools.graph.redrawHz times a second. Visibility is
// the only React state, and it changes on a keypress.
//
// The precomputed timeline is walked headless, a slice at a time in idle time
// (𐕣/devtools/pump), and cached per journey for the life of the page.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { CONFIG } from '𐕣/config/config'
import { readColours } from '𐕣/devtools/colours'
import { createGraphPainter } from '𐕣/devtools/painter'
import type { GraphPainter } from '𐕣/devtools/painter'
import { graphFilter } from '𐕣/devtools/filter'
import { createPump } from '𐕣/devtools/pump'
import { createTimeline, stepsFor } from '𐕣/devtools/timeline'
import type { Timeline } from '𐕣/devtools/timeline'
import { createLiveTrace } from '𐕣/devtools/trace'
import type { JourneyDefinition } from '𐕣/journey/definition'
import type { JourneyEngine } from '𐕣/journey/engine'
import type { FrameTick } from '𐕣/journey/frameListeners'
import type { DebugParams } from '𐕣/web/debugParams'


/** Timelines outlive the mount: the same journey on a remount reuses its walk. */
const timelines = new Map<string, Timeline>()

export interface GraphHandle {

  /** The overlay's canvas, rendered by GraphOverlay. */
  canvasRef: RefObject<HTMLCanvasElement | null>;

  /** Whether ?graph= asks for the overlay at all. */
  enabled: boolean;

  /** Whether it is shown now (G toggles it). */
  visible: boolean;

  toggle: () => void;

  /** Turns the pages of channels: +1 next, -1 previous. */
  page: (delta: number) => void;
}

function timelineOf (definition: JourneyDefinition): Timeline {
  const key      = definition.meta.slug
  const existing = timelines.get(key)
  if (existing)
    return existing

  const timeline = createTimeline(definition, CONFIG.tools.continuity.dt)
  timelines.set(key, timeline)
  return timeline
}

const cssToken = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name)

export function useGraphOverlay (engine: JourneyEngine, definition: JourneyDefinition, dbg: DebugParams): GraphHandle {
  const filter                  = useMemo(() => graphFilter(dbg.graph), [ dbg.graph ])
  const [ visible, setVisible ] = useState(true)
  const canvasRef               = useRef<HTMLCanvasElement>(null)
  const painterRef              = useRef<GraphPainter | null>(null)
  const repaintRef              = useRef<(() => void) | null>(null)

  const toggle = useCallback(() => setVisible(v => !v), [])
  const page   = useCallback((delta: number) => {
    painterRef.current?.page(delta)
    repaintRef.current?.()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!filter.enabled || !visible || !canvas)
      return

    const ctx = canvas.getContext('2d')
    if (!ctx)
      return

    const tuning   = CONFIG.tools.graph
    const timeline = timelineOf(definition)
    const trace    = createLiveTrace(tuning.capacity, tuning.maxSeries)
    const painter  = createGraphPainter(ctx, readColours(cssToken), timeline, trace, tuning, filter)
    const interval = 1000 / tuning.redrawHz
    const coverage = (t: number) => Math.max(tuning.precomputeSeconds, t + tuning.windowSeconds)

    let lastT      = 0
    let lastFrozen = false
    let lastDraw   = -Infinity

    const paint = (t: number, frozen: boolean) => {
      lastT      = t
      lastFrozen = frozen
      lastDraw = performance.now()
      pump.want(coverage(t))
      painter.draw(t, frozen)
      // Ready once the precomputed span the view asks for is walked: the test and the screenshots wait on it.
      canvas.dataset.graphReady = timeline.steps >= stepsFor(coverage(t), timeline.dt) ? '1' : '0'
    }

    // Grown by idle slices. A repaint waits its turn under the same rate cap as the frames.
    const pump = createPump(timeline, tuning.idleBudgetMs, () => {
      if (performance.now() - lastDraw >= interval)
        paint(lastT, lastFrozen)
    })

    const unsubscribe = engine.onFrame((tick: FrameTick) => {
      trace.record(tick.time, tick.custom, tick.marks)
      if (performance.now() - lastDraw >= interval)
        paint(tick.time, tick.frozen)
    })

    const fit = () => {
      const rect    = canvas.getBoundingClientRect()
      const dpr     = Math.min(window.devicePixelRatio || 1, CONFIG.runtime.maxDpr)
      const w       = Math.max(1, Math.floor(rect.width))
      const h       = Math.max(1, Math.floor(rect.height))
      canvas.width  = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      painter.resize(w, h, dpr)
      paint(lastT, lastFrozen)
    }
    const observer = new ResizeObserver(fit)
    observer.observe(canvas)

    canvas.dataset.graphReady = '0'
    painterRef.current        = painter
    repaintRef.current        = () => paint(lastT, lastFrozen)
    pump.want(coverage(0))

    return () => {
      unsubscribe()
      observer.disconnect()
      pump.stop()
      painterRef.current = null
      repaintRef.current = null
    }
  }, [ engine, definition, filter, visible ])

  return useMemo(() => ({ canvasRef, enabled: filter.enabled, visible, toggle, page }), [ filter.enabled, visible, toggle, page ])
}
