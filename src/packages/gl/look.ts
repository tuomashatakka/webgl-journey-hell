// The look: what the shared film does to a journey's HDR frame. Every field has
// an identity, so a journey names only what it changes; a journey whose look is
// all identity (and which asks for 8-bit) shows exactly what its renderer drew.

import type { FrameUniforms } from '𐕣/gl/uniforms'


const LOOK_IDENTITY: Look = {
  exposure:            1,
  tone:                'none',
  white:               2.7,
  contrast:            0,
  saturation:          1,
  lift:                [ 0, 0, 0 ],
  gamma:               [ 1, 1, 1 ],
  gain:                [ 1, 1, 1 ],
  bloom:               { threshold: 1, strength: 0, radius: 1 },
  vignette:            0,
  vignetteAfterEncode: false,
  vignetteInner:       0.42,
  vignetteOuter:       1.12,
  vignetteFrame:       false,
  grain:               0,
}

type Vec3 = readonly [ number, number, number ]

type Tone = 'aces' | 'reinhard' | 'none'

export interface Look {

  /** Linear multiplier on the scene (and its bloom), before the tone curve. */
  exposure: number;
  tone:     Tone;

  /** The Reinhard white point: where a highlight stops being a surface. */
  white: number;

  /** 0..1, how far toward the S curve (smoothstep) the toned picture is pushed. */
  contrast: number;

  /** 1 as drawn, 0 grey. */
  saturation: number;

  /** Colour grade on the toned picture: gain, then lift, then 1/gamma. */
  lift:  Vec3;
  gamma: Vec3;
  gain:  Vec3;

  /** `strength` 0 builds no chain; `threshold` is the soft knee's centre, in linear light. */
  bloom: { threshold: number; strength: number; radius: number };

  /** 0..1, how much the corners darken. */
  vignette: number;

  /**
   * Where the vignette darkens: before the gamma encode, in linear light (the
   * default), or after it, on the encoded picture as a display would show it.
   */
  vignetteAfterEncode: boolean;

  /** Where the darkening starts and where it is complete, as a distance from the centre. */
  vignetteInner: number;
  vignetteOuter: number;

  /** Measure that distance in fractions of the frame (an ellipse) instead of in frame heights (a circle). */
  vignetteFrame: boolean;

  /** Amplitude of the per-frame grain. */
  grain: number;
}

/** What a journey writes: any part of a look. */
type LookSpec = Partial<Omit<Look, 'bloom'>> & { bloom?: Partial<Look['bloom']> }

/** A look, or one that follows the frame (a vignette that tightens with speed). */
export type LookSource<V = unknown> = LookSpec | ((frame: FrameUniforms<V>) => LookSpec)

/** The journey's look at this frame, over the identity. */
export function resolveLook<V> (source: LookSource<V> | undefined, frame: FrameUniforms<V>): Look {
  const spec = typeof source === 'function' ? source(frame) : source ?? {}
  return { ...LOOK_IDENTITY, ...spec, bloom: { ...LOOK_IDENTITY.bloom, ...spec.bloom }}
}

/** Whether the film would change nothing (so it need not run). */
export function lookIsIdentity (l: Look): boolean {
  const same = (a: Vec3, v: number) => a[0] === v && a[1] === v && a[2] === v
  return l.tone === 'none' && l.exposure === 1 && l.contrast === 0 && l.saturation === 1 &&
    l.bloom.strength === 0 && l.vignette === 0 && l.grain === 0 &&
    same(l.lift, 0) && same(l.gamma, 1) && same(l.gain, 1)
}
