import type { Mesh } from '𐕣/gl/mesh'

/** Sky LUT size. Rows 0..63 are elevation, row 64 the sun's radiance. */
export const SKY_W = 128
export const SKY_H = 65

/** Bank LUT texture width; rows wrap. */
export const BANK_TEX_W = 1024


/** How far above the river's spine the land is raised inland: over the vault (1.42 × the widest ring), falling to the road at the portal. */
export const PORTAL_LIFT = 30

/** The rear-view pass: the mirror glass is 3.3:1. */
export const MIRROR_W = 320
export const MIRROR_H = 96


/** Half the edge of the sun's box, metres: what the shadow map covers. */
export const SHADOW_HALF = 170

export interface Drawable {
  mesh:   Mesh;
  cx:     number;
  cy:     number;
  cz:     number;
  radius: number;
}

/**
 * Whether the rear view is drawn this frame. A tier that cuts it (`every` > 1)
 * draws it on every `every`th frame and keeps the last picture in between; a
 * pinned frame (`?t=`, the harness and every tool) always draws it in full.
 */
export function mirrorDue (tick: number, every: number, pinned: boolean): boolean {
  return pinned || every <= 1 || tick % every === 0
}
