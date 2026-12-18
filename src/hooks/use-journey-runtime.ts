'use client'

// The React side of a journey page: the glue between the view
// (components/JourneyShell) and the framework-free engine
// (𐕣/journey/engine), which owns the context, renderer, simulation, clock,
// transport, governor, loading sequence and the frame itself.
//
// This hook holds only what React has to hold: the settings and debug
// parameters the engine reads, the pan and audio handles it is given, the three
// pieces of state the UI renders (loading, section, paused) and the effects
// that attach the engine to the canvas and tell it when its inputs changed.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createJourneyEngine, LOADING_BOOT } from '𐕣/journey/engine'
import type { EngineHost, EngineOptions, JourneyEngine, JourneyLoading, SectionAnnouncement, TransportView } from '𐕣/journey/engine'
import type { JourneyDefinition } from '𐕣/journey/definition'
import type { SeamLook } from '𐕣/journey/seam'
import type { JourneyAudioEngine, JourneyMarks } from '𐕣/journey/types'
import type { TransportAction } from '𐕣/journey/transport'
import { replayOnWorker } from '𐔆/journeys/replayWorker'
import type { DebugParams, JourneyDebugState } from '𐕣/web/debugParams'
import { useSettings } from '𐔆/components/SettingsProvider'
import useAudioEngine from '𐔆/hooks/use-audio-engine'
import type { AudioEngineHandle } from '𐔆/hooks/use-audio-engine'
import { useDebugParams } from '𐔆/hooks/use-debug-params'
import useFrameLoop from '𐔆/hooks/use-frame-loop'
import useFullscreen from '𐔆/hooks/use-fullscreen'
import { useGraphOverlay } from '𐔆/hooks/use-graph-overlay'
import type { GraphHandle } from '𐔆/hooks/use-graph-overlay'
import useLatestRef from '𐔆/hooks/use-latest-ref'
import usePanControl from '𐔆/hooks/use-pan-control'


/**
 * Stand-in for journeys with no soundtrack. useAudioEngine has to be called
 * unconditionally (hook order) but only builds on the first unmute — which,
 * with no mute button rendered, never happens.
 */
const SILENT_ENGINE: JourneyAudioEngine = {
  toggleMute: () => true,
  destroy:    () => {}
}

export interface JourneyRuntime {
  dbg:       DebugParams;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;

  /** The transport bar, attached by the view; fed every frame. */
  transportRef: React.RefObject<{ update(view: TransportView): void } | null>;

  /** The "W×H · N FPS" readout, attached by the view; written once a second. */
  statsRef: React.RefObject<HTMLElement | null>;

  /** The bar shown before the title card. */
  loading: JourneyLoading;

  /**
   * The section heading to show. Moves when the section changes in play or on
   * a jump — never mid-scrub, where the tape crosses sections by the dozen.
   */
  section: SectionAnnouncement;

  /** The clock is held; the frame stays up, and can still be looked around. */
  paused:      boolean;
  togglePause: () => void;

  /** The title card has started tearing away, or there is none: the clock may run. */
  begin: () => void;

  /** The journey has a soundtrack, so the toolbar shows a mute button. */
  hasAudio: boolean;

  /** Hold the look keys: a direction per axis, -1..1, y up. (0, 0) releases. */
  look: (x: number, y: number) => void;

  audio:            AudioEngineHandle<JourneyAudioEngine>;
  fullscreen:       boolean;
  toggleFullscreen: () => void;

  act:     (action: TransportAction) => void;
  skip:    (seconds: number) => void;
  scrub:   (fraction: number) => void;
  release: () => void;

  /** Debug panel feed. */
  debugState: () => JourneyDebugState;

  /** The live graph overlay (?graph=): its canvas, and the G key's state. */
  graph: GraphHandle;
}

/**
 * What the broadcast adds to a journey: where it starts, the seam out of it,
 * word of its ending, and the sound carried over from the programme before.
 */
export interface RuntimeOptions extends EngineOptions {

  /** The seam out of the programme, while there is one (𐕣/journey/seam). */
  seam?: () => SeamLook | null;

  /** How worn the tape is at a journey time (𐕣/journey/tape). */
  wear?:    (time: number) => number;
  onMarks?: (marks: JourneyMarks) => void;

  /** Start with the sound on, as the viewer last had it (taken once, at mount). */
  unmuted?: boolean;

  /** The viewer turned the sound on or off. */
  onMuted?: (muted: boolean) => void;
}

/**
 * The sound across a seam: a programme that follows one the viewer was
 * listening to starts listening too, once it is up (the click that took the
 * offer is the gesture an AudioContext needs), and every change the viewer
 * makes is reported for the next. A journey without a soundtrack reports
 * nothing, so passing through one does not lose the setting.
 */
function useCarriedSound (definition: JourneyDefinition, audio: AudioEngineHandle<JourneyAudioEngine>, up: boolean, options: RuntimeOptions): void {
  const carried             = options.onMuted !== undefined
  const resume              = useRef(options.unmuted === true)
  const report              = useLatestRef(options.onMuted)
  const { isMuted, toggle } = audio
  const sounded             = !!definition.createAudio

  useEffect(() => {
    if (!carried || !up || !resume.current || !sounded)
      return
    resume.current = false
    if (isMuted)
      toggle()
  }, [ carried, up, sounded, isMuted, toggle ])

  useEffect(() => {
    if (carried && sounded && !resume.current)
      report.current?.(isMuted)
  }, [ carried, sounded, isMuted, report ])
}

/**
 * The sound as a setting (a journey page, not the broadcast, which carries its
 * own across seams): the engine follows `settings.audio` once the journey is
 * up, and the toolbar's speaker turns the setting, so it is kept with the rest
 * and the next journey (or visit) starts as this one was left. A context made
 * without a gesture (a fresh load with the sound on) is suspended by the
 * browser; the first press or key resumes it.
 */
function useStoredSound (definition: JourneyDefinition, audio: AudioEngineHandle<JourneyAudioEngine>, up: boolean, carried: boolean, paused: React.RefObject<boolean>): () => void {
  const { settings, update } = useSettings()
  const { isMuted, toggle }  = audio
  const want                 = settings.audio
  const sounded              = !!definition.createAudio
  const own                  = !carried && sounded

  useEffect(() => {
    if (own && up && want === isMuted)
      toggle()
  }, [ own, up, want, isMuted, toggle ])

  useEffect(() => {
    if (!own || !want)
      return undefined

    const wake = () => audio.engineRef.current?.setPaused?.(paused.current)
    window.addEventListener('pointerdown', wake, { once: true })
    window.addEventListener('keydown', wake, { once: true })
    return () => {
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('keydown', wake)
    }
  }, [ own, want, audio.engineRef, paused ])

  return useCallback(() => {
    if (own)
      update({ audio: isMuted })
    else
      toggle()
  }, [ own, update, isMuted, toggle ])
}

export function useJourneyRuntime (definition: JourneyDefinition, options: RuntimeOptions = {}): JourneyRuntime {
  const { settings } = useSettings()
  const settingsRef  = useLatestRef(settings)

  const dbg    = useDebugParams()
  const dbgRef = useLatestRef(dbg)

  const [ section, setSection ] = useState<SectionAnnouncement>({ label: null, key: 0 })
  const [ loading, setLoading ] = useState<JourneyLoading>(LOADING_BOOT)
  const [ paused, setPaused ]   = useState(false)
  const pausedRef               = useRef(false)

  const canvasRef    = useRef<HTMLCanvasElement>(null)
  const transportRef = useRef<{ update(view: TransportView): void } | null>(null)
  const statsRef     = useRef<HTMLElement | null>(null)

  // Every journey pans the way the poolrooms always has: the view swings away
  // from the pointer sideways — pointer (or phone) to the right, and it turns
  // left — and follows it up and down. The shaders all look *toward* uPointer,
  // so the one inversion lives here rather than in each of them.
  const { pointerRef, updatePan, lookPan } = usePanControl({ gyroscope: settings.gyroscope })

  // An engine built while paused (the first unmute) starts out paused, so its
  // context is never resumed only to be suspended a moment later.
  const audio = useAudioEngine<JourneyAudioEngine>(() => {
    const engine = definition.createAudio?.() ?? SILENT_ENGINE
    engine.setPaused?.(pausedRef.current)
    return engine
  })
  const audioRef   = audio.engineRef
  const fullscreen = useFullscreen()
  const optionsRef = useLatestRef(options)

  // Built once per mount. Everything it reads comes through the host, whose
  // members read refs, so settings changes never rebuild it.
  const engineRef = useRef<JourneyEngine | null>(null)
  if (!engineRef.current) {
    const host: EngineHost = {
      settings: () => settingsRef.current,
      debug:    () => dbgRef.current,
      pan:      {
        update:  updatePan,
        pointer: () => pointerRef.current,
        hold:    (x, y) => {
          pointerRef.current.x = x
          pointerRef.current.y = y
        },
      },
      audio:         () => audioRef.current,
      stats:         () => statsRef.current,
      transportView: () => transportRef.current,
      onLoading:     setLoading,
      onSection:     setSection,
      onPaused:      next => {
        pausedRef.current = next
        setPaused(next)
      },
      onMarks: marks => optionsRef.current.onMarks?.(marks),
      seam:    () => optionsRef.current.seam?.() ?? null,
      wear:    options.wear ? time => optionsRef.current.wear?.(time) ?? 0 : undefined,
      replay:  replayOnWorker,
    }
    engineRef.current = createJourneyEngine(definition, host, { start: options.start })
  }

  const engine = engineRef.current

  useEffect(() => {
    const canvas = canvasRef.current
    return canvas ? engine.attach(canvas) : undefined
  }, [ engine ])

  useEffect(() => {
    engine.inputsChanged()
  }, [ engine, settings.resolution, settings.maxFrameRate, settings.brightness, settings.contrast, dbg.w, dbg.h, dbg.res ])

  useFrameLoop(engine.frame)

  const graph = useGraphOverlay(engine, definition, dbg)
  useCarriedSound(definition, audio, loading.done, options)

  const toggleSound                                  = useStoredSound(definition, audio, loading.done, options.onMuted !== undefined, pausedRef)
  const { engineRef: soundRef, isMuted: soundMuted } = audio
  const sound                                        = useMemo(() => ({ engineRef: soundRef, isMuted: soundMuted, toggle: toggleSound }), [ soundRef, soundMuted, toggleSound ])

  return {
    dbg,
    canvasRef,
    transportRef,
    statsRef,
    loading,
    section,
    paused,
    togglePause:      engine.togglePause,
    begin:            engine.begin,
    audio:            sound,
    fullscreen:       fullscreen.isFullscreen,
    toggleFullscreen: fullscreen.toggle,
    act:              engine.act,
    skip:             engine.skip,
    hasAudio:         !!definition.createAudio,
    look:             lookPan,
    scrub:            engine.scrub,
    release:          engine.release,
    debugState:       engine.debugState,
    graph,
  }
}
