// The hollow orchard's finishing, as the shared film takes it (docs/pipeline.md):
// what its shader used to do in the last forty lines.

import { vector } from '𑁦/gl/uniforms'
import type { FrameUniforms } from '𑁦/gl/uniforms'


/** The old shader's gamma: pow(col, 0.90), which is the film's 1 / gamma. */
const GAMMA = 1 / 0.90

/**
 * The sickness grade (1.08 / 0.90 / 1.06 at full rot) and the breathing (0.94 to
 * 1.00) were multiplies applied after the old gamma. Gamma is a power, so a
 * factor k applied after it is the factor k^(1/gamma) applied before it:
 * (c * k)^g = c^g * k^g. Both fold into the film's gain and exposure that way.
 * The film clamps to 0..1 where the old shader clamped to 1.7; the difference
 * only shows in highlights the output clips anyway.
 */
export function hollowOrchardLook (frame: FrameUniforms) {
  const rot    = vector(frame.custom, 'uWalk', [ 0, 0, 0, 0 ])[3]
  const breath = vector(frame.custom, 'uPulse', [ 0, 0, 0, 0 ])[0]
  const grade  = (k: number) => (1 + rot * (k - 1)) ** GAMMA
  return {
    exposure: (0.94 + 0.06 * breath) ** GAMMA,
    tone:     'none' as const,
    vignette: 0.55 + 0.25 * rot,
    bloom:    { threshold: 0.75, strength: 0.5, radius: 1 },
    gamma:    [ GAMMA, GAMMA, GAMMA ] as const,
    gain:     [ grade(1.08), grade(0.90), grade(1.06) ] as const,
    grain:    0.035,
  }
}
