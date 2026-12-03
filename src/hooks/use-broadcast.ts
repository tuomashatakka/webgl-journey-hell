'use client'

// The late broadcast as React state (docs/refactor-plan.md, CONFIG.broadcast):
// which programme is on, the one after it on its way, whether the way on is
// offered, the seam between them, and the sound carried across it.
//
// Nothing moves on by itself. A programme runs into its ending; a few seconds
// into its signal going, the next programme is offered and fetched, and the
// programme runs on, failing, until the viewer takes the offer. Then the tape
// shuttles off into noise (the seam), and the next one is tuned in, a lap or
// two before its own ending. After the last, channel one comes back.

import { useCallback, useEffect, useRef, useState } from 'react'
import { CONFIG } from '𑁦/config/config'
import type { JourneyDefinition, JourneyMeta, SeamCue } from '𑁦/journey/definition'
import { tuneIn } from '𑁦/journey/tuneIn'
import type { TunedIn } from '𑁦/journey/tuneIn'
import type { JourneyMarks } from '𑁦/journey/types'
import { useSearchParams } from 'next/navigation'
import { clamp01 } from '𑁦/math/scalar'
import { journeyMeta } from '✦/journeys/catalog'
import { loadJourney } from '✦/journeys/load'
import { useDebugParams } from '✦/hooks/use-debug-params'


const { programmes, offerAfter, seamMs } = CONFIG.broadcast

interface Programme {

  /** Its place in the running order, from zero. */
  index:      number;
  definition: JourneyDefinition;

  /** Where it is tuned in; absent under `?t=`, which replays from zero. */
  start?: () => TunedIn;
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

  /** How the seam out of the programme on air looks (its journey's `cues.seam`). */
  seamCue: SeamCue | null;

  /** Whether the viewer had the sound on, carried from one programme to the next. */
  muted:    boolean;
  setMuted: (muted: boolean) => void;
  onMarks:  (marks: JourneyMarks) => void;
  seam:     () => number;
  proceed:  () => void;
}

const wrap = (i: number) => (i % programmes.length + programmes.length) % programmes.length

/** A programme's code, tuned in where the running order says. */
async function prepare (index: number, frozen: boolean): Promise<Programme | null> {
  const definition = await loadJourney(programmes[index])
  if (!definition)
    return null
  if (frozen)
    return { index, definition }

  // Walked once now, while there is time; a remount (StrictMode, a lost
  // context) walks it again rather than reusing a simulation already run on.
  let first: TunedIn | null = tuneIn(definition, definition.cues.entry.lap)
  const start               = () => {
    const s = first ?? tuneIn(definition, definition.cues.entry.lap)
    first   = null
    return s
  }
  return { index, definition, start }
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
  const seamFrom   = useRef<number | null>(null)

  // The night is tuned in once per page (its start and whether it is frozen);
  // a change to either, from the URL, starts it again.
  const dbg    = useDebugParams()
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

  // A new programme starts unoffered. Reset once it is on air (the old one's
  // engine is gone by the commit), so a last frame of the old one cannot offer
  // the way on again over the new one.
  useEffect(() => {
    offeredRef.current = false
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
    nextRef.current ??= prepare(following, false)
  }, [ exit, following ])

  const proceed = useCallback(() => {
    if (seamFrom.current !== null)
      return
    seamFrom.current = performance.now()
    setGoing(true)

    const next = nextRef.current ?? prepare(following, false)
    const seam = new Promise(resolve => setTimeout(resolve, seamMs))
    Promise.all([ next, seam ]).then(([ p ]) => {
      nextRef.current  = null
      seamFrom.current = null
      setOffered(false)
      setGoing(false)
      if (p)
        setProgramme(p)
    })
  }, [ following ])

  const seam = useCallback(() => seamFrom.current === null ? 0 : clamp01((performance.now() - seamFrom.current) / seamMs), [])

  return {
    programme,
    meta:    journeyMeta(programmes[channel])!,
    next:    journeyMeta(programmes[following])!,
    channel,
    count:   programmes.length,
    offered,
    going,
    seamCue: programme?.definition.cues.seam ?? null,
    muted,
    setMuted,
    onMarks,
    seam,
    proceed,
  }
}
