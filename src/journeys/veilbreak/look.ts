// The veilbreak's finishing, as the shared film takes it (docs/pipeline.md).
// The shader hands the film linear light: no curve, no gamma, no vignette.
// The film has those, and what the walk does to them: the picture hardens and
// drains as the rot comes on, the corners close, and at the end they close
// and open with the heart. The white city is clean while it is calm
// (finale.ts): the corners open, and the hardness, the grain and most of the
// bloom go.

import type { FrameUniforms } from '𐕣/gl/uniforms'
import { UTOPIA_AT } from './finale'
import type { VeilbreakView } from './kinematics'


/** The look, filled in place each frame: the film copies what it is handed (`resolveLook`), so one object serves. */
const LOOK = {
  exposure:   1.25,
  tone:       'aces' as const,
  gamma:      [ 2.2, 2.2, 2.2 ] as const,
  contrast:   0,
  saturation: 0,
  gain:       [ 1, 1, 1 ] as [ number, number, number ],
  bloom:      { threshold: 0.6, strength: 0.3, radius: 1.6 },
  vignette:   0,
  grain:      0,
}

export function veilbreakLook ({ state: { rot, heartbeat, calm, ended }}: FrameUniforms<VeilbreakView>) {
  const sick = rot * (1 - calm)
  const hard = 1 - 0.7 * calm

  LOOK.contrast   = (0.2 + 0.14 * rot) * (1 - 0.45 * calm)
  LOOK.saturation = 0.96 - 0.12 * sick
  // The rot's own cast: a little of the green goes.
  LOOK.gain[1]  = 1 - 0.05 * sick
  LOOK.gain[2]  = 1 + 0.03 * sick
  LOOK.vignette = (0.36 + 0.14 * rot) * hard + 0.22 * heartbeat
  LOOK.grain    = (0.028 + 0.022 * rot) * hard
  // A white world has no use for a glow round every bright thing: it would be one haze. (It goes under the white.)
  LOOK.bloom.strength = 0.3 * (ended > UTOPIA_AT ? 0.25 : 1 - 0.75 * calm)
  return LOOK
}

// perf: no draw of its own: the shared film runs once a frame whatever this
// says. One object for the life of the page, seven stores a frame, no allocation
// here (the film's `resolveLook` makes its own copy).
