// The seam between two programmes, as the CRT pass draws it.
//
// The outgoing programme's cue (`cues.seam`) says what the way out is: a slit
// of light or a flat dark (a channel flip: the picture rolls, blanks and bursts
// into snow) or a line at the horizon or water coming over (a tear: a band
// rolling through the picture, snow and fog behind it). Colour and fog are the
// cue's. The seam lasts `CONFIG.broadcast.seam` for its kind.

import { CONFIG } from '𑁦/config/config'
import type { SeamDraw } from '𑁦/gl/outputPass'
import type { SeamCue } from './definition'


const SHAPES: Record<SeamCue['shape'], number> = { void: 0, doorway: 1, horizon: 2, water: 3 }

/** What the host says about a seam in progress. */
export interface SeamLook {

  /** 0..1 through the seam. */
  progress: number;
  cue:      SeamCue;
}

/** How long the seam out of a programme with this cue takes, in ms, at normal speed. */
export function seamLength (cue: SeamCue): number {
  const { tearMs, flipMs } = CONFIG.broadcast.seam
  return SHAPES[cue.shape] >= 2 ? tearMs : flipMs
}

/** The seam as the output pass takes it: the colour in display space. */
export function seamDraw ({ progress, cue }: SeamLook): SeamDraw {
  const [ r, g, b ] = cue.colour
  return {
    progress,
    shape:  SHAPES[cue.shape],
    colour: [ r ** (1 / 2.2), g ** (1 / 2.2), b ** (1 / 2.2) ],
    fog:    cue.fog,
  }
}
