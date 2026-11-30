// Culling for the drawables a camera might see: a sphere is kept while it is
// within reach of the eye and not wholly behind the view.

/** A bounding sphere: a chunk, a bay, a drawable's centre and radius. */
export interface Sphere {
  cx:     number;
  cy:     number;
  cz:     number;
  radius: number;
}

/**
 * Whether `s` is worth drawing from `eye` looking along the unit `fwd`. It is
 * culled past `reach` (measured from its surface), and when the centre lies
 * more than a sphere's radius away and its direction points below `behind`
 * (a dot product with `fwd`, so -0.5 is 120 degrees off the view).
 */
export function sphereVisible (s: Sphere, eye: ArrayLike<number>, fwd: ArrayLike<number>, reach: number, behind: number): boolean {
  const dx   = s.cx - eye[0]
  const dy   = s.cy - eye[1]
  const dz   = s.cz - eye[2]
  const dist = Math.hypot(dx, dy, dz)
  if (dist - s.radius > reach)
    return false
  return !(dist > s.radius && (dx * fwd[0] + dy * fwd[1] + dz * fwd[2]) / dist < behind)
}
