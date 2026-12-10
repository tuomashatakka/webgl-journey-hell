// The floor a bolt breaks (uBreak): now and then a strike comes down on the
// way ahead, and a piece of the floor goes. A hole with a ragged edge where it
// was, and the piece itself, turning, on its way down for two seconds.
//
// Only the last one is carried, so the hole before it closes as this one
// opens: by then the walk has left it behind.
//
// Needs hash11, lapDz, sdBox and the cliff's turned.

export const breachGlsl = /* glsl */`
  // The hole, at p in a place zw metres past the first gate: negative inside
  // it. Five sides, each its own way off the middle (1.5 to 2.1 m), so no two
  // holes are a shape and none reaches past 3.2 m; it goes all the way down, and whoever cuts it out of a
  // floor says how deep.
  float breakHole (vec3 p, float zw) {
    if (uBreak.w < 0.5) return 1e5;
    vec2  q   = vec2(p.x - uBreak.x, lapDz(zw, uBreak.y));
    float far = length(q) - 3.4;
    if (far > 1.0) return far;
    float d = -1e5;
    for (int i = 0; i < 5; i++) {
      float h = hash11(uBreak.w * 7.0 + float(i) * 3.1);
      float a = (float(i) + 0.35 * h) * TAU / 5.0;
      d = max(d, dot(q, vec2(cos(a), sin(a))) - 1.5 - 0.6 * fract(h * 9.7));
    }
    return d;
  }

  // The piece that went, asked through a ball: a slab of the floor, falling and turning.
  float sdBreakPiece (vec3 p, float zw) {
    if (uBreak.w < 0.5 || uBreak.z > 2.2) return 1e5;
    float t  = uBreak.z;
    vec3  q  = vec3(p.x - uBreak.x, p.y + 0.8 + 4.9 * t * t + 0.6 * t, lapDz(zw, uBreak.y));
    float bb = length(q) - 2.8;
    if (bb > 0.5) return bb;
    float h = hash11(uBreak.w * 3.3);
    q = turned(q, normalize(vec3(h - 0.5, 0.2, fract(h * 7.7) - 0.5)), t * (1.5 + 2.0 * h));
    return sdBox(q, vec3(1.3, 0.7, 1.3)) - 0.15;
  }

  // How near a place on a floor is to the break, 1 at its middle: what is cracked round it.
  float breakNear (vec3 p, float zw) {
    if (uBreak.w < 0.5) return 0.0;
    return exp(-0.3 * length(vec2(p.x - uBreak.x, lapDz(zw, uBreak.y))));
  }
`

// perf: map-side, in the three chapters open to the sky. A subtraction and a
// length while a sample is more than three metres from the hole; five cosines
// inside that. The piece is a ball test for two seconds and nothing after.
