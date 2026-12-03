// What a journey shows at an instant, built one way for everyone.
//
// The shell's live frame, its frozen `?t=` frame, the transport's replays and
// the bare harness all used to assemble this themselves, and a harness that
// disagreed with the shell would lie about what a URL renders. One function.

import type { FrameUniforms, QualityHints } from '𑁦/gl/uniforms'
import type { SectionLabel } from './label'
import { hudText } from './label'
import type { JourneyRun } from './run'
import { signalLossAt } from './signalLoss'
import type { SignalLoss } from './signalLoss'
import type { JourneyMarks } from './types'


/** What the frame takes from outside the journey. */
export interface FrameInputs {
  pointer: { x: number; y: number };

  /** 1.0 enables heavyEffects-gated branches; 0.0 keeps them cheap. */
  heavy: number;

  /** The quality ladder, 0..1. */
  lod: number;

  quality: QualityHints;

  /** The governor's checkerboard rung is engaged (`FrameUniforms.checkerboard`); false when the frame is pinned. */
  checkerboard: boolean;

  /** The raymarch starts from the pre-march's seeds (`FrameUniforms.premarch`); never on a pinned frame unless `?premarch=1` holds it. */
  premarch?: boolean;

  /** The instant is fixed by the caller (`?t=`, the harness): draw everything every frame, cache nothing across frames. */
  pinned: boolean;
}

/** The renderer's inputs, and what the shell reads of the journey at the same instant. */
export interface JourneyFrame extends FrameUniforms {

  /** The simulation's uniform map, plus uSignalLoss once the signal is going. */
  custom: NonNullable<FrameUniforms['custom']>;
  marks:  JourneyMarks;
  label:  SectionLabel;

  /** The label with its live detail, the way the transport bar shows it. */
  text: string;

  /** The failing signal at this instant. */
  signal: SignalLoss;
}

/**
 * Evaluate a journey at `time`. The signal-loss level rides along as a uniform
 * because a journey whose world reacts to the failing signal has to be told:
 * the CRT pass degrades the picture and knows nothing about the world in it.
 */
export function buildFrame (run: JourneyRun, time: number, inputs: FrameInputs): JourneyFrame {
  const marks  = run.marks(time)
  const label  = run.label(time)
  const signal = signalLossAt(marks.signalAge)
  const custom = run.uniforms()
  if (marks.signalAge)
    custom.uSignalLoss = signal.level

  return { ...inputs, time, custom, state: run.state(), marks, label, text: hudText(label), signal }
}
