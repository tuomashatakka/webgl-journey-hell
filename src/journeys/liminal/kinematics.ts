import type { JourneySimulation, SectionEvent, Writable } from '𐕣/journey/types'
import type { TimelineSpec } from '𐕣/journey/timeline'
import { LIMINAL_UNIFORMS } from './uniforms'
import { mix, smoothstep } from '𐕣/math/scalar'

/** One traversal. The literals below predate this constant; it is not a rename. */
export const LIMINAL_LOOP_Z = 550

/** Where the fourth traversal stops being a traversal. */
export const LIMINAL_ABYSS_Z = 2200

/** The walk's pace wherever nothing else sets it. */
const WALK_SPEED = 8.2

/** How far before a seam the rot of the next lap starts to come on. */
const ROT_EASE = 60

const PIECE_W = 0.28

/**
 * Four traversals of six sectors, then the abyss, which is never left. The
 * last sector of the later traversals is the abyss's own hall (sector 666),
 * named by the setpiece it is falling through.
 */
export const LIMINAL_TIMELINE: TimelineSpec = {
  lap: [
    { name: 'POOLROOMS', length: 60 },
    { name: 'THE DESCENT', length: 70 },
    { name: 'CRYSTAL CAVE', length: 80 },
    { name: 'IRON HYDRAULICS', length: 120 },
    { name: 'VOID LABYRINTH', length: 80 },
    { name: 'TRANSITION', length: 140 },
  ],
  ending:    { kind: 'section', afterLaps: 4, section: { name: 'THE ABYSS — THE VOID', length: 200, number: 666 }},
  numbering: 'SECTOR',
}

interface KinematicState {
  loop:      number;
  sector:    number; // 1 to 6, or 666
  descent:   number; // 0..1 progress through sector 666 (0 for non-666)
  setpieceA: number;
  setpieceB: number;
  blend:     number; // 0..1 cross-fade weight between A and B
  localZ:    number;
  secLen:    number;
  fallAmt:   number; // 0..1 continuous fall pitch amount
}

/** The distance walked: everything else is a function of it. */
export interface LiminalSnapshot {
  z: number;
}

/** What the look and the soundtrack read: the distance walked, laps unwrapped. */
export interface LiminalView {
  readonly z: number;
}

// ---- Sector 666 keyframe tables (identical literals to GLSL fsScene) ----

// Number of setpiece slots present for a given loop.
function pieceCount (loop: number): number {
  if (loop === 1)
    return 3
  if (loop === 2)
    return 5
  return 8 // loop >= 3
}

// Setpiece id occupying slot k (0-based) for a given loop.
function pieceAt (loop: number, k: number): number {
  const count = pieceCount(loop)
  const idx   = Math.max(0, Math.min(count - 1, Math.floor(k)))
  if (loop === 1) {
    const list = [ 1, 2, 8 ]
    return list[idx]
  }
  if (loop === 2) {
    const list = [ 1, 2, 3, 4, 8 ]
    return list[idx]
  }

  const list = [ 1, 2, 3, 4, 5, 6, 7, 9 ] // loop >= 3
  return list[idx]
}

// Floor depth target per setpiece id.

// Eye height (camera offset above floor) per setpiece id.

// Continuous fall pitch amount per setpiece id.
function pieceFall (id: number): number {
  if (id === 1)
    return 0.85
  if (id === 6)
    return 0.6
  if (id === 7)
    return 0.9
  if (id === 9)
    return 1
  return 0
}

// Gentle per-piece horizontal sway.

// Per-piece walk speed.
function pieceSpeed (id: number): number {
  if (id === 1)
    return 8.5
  if (id === 2)
    return 5.5
  if (id === 3)
    return 8.2
  if (id === 4)
    return 4.5
  if (id === 5)
    return 4
  if (id === 6)
    return 5
  if (id === 7)
    return 3.5
  if (id === 8)
    return 4
  if (id === 9)
    return 6
  return 8.2
}
// cross-fade width

/**
 * What the heading says in place of the section's name: in the last section of
 * every traversal after the first, which is sector 666 rather than the
 * transition, the setpiece the fall is dominated by; and once the walk has
 * stopped, that it has.
 */
function eventAt (z: number): SectionEvent | undefined {
  if (z >= LIMINAL_ABYSS_Z)
    // The abyss is the traversal it stopped in, for the heading's iteration.
    return { title: z - LIMINAL_ABYSS_Z > 200 ? 'THE ABYSS (STOPPED)' : 'THE ABYSS — THE VOID', lap: 3 }

  const state = getKinematicState(z)
  if (state.sector !== 666)
    return undefined
  return { title: 'THE ABYSS — ' + pieceName(state.blend < 0.5 ? state.setpieceA : state.setpieceB), number: 666 }
}

function pieceName (id: number): string {
  if (id === 1)
    return 'THE BARBED DESCENT'
  if (id === 2)
    return 'THE ASHEN TUNDRA'
  if (id === 3)
    return 'THE THROBBING WOMB'
  if (id === 4)
    return 'THE CRUSHING CITADEL'
  if (id === 5)
    return 'THE MEAT GRINDER'
  if (id === 6)
    return 'THE SPIRAL BRIDGE'
  if (id === 7)
    return 'SIGNAL ENTROPY'
  if (id === 8)
    return 'THE RECOVERY'
  if (id === 9)
    return 'THE VOID'
  return 'THE VOID'
}

// Fixed-length loop timeline definition (LIMINAL_LOOP_Z units per loop)
function getKinematicState (z: number): KinematicState {
  // If we reach the endless fall of the last Loop 3, we stay in it forever
  if (z >= LIMINAL_ABYSS_Z) {
    const localZ = z - LIMINAL_ABYSS_Z
    return {
      loop:      3,
      sector:    666,
      descent:   1,
      setpieceA: 9,
      setpieceB: 9,
      blend:     0,
      localZ,
      secLen:    1000000,
      fallAmt:   1 - smoothstep(0, 200, localZ) * 0.85,
    }
  }

  const loop = Math.floor(z / LIMINAL_LOOP_Z)
  const lz   = z % LIMINAL_LOOP_Z

  if (lz < 60)
    return {
      loop,
      sector:    1,
      descent:   0,
      setpieceA: 0,
      setpieceB: 0,
      blend:     0,
      localZ:    lz,
      secLen:    60,
      fallAmt:   0,
    }
  if (lz < 130)
    return {
      loop,
      sector:    2,
      descent:   0,
      setpieceA: 0,
      setpieceB: 0,
      blend:     0,
      localZ:    lz - 60,
      secLen:    70,
      fallAmt:   0,
    }
  if (lz < 210)
    return {
      loop,
      sector:    3,
      descent:   0,
      setpieceA: 0,
      setpieceB: 0,
      blend:     0,
      localZ:    lz - 130,
      secLen:    80,
      fallAmt:   0,
    }
  if (lz < 330)
    return {
      loop,
      sector:    4,
      descent:   0,
      setpieceA: 0,
      setpieceB: 0,
      blend:     0,
      localZ:    lz - 210,
      secLen:    120,
      fallAmt:   0,
    }
  if (lz < 410)
    return {
      loop,
      sector:    5,
      descent:   0,
      setpieceA: 0,
      setpieceB: 0,
      blend:     0,
      localZ:    lz - 330,
      secLen:    80,
      fallAmt:   0,
    }

  // Sector 6 / 666 transition zone (lz from 410 to 550, length 140)
  const local666 = lz - 410
  if (loop === 0)
    return {
      loop:      0,
      sector:    6,
      descent:   0,
      setpieceA: 0,
      setpieceB: 0,
      blend:     0,
      localZ:    local666,
      secLen:    140,
      fallAmt:   0,
    }

  // Sector 666: continuous setpiece cross-fade model
  const localZ = local666 // 0..140
  const secLen = 140

  const descent = localZ / 140

  const N         = pieceCount(loop)
  const slotF     = descent * N
  const slot      = Math.floor(slotF)
  const frac      = slotF - slot
  const setpieceA = pieceAt(loop, slot)
  const setpieceB = pieceAt(loop, Math.min(slot + 1, N - 1))
  const blend     = smoothstep(1 - PIECE_W, 1, frac)
  const fallAmt   = mix(pieceFall(setpieceA), pieceFall(setpieceB), blend)

  return {
    loop,
    sector: 666,
    descent,
    setpieceA,
    setpieceB,
    blend,
    localZ,
    secLen,
    fallAmt,
  }
}

// Horizontal swaying and alignment offsets

// Camera vertical layout height offset

// Evaluates the physical floor Y elevation


// Determines the player's walking speed dynamically
function getWalkSpeed (z: number): number {
  // Finale endless fall: decay speed but never reach zero, from the pace of the void it falls out of.
  if (z >= LIMINAL_ABYSS_Z) {
    const zFinale = z - LIMINAL_ABYSS_Z
    return Math.max(0.15, mix(pieceSpeed(9), 0.15, smoothstep(0, 250, zFinale)))
  }

  // Every change of pace is eased over a few units, so the walk never jerks:
  // the crawl up the gravity lab's stair, the drop, the wade, and on out of it.
  const state = getKinematicState(z)
  const lz    = z % LIMINAL_LOOP_Z
  let speed   = WALK_SPEED
  speed       = mix(speed, 1.6, smoothstep(326, 334, lz))
  speed       = mix(speed, 18, smoothstep(380, 384, lz))
  speed       = mix(speed, 3.5, smoothstep(400, 404, lz))

  if (state.sector === 6)
    return mix(speed, WALK_SPEED, smoothstep(410, 418, lz))

  if (state.sector === 666) {
    // the abyss's pace comes on as the abyss does (abyssEase in glsl/core.ts), and goes back to the walk before the pools
    const piece = mix(pieceSpeed(state.setpieceA), pieceSpeed(state.setpieceB), state.blend)
    speed       = mix(speed, piece, smoothstep(0, 0.12, state.descent))
    if (state.loop < 3)
      speed = mix(speed, WALK_SPEED, smoothstep(0.85, 1, state.descent))
  }
  return speed
}

/**
 * The laps the rot has had: the lap counter, eased over the last ROT_EASE
 * units before each seam so the corridor's state slides into the next lap's
 * and is the next lap's at the seam. The shader's decayLoop is this, literal
 * for literal; the uniform, the look and every surface read the one curve.
 */
export function rotLaps (z: number): number {
  const last = LIMINAL_ABYSS_Z / LIMINAL_LOOP_Z - 1
  if (z >= LIMINAL_ABYSS_Z - LIMINAL_LOOP_Z)
    // the last lap runs on into the abyss: it has no seam to ease toward
    return last

  const loop = Math.floor(z / LIMINAL_LOOP_Z)
  return loop + smoothstep(LIMINAL_LOOP_Z - ROT_EASE, LIMINAL_LOOP_Z, z - loop * LIMINAL_LOOP_Z)
}

/** The ride as the shell drives every journey: uniforms, position, and what the heading says of the abyss. */
export function createLiminalSimulation (): JourneySimulation<LiminalSnapshot, LiminalView> {
  let z                             = 0
  const out                         = LIMINAL_UNIFORMS.create()
  const view: Writable<LiminalView> = { z: 0 }
  return {
    step: dt => {
      z += getWalkSpeed(z) * dt
    },

    uniforms () {
      out.uPlayerZ   = z
      out.uIteration = rotLaps(z)
      return out
    },

    state () {
      view.z = z
      return view
    },

    snapshot: () => ({ z }),

    restore: saved => {
      z = saved.z
    },

    /** Distance walked, laps unwrapped. */
    position: () => z,

    event: () => eventAt(z),
  }
}
