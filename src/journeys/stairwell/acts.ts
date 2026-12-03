// What each act stands under, and how bright the picture is let to be there:
// the renderer lights the scene from it, the look exposes the film by it.

import { smoothstep } from '𑁦/math/scalar'
import { PURGATORY_LENGTH, SEAM_HALF, STAIRWELL_SECTIONS } from './kinematics'
import type { StairwellView } from './kinematics'


/** Index 6 is purgatory. */
export const ACTS: ActLight[] = [
  { sky: 'DAWN', yaw: -0.3, sun: 5, exposure: 0.95 },
  { sky: 'OVERCAST', yaw: -0.2, sun: 0.8, exposure: 1.35 },
  { sky: 'DAY', yaw: -0.38, sun: 7, exposure: 0.8 },
  { sky: 'EVENING', yaw: -0.36, sun: 6, exposure: 0.85 },
  { sky: 'HAZE', yaw: -0.24, sun: 5, exposure: 0.75 },
  { sky: 'AURORA', yaw: 0, sun: 0, exposure: 2.8 },
  { sky: 'OVERCAST', yaw: 0.35, sun: 0, exposure: 1.3 },
]

const LENGTHS = [ ...STAIRWELL_SECTIONS.map(s => s.end - s.start), PURGATORY_LENGTH ]
const SEAM    = SEAM_HALF

export interface ActLight {
  sky:      string;
  yaw:      number;
  sun:      number;
  exposure: number;
}

/** The act the frame is in, the one behind it, the one ahead and the one framed in the far bore. */
export function actsAt (view: StairwellView) {
  const a = ACTS[Math.round(view.section)] ?? ACTS[0]
  const b = ACTS[Math.round(view.nextSection)] ?? a
  return {
    a,
    b,
    c: ACTS[Math.round(view.farSection)] ?? b,
    p: ACTS[Math.round(view.prevSection)] ?? a,
  }
}

/**
 * Exposure is blended across each seam by where the camera is, exactly as the
 * slope is: half-and-half at the middle of the tunnel, from either side, so the
 * switch of act changes nothing.
 */
export function exposureAt (view: StairwellView) {
  const { a, b, p } = actsAt(view)
  const len         = LENGTHS[Math.round(view.section)] ?? 70
  const z           = view.sectionProgress * len
  return (p.exposure + (a.exposure - p.exposure) * smoothstep(-SEAM, SEAM, z)) *
    (1 - smoothstep(len - SEAM, len + SEAM, z)) + b.exposure * smoothstep(len - SEAM, len + SEAM, z)
}
