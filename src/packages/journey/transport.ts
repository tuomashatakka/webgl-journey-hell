// The tape deck: chapter and lap jumps, and scrubbing along the lap.
//
// The problem it has to solve is that a journey is an *integrator*, not a
// timeline. `z += speed(z) * dt`, and speed depends on where you already are,
// so there is no closed form for "when does section 3 begin" — the only way to
// know is to walk it. Forward and backward are therefore asymmetric:
//
//   forward   — the destination is not known in advance. Step the live
//               simulation fast and watch `marks()` until it gets there. Cheap:
//               the same integration the journey does anyway, many times in
//               one frame.
//
//   backward  — the destination *is* known, because time only ever starts at
//               zero. Every boundary the journey has crossed was crossed while
//               being watched, so the log of "section N began at t" — and of
//               where along the lap every instant was — is complete for
//               everything behind the playhead. Going back reads the log and
//               replays a fresh simulation up to that time.
//
// The log survives jumps, and re-crossing a boundary produces the same time
// again because the replay is deterministic: seekSimulation walks a fixed
// schedule of steps (whole steps, then one remainder) rather than stepping
// until it overshoots. The same schedule is what makes going back cheap: every
// replay leaves a snapshot of the simulation every `CONFIG.transport.snapshotEvery`
// seconds behind it, and the next one starts from the nearest, so a backward
// move or a scrub replays at most that much, whatever the time.
//
// A move is a shuttle, not a cut: the playhead runs to where it is going over
// a fraction of a second to a second and a half (longer the further it goes),
// eased in and out, with the tape spinning, and settles with the tape flash.
// The destination is known before the shuttle starts: behind, from the log;
// ahead, from a probe simulation walked from the live one's snapshot. A seek
// pressed again while one runs carries it on from where it is.

import { CONFIG } from '𐕣/config/config'
import type { JourneyMarks } from './types'
import type { ReplayRequest, ReplayResult } from './replay'
import { createSnapshotCache, seekPlan, seekSimulation, storeSnapshots } from './seek'
import type { SeekPlan } from './seek'


/** What the transport needs from whatever owns the live simulation. */
export interface TransportHost {

  /** A fresh simulation at t = 0. */
  createSimulation(): TransportSim;

  /** Replace the live simulation and clock. Used by every backward move. */
  adopt(sim: TransportSim, time: number): void;

  /** The live simulation and clock. */
  current(): { sim: TransportSim; time: number };

  /** Advance the live simulation by dt and the clock with it. No drawing. */
  advance(dt: number): void;

  /**
   * The same replay on the journey's worker (src/journeys/replayWorker.ts). A long
   * backward move uses it; absent where no worker can run one, and every replay
   * is then on this thread.
   */
  replay?(request: ReplayRequest): Promise<ReplayResult>;
}

interface TransportSim {
  step(dt: number, time: number): void;
  snapshot(): unknown;
  restore(state: unknown): void;

  /** Where it is at `time` (a journey that is a function of the clock reads it). */
  marks(time: number): JourneyMarks;
}

export type TransportAction = 'prev-lap' | 'prev' | 'next' | 'next-lap'
export type TransportMode = 'play' | 'flash' | 'scrub'

export interface TransportState {
  mode: TransportMode;

  /** -1 backward, +1 forward, 0 idle. Signs the tape motion in the CRT pass. */
  scrub: number;

  /** 0..1, eased. Drives the CRT pass's scrub treatment. */
  scrubMix: number;
}

export interface JourneyTransport {

  /** Record where the journey is. Call once per live frame, before drawing. */
  observe(time: number, marks: JourneyMarks): void;

  /** Jump by structure. Ignored mid-scrub. */
  request(action: TransportAction): void;

  /** Seek `seconds` from now (negative goes back). Ignored mid-scrub. */
  skip(seconds: number): void;

  /**
   * Move the playhead to `fraction` (0..1) of the current lap. Called on every
   * pointer move; applied at most once per frame, on the next `tick`.
   */
  scrub(fraction: number): void;

  /** The pointer let go: settle back to play. */
  release(): void;

  /**
   * Apply anything pending and ease the effect mix by one real frame.
   * Returns what the CRT pass and the HUD should show.
   */
  tick(realDt: number): TransportState;

  /** True while scrubbing or flashing — the shell silences audio then. */
  isScrubbing(): boolean;

  /** The engine is torn down: a replay still on the worker is dropped when it lands, and nothing is adopted. */
  dispose(): void;
}


interface Boundary {
  time:    number;
  loop:    number;
  section: number;
}

/** Monotonic (time, progress) pairs for one lap. */
interface Track {
  t: number[];
  p: number[];
}

export function createJourneyTransport (host: TransportHost): JourneyTransport {
  const log: Boundary[] = [{ time: 0, loop: 0, section: 0 }]
  const loopStart       = new Map<number, number>([[ 0, 0 ]])
  const tracks          = new Map<number, Track>()
  const snapshots       = createSnapshotCache()

  let lastLoop    = 0
  let lastSection = 0

  let mode: TransportMode         = 'play'
  let dir                         = 0
  let mix                         = 0
  let flashLeft                   = 0
  let pendingScrub: number | null = null
  let scrubbing                   = false

  /** The move under way: from, to, and how far through it the real clock is. */
  let shuttle: { from: number; to: number; elapsed: number; duration: number } | null = null

  /** A replay is on the worker: the live simulation is frozen until it lands. */
  let busy = false

  /**
   * Which replay the live simulation is waiting for. A worker result is adopted
   * only if it is still this one: a synchronous replay, or a dispose, moves the
   * counter on, so a stale result can never land over a newer state. (The engine
   * can be torn down and attached again, so dispose drops the pending replay and
   * nothing more: the transport goes on working afterwards.)
   */
  let job = 0

  /** What a replay step costs on this journey: the seed until this thread has replayed it, then the measure. */
  let msPerStep = CONFIG.transport.replayStepMs

  const marksOf = (): JourneyMarks => {
    const { sim, time } = host.current()
    return sim.marks(time)
  }

  const record = (time: number, m: JourneyMarks) => {
    let track = tracks.get(m.loop)
    if (!track) {
      track = { t: [], p: []}
      tracks.set(m.loop, track)
    }

    const n = track.t.length
    if (n === 0 || time > track.t[n - 1] && m.progress >= track.p[n - 1] + CONFIG.transport.sampleStep) {
      track.t.push(time)
      track.p.push(m.progress)
    }

    if (m.loop === lastLoop && m.section === lastSection)
      return
    lastLoop    = m.loop
    lastSection = m.section
    log.push({ time, loop: m.loop, section: m.section })

    const prev = loopStart.get(m.loop)
    if (prev === undefined || time < prev)
      loopStart.set(m.loop, time)
  }

  /** Start time of the section containing `time`, from the log. */
  const sectionStart = (time: number): number => {
    for (let i = log.length - 1; i >= 0; i--)
      if (log[i].time <= time + 1e-6)
        return log[i].time
    return 0
  }

  /** Start time of the section before the one containing `time`. */
  const previousSectionStart = (time: number): number => {
    const here = sectionStart(time)
    for (let i = log.length - 1; i >= 0; i--)
      if (log[i].time < here - 1e-6)
        return log[i].time
    return 0
  }

  /** When lap `loop` was at `progress`, interpolated from its track. */
  const timeAtProgress = (loop: number, progress: number): number => {
    const track = tracks.get(loop)
    const start = loopStart.get(loop) ?? 0
    if (!track || track.t.length === 0 || progress <= track.p[0])
      return start

    let lo = 0
    let hi = track.p.length - 1
    if (progress >= track.p[hi])
      return track.t[hi]
    while (hi - lo > 1) {
      const mid = lo + hi >> 1
      if (track.p[mid] <= progress)
        lo = mid
      else
        hi = mid
    }

    const k = (progress - track.p[lo]) / Math.max(1e-9, track.p[hi] - track.p[lo])
    return track.t[lo] + (track.t[hi] - track.t[lo]) * k
  }

  /**
   * Make a fresh simulation at `t` the live one. The log stays authoritative —
   * re-observing on the way back would append duplicates for boundaries already
   * recorded on the way out.
   */
  const adoptAt = (sim: TransportSim, t: number) => {
    host.adopt(sim, t)

    const m     = marksOf()
    lastLoop    = m.loop
    lastSection = m.section
  }

  /** Replay a fresh simulation up to `t` on this thread (from the nearest snapshot behind it) and make it the live one. */
  const seekHere = (t: number) => {
    job++
    busy = false

    const started = performance.now()
    const sim     = host.createSimulation()
    const taken   = seekSimulation(sim, t, CONFIG.transport.seekDt, snapshots)
    if (taken > 0)
      msPerStep = (msPerStep + (performance.now() - started) / taken) / 2
    adoptAt(sim, t)
  }

  /**
   * The same replay, on the journey's worker. The tape spins until its state
   * lands; a failed worker replays here instead, so the move always happens.
   */
  const seekAway = (t: number, plan: SeekPlan, replay: (request: ReplayRequest) => Promise<ReplayResult>) => {
    const dt = CONFIG.transport.seekDt
    const id = ++job
    busy     = true
    dir      = -1
    replay({ t, dt, from: plan.from, every: plan.every })
      .then(result => {
        if (id !== job)
          return
        storeSnapshots(snapshots, dt, plan.every, result.snapshots)

        const sim = host.createSimulation()
        sim.restore(result.state)
        adoptAt(sim, t)
      })
      .catch(() => {
        if (id === job)
          seekHere(t)
      })
      .finally(() => {
        if (id !== job)
          return
        busy = false
        if (!scrubbing)
          flash(-1)
      })
  }

  /** Move the live simulation to `t`: on this thread when the replay is short, on the worker when its estimate is long. */
  const seekTo = (t: number) => {
    const target = Math.max(0, t)
    const plan   = seekPlan(snapshots, target, CONFIG.transport.seekDt)
    if (host.replay && plan.steps * msPerStep > CONFIG.transport.workerReplayMs)
      seekAway(target, plan, host.replay)
    else
      seekHere(target)
  }

  /** Step the live simulation until `arrived` says so (or the budget runs out). */
  const forwardUntil = (arrived: (now: JourneyMarks) => boolean) => {
    let spent = 0
    let steps = 0
    while (steps++ < CONFIG.transport.maxSeekSteps && spent < CONFIG.transport.forwardBudget) {
      host.advance(CONFIG.transport.searchDt)
      spent += CONFIG.transport.searchDt

      const now = marksOf()
      record(host.current().time, now)
      if (arrived(now) || now.terminal)
        return
    }
  }

  /**
   * When the live simulation would arrive, without moving it: a probe made
   * from its snapshot walks ahead at the search step. The terminal instant, or
   * the budget's end, if it never does.
   */
  const arrivalAhead = (arrived: (now: JourneyMarks) => boolean): number => {
    const { sim, time } = host.current()
    const probe         = host.createSimulation()
    probe.restore(sim.snapshot())

    let t     = time
    let steps = 0
    while (steps++ < CONFIG.transport.maxSeekSteps && t - time < CONFIG.transport.forwardBudget) {
      t += CONFIG.transport.searchDt
      probe.step(CONFIG.transport.searchDt, t)

      const now = probe.marks(t)
      if (arrived(now) || now.terminal)
        break
    }
    return t
  }

  /** Start a shuttle to `to` from where the live simulation is (or carry one on). */
  const shuttleTo = (to: number) => {
    const { time } = host.current()
    const target   = Math.max(0, to)
    const distance = Math.abs(target - time)
    if (distance < 1e-6)
      return

    const { min, max, perRootSecond } = CONFIG.transport.shuttle
    shuttle = { from: time, to: target, elapsed: 0, duration: Math.min(max, min + perRootSecond * Math.sqrt(distance)) }
    dir     = Math.sign(target - time)
  }

  /**
   * One real frame of the shuttle: the playhead is eased from where it set out
   * to where it is going. Ahead it steps the live simulation (recording as it
   * goes, so the log has every boundary crossed); behind it replays, here or on
   * the worker, and waits for a replay that is away. At the end it settles with
   * the flash.
   */
  const stepShuttle = (dt: number) => {
    if (!shuttle || busy)
      return
    shuttle.elapsed += dt

    const k        = Math.min(1, shuttle.elapsed / shuttle.duration)
    const want     = shuttle.from + (shuttle.to - shuttle.from) * k * k * (3 - 2 * k)
    const { time } = host.current()
    let ended      = k >= 1
    // (a shuttle only moves its own way: a search step past `want` is not undone)
    if (dir > 0 && want > time) {
      let steps = 0
      while (host.current().time < want && steps++ < CONFIG.transport.maxSeekSteps) {
        host.advance(CONFIG.transport.searchDt)

        const now = marksOf()
        record(host.current().time, now)
        if (now.terminal) {
          ended = true
          break
        }
      }
    }
    else if (dir < 0 && want < time)
      seekTo(want)

    if (!ended)
      return

    const direction = dir
    shuttle         = null
    // (a last replay still away flashes when it lands)
    if (!busy)
      flash(direction)
  }

  const flash = (direction: number) => {
    dir       = direction
    mode      = 'flash'
    flashLeft = CONFIG.transport.flashSeconds
  }

  const applyScrub = (fraction: number) => {
    const m = marksOf()
    const f = Math.min(1, Math.max(0, fraction))
    if (f < m.progress) {
      dir = -1
      seekTo(timeAtProgress(m.loop, f))
    }
    else if (f > m.progress) {
      dir = 1

      const loop = m.loop
      forwardUntil(now => now.loop !== loop || now.progress >= f)
    }
  }

  const moveForward = (action: TransportAction, { loop, section }: JourneyMarks) => {
    shuttleTo(arrivalAhead(action === 'next'
      ? now => now.section !== section || now.loop !== loop
      : now => now.loop !== loop))
  }

  /**
   * Media convention: back to the start of this chapter (or lap), unless you
   * have only just entered it, in which case one further.
   */
  const backTarget = (action: TransportAction, time: number, loop: number): number => {
    if (action === 'prev') {
      const here = sectionStart(time)
      return time - here > CONFIG.transport.graceSection ? here : previousSectionStart(time)
    }

    const here = loopStart.get(loop) ?? 0
    return time - here > CONFIG.transport.graceLoop ? here : loopStart.get(loop - 1) ?? 0
  }

  return {
    observe (time, marks) {
      record(time, marks)
    },

    request (action) {
      if (scrubbing || busy)
        return

      const { time } = host.current()
      const m        = marksOf()
      if (action === 'next' || action === 'next-lap')
        moveForward(action, m)
      else if (time > 1e-6)
        shuttleTo(backTarget(action, time, m.loop))
    },

    skip (seconds) {
      if (scrubbing || busy)
        return

      const { time } = host.current()
      if (seconds < 0 && time <= 1e-6)
        return
      // pressed again while one runs: carried on from where it is, to further on
      shuttleTo((shuttle ? shuttle.to : time) + seconds)
    },

    scrub (fraction) {
      shuttle      = null
      scrubbing    = true
      mode         = 'scrub'
      pendingScrub = fraction
    },

    release () {
      if (!scrubbing)
        return
      // A scrub that lands while a replay is pending waits for it: tick applies it then.
      if (pendingScrub !== null && !busy) {
        applyScrub(pendingScrub)
        pendingScrub = null
      }
      scrubbing = false
      mode      = 'play'
    },

    tick (realDt) {
      const dt = Math.min(Math.max(realDt, 0), 0.1)

      if (pendingScrub !== null && !busy) {
        applyScrub(pendingScrub)
        pendingScrub = null
      }

      stepShuttle(dt)

      if (mode === 'flash') {
        flashLeft -= dt
        if (flashLeft <= 0)
          mode = 'play'
      }

      // A shuttle, or a replay on the worker, is shown as a scrub: the tape spins, and the engine holds the clock.
      const shown = busy || shuttle ? 'scrub' : mode

      // Ease in hard, ease out slowly — a tape settles, it does not snap.
      const wanted = shown === 'play' ? 0 : 1
      const rate   = wanted > mix ? 10 : 3.5
      mix += (wanted - mix) * Math.min(1, rate * dt)
      if (mix < 0.002)
        mix = 0

      return { mode: shown, scrub: mix > 0 ? dir : 0, scrubMix: mix }
    },

    isScrubbing () {
      return busy || shuttle !== null || mode !== 'play'
    },

    dispose () {
      busy    = false
      shuttle = null
      job++
    },
  }
}
