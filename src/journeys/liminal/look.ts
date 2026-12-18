// The liminal's finish, on the shared pipeline (docs/pipeline.md). It has no
// passes of its own: no lens, no scanlines, no fades. The film does all of it:
// the long bloom the rot brings on (none on the first lap, wider each lap,
// calmed in the abyss), the enclosing vignette, and the colour the rot drains
// the picture toward, as the grade's gain. What the app's CRT adds is the
// app's, as for every journey.

import { clamp, mix, smoothstep } from '𐕣/math/scalar'
import type { FrameUniforms } from '𐕣/gl/uniforms'
import { LIMINAL_ABYSS_Z, rotLaps } from './kinematics'
import type { LiminalView } from './kinematics'


/** The oxblood the rot drains toward, as a gain per channel. */
const ROT_GAIN = [ 1.15, 0.72, 0.65 ] as const

/**
 * The enclosing shadow, the long bloom and the rot's drain, all following the
 * laps walked (eased across each seam, so nothing steps). The tone is a clamp:
 * the scene is drawn as the old 8-bit target held it.
 */
export function liminalLook ({ state: { z }}: FrameUniforms<LiminalView>) {
  const decay = clamp(rotLaps(z) * 0.15, 0, 0.9)
  const calm  = smoothstep(LIMINAL_ABYSS_Z, LIMINAL_ABYSS_Z + 300, z)
  const drain = decay * 0.75
  return {
    vignette:      0.82,
    vignetteInner: 0.38,
    vignetteOuter: 0.95,
    vignetteFrame: true,
    gain:          [ mix(1, ROT_GAIN[0], drain), mix(1, ROT_GAIN[1], drain), mix(1, ROT_GAIN[2], drain) ] as const,
    bloom:         { threshold: 0, strength: decay * 0.55 * (1 - calm * 0.85) * 0.15, radius: 1.5 },
  }
}
