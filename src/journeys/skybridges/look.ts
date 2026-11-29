// The skybridges' finishing, as the shared film takes it (docs/pipeline.md):
// what its shader used to do at the end of main(). Every build hands the film
// linear light (the exposure and the ending are the shader's, before the tone
// curve); the film does the tone curve, the gamma and the vignette.

import type { Look } from '𑁦/gl/look'


/**
 * ACES, the display's 2.2 encode, and the corners darkened on the encoded
 * picture (the run's own quadratic falloff, approximated by the film's curve).
 */
export const skybridgesLook: Partial<Look> = {
  tone:                'aces',
  gamma:               [ 2.2, 2.2, 2.2 ] as const,
  vignette:            0.28,
  vignetteAfterEncode: true,
}
