'use client'

import { useJourneyRuntimeContext } from './JourneyRuntimeContext'


/** The graph overlay's canvas. The hook (hooks/use-graph-overlay) paints it; this renders the element only. */
export default function GraphOverlay () {
  const { graph } = useJourneyRuntimeContext()
  return <canvas ref={ graph.canvasRef } className="graph-overlay" hidden={ !graph.visible } aria-hidden="true" />
}
