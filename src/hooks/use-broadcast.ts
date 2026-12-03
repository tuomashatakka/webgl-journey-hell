'use client'

// The late broadcast as React state (docs/refactor-plan.md, CONFIG.broadcast):
// which programme is on, the one after it on its way, whether the way on is
// offered, the seam between them, and the sound carried across it.
//
// Nothing moves on by itself. A programme runs into its ending; a few seconds
// into its signal going, the next programme is offered, fetched and compiled
// ahead, and the programme runs on, failing, until the viewer takes the offer.
// Then the CRT tears or flips the picture out (the seam, in the shape of the
// programme's cue), the sound thins and the shared reverb is retuned (the audio
// bus), and the next one is tuned in, a lap or two before its own ending. After
// the last, channel one comes back. The tape wears across the night
// (`wear`: a function of the programme's place and the time it has been on air).

import { useCallback, useEffect, useRef, useState } from 'react'
import { CONFIG } from '𑁦/config/config'
import { createBroadcastBus, installBroadcastBus } from '𑁦/audio/broadcastBus'
import type { BroadcastBus } from '𑁦/audio/broadcastBus'
import type { JourneyDefinition, JourneyMeta } from '𑁦/journey/definition'
import { seamLength } from '𑁦/journey/seam'
import type { SeamLook } from '𑁦/journey/seam'
import { tapeWear } from '𑁦/journey/tape'
import { tuneIn } from '𑁦/journey/tuneIn'
import { warmCompile } from '𑁦/journey/warm'
import type { TunedIn } from '𑁦/journey/tuneIn'
import type { JourneyMarks } from '𑁦/journey/types'
import { useSearchParams } from 'next/navigation'
import { clamp01 } from '𑁦/math/scalar'
import { journeyMeta } from '✦/journeys/catalog'
import { loadJourney } from '✦/journeys/load'
import { useDebugParams } from '✦/hooks/use-debug-params'


const { programmes, offerAfter } = CONFIG.broadcast

interface Programme {

  /** Its place in the running order, from zero. */
  index:      number;
  definition: JourneyDefinition;

  /** Where it is tuned in; absent under `?t=`, which replays from zero. */
  start?: () => TunedIn;

  /** The journey time it was tuned in at, for the tape's time on air (0 until `start` is called). */
  readonly tuned: { time: number };
}

export interface Broadcast {

  /** The programme on air; null until the first has loaded. */
  programme: Programme | null;
  meta:      JourneyMeta;
  next:      JourneyMeta;
  channel:   number;
  count:     number;

  /** The way on is offered: the programme has been going long enough. */
  offered: boolean;

  /** The offer was taken: the seam is running. */
  going: boolean;


  /** Whether the viewer had the sound on, carried from one programme to the next. */
  muted:    boolean;
  setMuted: (muted: boolean) => void;
  onMarks:  (marks: JourneyMarks) => void;

  /** The seam out of the programme on air while it runs (its journey's `cues.seam`), else null. */
  seam: () => SeamLook | null;

  /** How worn the tape is at a journey time of the programme on air. */
  wear:    (time: number) => number;
  proceed: () => void;
}

const wrap = (i: number) => (i % programmes.length + programmes.length) % programmes.length

/** A programme's code, tuned in where the running order says. */
async function prepare (index: number, frozen: boolean): Promise<Programme | null> {
  const definition = await loadJourney(programmes[index])
  if (!definition)
    return null

  const tuned = { time: 0 }
  if (frozen)
    return { index, definition, tuned }

  // Walked once now, while there is time; a remount (StrictMode, a lost
  // context) walks it again rather than reusing a simulation already run on.
  let first: TunedIn | null = tuneIn(definition, definition.cues.entry.lap)
  const start               = () => {
    const s    = first ?? tuneIn(definition, definition.cues.entry.lap)
    first      = null
    tuned.time = s.time
    return s
  }
  return { index, definition, start, tuned }
}

/** `?p=3` starts the night at the third programme. */
function firstProgramme (params: URLSearchParams): number {
  const p = Number(params.get('p'))
  return Number.isInteger(p) && p >= 1 && p <= programmes.length ? p - 1 : 0
}

export function useBroadcast (): Broadcast {
  const [ programme, setProgramme ] = useState<Programme | null>(null)
  const [ offered, setOffered ]     = useState(false)
  const [ going, setGoing ]         = useState(false)
  const [ muted, setMuted ]         = useState(true)

  const offeredRef = useRef(false)
  const nextRef    = useRef<Promise<Programme | null> | null>(null)
  const seamRef    = useRef<{ from: number; ms: number; cue: JourneyDefinition['cues']['seam'] } | null>(null)
  const busRef     = useRef<BroadcastBus | null>(null)
  const airRef     = useRef<Programme | null>(null)

  // The night is tuned in once per page (its start and whether it is frozen);
  // a change to either, from the URL, starts it again.
  const dbg    = useDebugParams()
  const slow   = dbg.seam
  const first  = firstProgramme(useSearchParams())
  const frozen = dbg.t !== null

  useEffect(() => {
    let live = true
    prepare(first, frozen).then(p => {
      if (live)
        setProgramme(p)
    })
    return () => {
      live = false
    }
  }, [ first, frozen ])

  // The night's one audio bus, in front of every soundtrack for as long as the
  // broadcast is up (𑁦/audio/broadcastBus).
  useEffect(() => {
    const bus      = createBroadcastBus()
    busRef.current = bus
    installBroadcastBus(bus)
    return () => {
      installBroadcastBus(null)
      bus.dispose()
      busRef.current = null
    }
  }, [])

  // A new programme starts unoffered. Reset once it is on air (the old one's
  // engine is gone by the commit), so a last frame of the old one cannot offer
  // the way on again over the new one.
  useEffect(() => {
    offeredRef.current = false
    airRef.current     = programme
  }, [ programme ])

  const channel   = programme?.index ?? 0
  const following = wrap(channel + 1)

  // Where the programme on air says its way on is: its journey's exit cue.
  const exit = programme?.definition.cues.exit

  const onMarks = useCallback((marks: JourneyMarks) => {
    if (offeredRef.current || !exit)
      return

    const reached = exit === 'signal'
      ? marks.signalAge >= CONFIG.signal.graceSeconds + offerAfter
      : marks.section >= exit.section
    if (!reached)
      return
    offeredRef.current = true
    setOffered(true)

    // The next programme is fetched and tuned in, and its shaders compiled in
    // a throwaway context, while the offer is up and the programme runs on.
    nextRef.current ??= prepare(following, false).then(p => {
      if (p)
        warmCompile(p.definition)
      return p
    })
  }, [ exit, following ])

  const proceed = useCallback(() => {
    const cue = airRef.current?.definition.cues.seam
    if (seamRef.current !== null || !cue)
      return

    const ms        = seamLength(cue) * slow
    seamRef.current = { from: performance.now(), ms, cue }
    setGoing(true)
    busRef.current?.seam(cue.shape, ms)

    const next = nextRef.current ?? prepare(following, false)
    const seam = new Promise(resolve => setTimeout(resolve, ms))
    Promise.all([ next, seam ]).then(([ p ]) => {
      nextRef.current = null
      seamRef.current = null
      setOffered(false)
      setGoing(false)
      if (p)
        setProgramme(p)
    })
  }, [ following, slow ])

  const seam = useCallback((): SeamLook | null => {
    const s = seamRef.current
    return s ? { progress: clamp01((performance.now() - s.from) / s.ms), cue: s.cue } : null
  }, [])

  // The tape's wear: a pure function of the programme's place in the night and
  // the journey time since it was tuned in.
  const wear = useCallback((time: number) => {
    const p = airRef.current
    return p ? tapeWear(p.index, programmes.length, time - p.tuned.time) : 0
  }, [])

  return {
    programme,
    meta:  journeyMeta(programmes[channel])!,
    next:  journeyMeta(programmes[following])!,
    channel,
    count: programmes.length,
    offered,
    going,
    muted,
    setMuted,
    onMarks,
    seam,
    wear,
    proceed,
  }
}
