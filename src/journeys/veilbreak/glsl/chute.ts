// The way down into the brood hall (chute.ts has its story and its numbers):
// the heap the quay's end is, the berm over it, and the chute through the
// berm, with the crust over its top end that holds until the walk is on it.
// The quay asks it (city.ts), and the hall's gate carries the chute's foot.

import {
  BERM_FACE, BERM_LEAN, BERM_TOP, CHUTE_AT, CHUTE_FOOT_SLOPE, CHUTE_LIP_SLOPE, CHUTE_R, CHUTE_TO, CHUTE_TOP, CRACK, DROP, LIP,
  MOUND, MOUND_FROM, MOUND_TO,
} from '../chute'

/** The chute's run from lip to foot: its gradients there, scaled by it, are the cubic's tangents. */
const RUN = CHUTE_TO - CHUTE_AT

/** A number as GLSL spells a float. */
const f = (n: number): string => n.toFixed(4)

export const chuteGlsl = /* glsl */`
  const float MOUND_FROM = ${f(MOUND_FROM)};
  const float MOUND_TO   = ${f(MOUND_TO)};
  const float MOUND      = ${f(MOUND)};
  const float BERM_FACE  = ${f(BERM_FACE)};
  const float BERM_LEAN  = ${f(BERM_LEAN)};
  const float BERM_TOP   = ${f(BERM_TOP)};
  const float CHUTE_AT   = ${f(CHUTE_AT)};
  const float CHUTE_RUN  = ${f(RUN)};
  const float CHUTE_TOP  = ${f(CHUTE_TOP)};
  const float CHUTE_R    = ${f(CHUTE_R)};
  const float CHUTE_M0   = ${f(RUN * CHUTE_LIP_SLOPE)};
  const float CHUTE_M1   = ${f(RUN * CHUTE_FOOT_SLOPE)};
  const float LIP        = ${f(LIP)};
  const float CRACK      = ${f(CRACK)};
  const float DROP       = ${f(DROP)};

  // How high the chute's floor is, z metres into the quay's band, and its gradient there.
  float chuteFloor (float z) {
    float s = sat((z - CHUTE_AT) / CHUTE_RUN);
    return ((2.0 * s - 3.0) * s * s + 1.0) * CHUTE_TOP + ((s - 2.0) * s + 1.0) * s * CHUTE_M0 + (s - 1.0) * s * s * CHUTE_M1;
  }

  float chuteSlope (float z) {
    float s = (z - CHUTE_AT) / CHUTE_RUN;
    if (s <= 0.0 || s >= 1.0) return 0.0;
    return ((6.0 * s - 6.0) * s * CHUTE_TOP + ((3.0 * s - 4.0) * s + 1.0) * CHUTE_M0 + (3.0 * s - 2.0) * s * CHUTE_M1) / CHUTE_RUN;
  }

  // Where the berm's face is, metres into the quay's band, at a height and a
  // place across: it leans back, and it bulges.
  float bermFace (vec3 p) {
    return BERM_FACE + BERM_LEAN * (p.y - MOUND) + 0.8 * sin(0.27 * p.x + 0.6) * (0.6 + 0.4 * sin(0.45 * p.y + 0.31 * p.x));
  }

  // The heap, the berm and the chute, over what the quay has (d), and rock
  // where they are the nearest; z is metres into the quay's band. The heap is
  // the quay's own width, and sinks by 2.5 m over the forty off the route's
  // line; its slope is under 0.45 along and 0.11 across, so its distance is
  // scaled by 0.87. The berm is as wide as the hall's and stands in the sea;
  // its face leans and bulges by under 0.6, scaled 0.85. The chute is a tube
  // about a line CHUTE_R over its floor, measured across the slope, closed
  // behind the lip: an estimate of a bent tube's distance, whose slope inside
  // it the bend keeps under 1.6, scaled 0.62. Its lip is rounded, and under
  // the berm it has ribs round it, about a metre and a third apart and no two
  // alike, clear of the floor that is slid on.
  float sdChute (vec3 p, float z, float d) {
    if (z < MOUND_FROM) return d;
    float heap = (p.y - MOUND * smoothstep(MOUND_FROM, MOUND_TO, z) + 2.5 * smoothstep(5.0, 40.0, abs(p.x - 2.0))) * 0.87;
    heap = max(heap, -9.0 - p.x);
    float face = (bermFace(p) - z) * 0.85;
    float rock = min(heap, max(max(p.y - BERM_TOP, face), abs(p.x) - 64.0));
    if (abs(p.x) < CHUTE_R + 1.5 && z > CHUTE_AT - 2.5 && p.y < BERM_TOP + 1.0) {
      float fl     = chuteFloor(z);
      float sl     = chuteSlope(z);
      float cs     = inversesqrt(1.0 + sl * sl);
      float rr     = length(vec2(p.x, (p.y - fl - CHUTE_R / cs) * cs));
      float hollow = max(rr - CHUTE_R, CHUTE_AT - 1.5 - z);
      // While the crust holds, what is over the floor under the terrace is not hollow.
      if (uPlunge < CRACK) hollow = max(hollow, min(p.y - CHUTE_TOP, LIP - z));
      rock = -smin(-rock, 0.62 * hollow, 0.4);
      float ri  = floor(z / 1.3);
      float rib = length(vec2(rr - CHUTE_R, z - (ri + 0.5 + 0.2 * (hash11(ri + 3.0) - 0.5)) * 1.3)) - 0.07 - 0.1 * hash11(ri + 7.0);
      rib = max(rib, max(fl + 0.8 - p.y, face + 0.3));
      rock = min(rock, rib * 0.62);
    }
    if (rock < d) { d = rock; gMat = M_STONE; gTag = vec2(1.0, 0.0); }
    return d;
  }
`

// perf: map-side, in the quay's last forty-eight metres only: the heap and the
// berm are two smoothsteps and three sines; within a metre and a half of the
// chute it is one cubic and its gradient, an inverse square root and two
// lengths more. No loop and no noise.
