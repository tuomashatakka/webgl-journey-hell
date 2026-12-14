// The lens the picture is taken through: one formula for the scene, which
// fires its rays through it, and for the wet pass (wet.ts), which has to find
// where in the picture a point of the city is.
//
// Needs gT.

export const eyeGlsl = /* glsl */`
  // How long the lens is, in heights of the picture: 0.9, drifting by a tenth
  // at most as the picture loses its way ('lost' is uLost squared) and
  // squeezed by up to 30 % as it comes apart ('undo' is uEnd.x squared).
  float lensFocal (float lost, float undo) {
    return 0.9 * (1.0 + lost * (0.07 * sin(gT * 0.19) + 0.03 * sin(gT * 0.53 + 1.0)) - 0.3 * undo * (0.5 + 0.5 * sin(gT * 0.6)));
  }
`

// perf: three sines, once a pixel in each program that asks.
