// The engine's frame listeners: the observers told what it drew. The engine
// calls `notify` once per drawn frame (live or frozen); a listener subscribes
// with `add` and gets back the unsubscribe. Nothing is built for a frame that
// nobody listens to, and the one tick object is rewritten each frame.

import type { CustomUniforms } from '𐕣/gl/uniforms'
import type { JourneyMarks } from './types'


/** What a drawn frame was drawn with. One object, rewritten each frame: a listener that keeps it must copy it. */
export interface FrameTick {
  time:   number;
  frozen: boolean;
  custom: CustomUniforms | undefined;
  marks:  JourneyMarks | null;
}

export type FrameListener = (tick: FrameTick) => void

export interface FrameListeners {

  /** Subscribes a listener. Returns the unsubscribe. */
  add(listener: FrameListener): () => void;

  /** Tells every listener of a drawn frame. */
  notify(time: number, frozen: boolean, frame: Pick<FrameTick, 'custom' | 'marks'>): void;
}

export function createFrameListeners (): FrameListeners {
  const listeners       = new Set<FrameListener>()
  const tick: FrameTick = { time: 0, frozen: false, custom: undefined, marks: null }
  return {
    add (listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    notify (time, frozen, frame) {
      if (listeners.size === 0)
        return

      tick.time   = time
      tick.frozen = frozen
      tick.custom = frame.custom
      tick.marks  = frame.marks
      for (const listener of listeners)
        listener(tick)
    },
  }
}
