// The skybridges' finishing, as the shared film takes it (docs/pipeline.md):
// every build hands the film linear light (the exposure is the shader's, before
// the tone curve), and the film does the tone curve and the gamma. The ending
// and the falloff come after the encode, as display effects (ending.ts).

import type { Look } from '𑁦/gl/look'


/** ACES and the display's 2.2 encode. */
export const skybridgesLook: Partial<Look> = {
  tone:  'aces',
  gamma: [ 2.2, 2.2, 2.2 ] as const,
}
