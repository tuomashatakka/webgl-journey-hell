// The wearing tape: how worn the broadcast's picture is at a point in the night.
//
// Wear is a pure function of where the night is (the programme's place in the
// running order and the seconds it has been on air), so `?p=` and `?t=` give
// the same tape every time. Each of the CRT's idle tape parameters is a curve
// from fresh to worn over it (`CONFIG.broadcast.tape`).

import { CONFIG } from '𑁦/config/config'
import type { TapeLook } from '𑁦/gl/outputPass'
import { clamp01 } from '𑁦/math/scalar'


const { tape } = CONFIG.broadcast

type CurveProps = { fresh: number; worn: number; curve: number }

/** 0..1 across the night: programme `index` of `count`, `seconds` into it. */
export function tapeWear (index: number, count: number, seconds: number): number {
  return clamp01((index + clamp01(seconds / tape.programmeSeconds)) / count)
}

/** One parameter's value at a wear. */
function curve ({ fresh, worn, curve: power }: CurveProps, wear: number): number {
  return fresh + (worn - fresh) * wear ** power
}

/** The CRT's tape parameters at a wear (0 fresh, 1 the end of the night). */
export function tapeLook (wear: number): TapeLook {
  return {
    noise:      curve(tape.noise, wear),
    wobble:     curve(tape.wobble, wear),
    bleed:      curve(tape.bleed, wear),
    headSwitch: curve(tape.headSwitch, wear),
    dropouts:   curve(tape.dropouts, wear),
  }
}
