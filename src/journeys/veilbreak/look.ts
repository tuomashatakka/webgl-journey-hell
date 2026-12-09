// The finishing, as the shared film takes it (docs/pipeline.md).

import type { Look } from '𑁦/gl/look'


export const veilbreakLook: Partial<Look> = {
  tone:  'aces',
  gamma: [ 2.2, 2.2, 2.2 ] as const,
}
