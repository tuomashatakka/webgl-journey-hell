import { CONFIG } from '𐕣/config/config'
import type { TimelineSpec } from '𐕣/journey/timeline'

// Twelve seconds per section at default speed gives each place room to land.
// The shader is built from these (shader.ts), so they are the one source.
export const SKYBRIDGES_SPEED  = 5
export const SKYBRIDGES_LOOP_Z = 540

/** The detonation: the lap-three boundary, in seconds of run. */
export const SKYBRIDGES_BLAST_T = CONFIG.signal.lossLaps.skybridges * SKYBRIDGES_LOOP_Z / SKYBRIDGES_SPEED

// Nine places on one continuous first-person run, 60 m each. The shader keeps
// each section's set piece in its own z band. See docs/journeys/skybridges.md.
// No simulation: the run is a constant speed (the journey's `clock`), and the
// detonation plays at full picture for holdSeconds before the signal goes.
export const SKYBRIDGES_TIMELINE: TimelineSpec = {
  lap: [
    { name: 'DAWN APPROACH', length: 60 },
    { name: 'THE INTERCHANGE', length: 60 },
    { name: 'THE CURTAIN WALL', length: 60 },
    { name: 'THE WIRE', length: 60 },
    { name: 'THE GLASS LINE', length: 60 },
    { name: 'THE CANYON', length: 60 },
    { name: 'FROST GALLERY', length: 60 },
    { name: 'NIGHT HELIX', length: 60 },
    { name: 'THE CROWN', length: 60 },
  ],
  ending:    { kind: 'laps', laps: CONFIG.signal.lossLaps.skybridges, hold: CONFIG.signal.holdSeconds.skybridges },
  numbering: 'SECTION',
}
