// The veilbreak's finishing, as the shared film takes it (docs/pipeline.md).
// The shader hands the film linear light: no curve, no gamma, no vignette.
// The film has those, and what the walk does to them: the picture hardens and
// drains as the rot comes on, the corners close, and at the end they close
// and open with the heart.

import type { FrameUniforms } from '𐕣/gl/uniforms'
import type { VeilbreakView } from './kinematics'


/** The look, filled in place each frame: the film copies what it is handed (`resolveLook`), so one object serves. */
const LOOK = {
  exposure:   1.1,
  tone:       'aces' as const,
  gamma:      [ 2.2, 2.2, 2.2 ] as const,
  contrast:   0,
  saturation: 0,
  gain:       [ 1, 1, 1 ] as [ number, number, number ],
  bloom:      { threshold: 0.95, strength: 0.32, radius: 1 },
  vignette:   0,
  grain:      0,
}

export function veilbreakLook ({ state: { rot, heartbeat }}: FrameUniforms<VeilbreakView>) {
  LOOK.contrast   = 0.38 + 0.14 * rot
  LOOK.saturation = 1.08 - 0.14 * rot
  // The rot's own cast: a little of the green goes.
  LOOK.gain[1]  = 1 - 0.05 * rot
  LOOK.gain[2]  = 1 + 0.03 * rot
  LOOK.vignette = 0.5 + 0.14 * rot + 0.22 * heartbeat
  LOOK.grain    = 0.028 + 0.022 * rot
  return LOOK
}

// perf: no draw of its own: the shared film runs once a frame whatever this
// says. One object for the life of the page, six stores a frame, no allocation
// here (the film's `resolveLook` makes its own copy).
