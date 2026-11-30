// The two halves of the render contract that the GL helpers need to name: the
// target a renderer draws into and the renderer itself. The rest of the
// contract (RenderSpec, effects, the helpers) is 𑁦/journey/render.

import type { FrameUniforms } from './uniforms'

/** The target a renderer draws its frame into. */
export interface SceneTarget {
  readonly width:  number;
  readonly height: number;

  /** Colour is half-float: values above one survive to the film. */
  readonly hdr: boolean;

  /**
   * The journey asked for HDR and the device has no float targets: the scene is
   * 8-bit, so a shader writes `postEncode(colour)` (𑁦/glsl/post) and the film
   * decodes it.
   */
  readonly encoded: boolean;

  /** Bind the scene framebuffer (the multisampled one when MSAA is on) and cover it with the viewport. */
  bind(): void;
}

/** Anything that can draw one frame into a scene target. */
export interface SceneRenderer<V = unknown> {

  /** Draw one frame into `target` (bind it first, and again after any pass of your own). */
  draw(frame: FrameUniforms<V>, target: SceneTarget): void;

  /** Release every GL resource the renderer owns. */
  dispose(): void;

  /**
   * Optional: false while the renderer is still waiting on something it loads
   * asynchronously (Δ's textures). The frozen `?t=` path keeps redrawing but
   * does not raise `data-journey-ready` until this is true.
   */
  ready?(): boolean;

  /** Optional: how much of what `ready()` waits on has arrived, 0..1. */
  progress?(): number;
}
