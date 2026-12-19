// The two halves of the render contract that the GL helpers need to name: the
// target a renderer draws into and the renderer itself. The rest of the
// contract (RenderSpec, effects, the helpers) is 𐕣/journey/render.

import type { FrameUniforms } from './uniforms'

/** The target a renderer draws its frame into. */
export interface SceneTarget {

  /**
   * The picture's size: the rectangle (0, 0, width, height) of the target that
   * this frame is drawn into, which the governor moves. A renderer draws
   * into it and sizes its own work by it.
   */
  readonly width:  number;
  readonly height: number;

  /** What the target was allocated at: never less than the picture, and fixed while the display's size is. */
  readonly allocWidth:  number;
  readonly allocHeight: number;

  /** Colour is half-float: values above one survive to the film. */
  readonly hdr: boolean;

  /**
   * The journey asked for HDR and the device has no float targets: the scene is
   * 8-bit, so a shader writes `postEncode(colour)` (𐕣/glsl/post) and the film
   * decodes it.
   */
  readonly encoded: boolean;

  /** Bind the scene framebuffer (the multisampled one when MSAA is on) and cover the picture's rectangle with the viewport. */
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
