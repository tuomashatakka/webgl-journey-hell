// The veilbreak's finishing, as the shared film takes it (docs/pipeline.md).
// The shader hands the film linear light: no curve, no gamma, no vignette.
// The film has those, and what the walk does to them: the picture hardens and
// drains as the rot comes on, the corners close, and at the end they close
// and open with the heart.

import type { FrameUniforms } from '𑁦/gl/uniforms'
import type { VeilbreakView } from './kinematics'


export function veilbreakLook ({ state: { rot, heartbeat }}: FrameUniforms<VeilbreakView>) {
  return {
    exposure:   1.1,
    tone:       'aces' as const,
    gamma:      [ 2.2, 2.2, 2.2 ] as const,
    contrast:   0.38 + 0.14 * rot,
    saturation: 1.08 - 0.14 * rot,
    // The rot's own cast: a little of the green goes.
    gain:       [ 1, 1 - 0.05 * rot, 1 + 0.03 * rot ] as const,
    bloom:      { threshold: 0.95, strength: 0.32, radius: 1 },
    vignette:   0.5 + 0.14 * rot + 0.22 * heartbeat,
    grain:      0.028 + 0.022 * rot,
  }
}
