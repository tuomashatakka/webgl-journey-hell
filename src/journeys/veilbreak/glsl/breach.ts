// The floor a bolt breaks (uBreak): now and then a strike comes down on the
// way ahead, and a piece of the floor goes. Not at once: the bolt punches the
// middle out of it, and the rest of the hole breaks away side by side in
// under a second, to a ragged edge; three pieces of it go down, turning, one
// after another, and it smokes (the cliff's dustOver).
//
// Only the last one is carried, so the hole before it closes as this one
// opens: by then the walk has left it behind.
//
// Needs hash11, lapDz, sdBox and the cliff's turned.

export const breachGlsl = /* glsl */`
  // The hole, at p in a place zw metres past the first gate: negative inside
  // it. Five sides, each its own way off the middle (1.5 to 2.1 m), so no two
  // holes are a shape and none reaches past 3.2 m; it goes all the way down, and whoever cuts it out of a
  // floor says how deep. As the bolt lands it is 0.38 of that; each side then
  // breaks back to its own line in its turn, 0.15 s apart and each in a
  // seventh of a second, the last of them 0.82 s after the strike.
  float breakHole (vec3 p, float zw) {
    if (uBreak.w < 0.5) return 1e5;
    vec2  q   = vec2(p.x - uBreak.x, lapDz(zw, uBreak.y));
    float far = length(q) - 3.4;
    if (far > 1.0) return far;
    float d  = -1e5;
    float sh = floor(5.0 * hash11(uBreak.w * 1.7));
    for (int i = 0; i < 5; i++) {
      float h  = hash11(uBreak.w * 7.0 + float(i) * 3.1);
      float a  = (float(i) + 0.35 * h) * TAU / 5.0;
      float on = smoothstep(0.0, 0.14, uBreak.z - 0.08 - 0.15 * mod(2.0 * float(i) + sh, 5.0));
      d = max(d, dot(q, vec2(cos(a), sin(a))) - (1.5 + 0.6 * fract(h * 9.7)) * (0.38 + 0.62 * on));
    }
    return d;
  }

  // The pieces that went, each asked through a ball: slabs of the floor,
  // falling and turning. The middle goes with the bolt, the other two a
  // quarter and a half second after it, from a metre off the middle.
  float sdBreakPiece (vec3 p, float zw) {
    if (uBreak.w < 0.5 || uBreak.z > 2.8) return 1e5;
    vec3  o = vec3(p.x - uBreak.x, p.y, lapDz(zw, uBreak.y));
    float d = 1e5;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float t  = uBreak.z - 0.25 * fi;
      if (t < 0.0) continue;
      float h  = hash11(uBreak.w * 3.3 + fi * 5.9);
      float sz = i == 0 ? 0.6 : 0.5 + 0.35 * h;
      float an = h * TAU + 2.1 * fi;
      vec3  q  = o - vec3(i == 0 ? 0.0 : 1.05 * cos(an), -0.8 - 4.9 * t * t - 0.6 * t, i == 0 ? 0.0 : 1.05 * sin(an));
      float bb = length(q) - 2.1 * sz;
      if (bb > 0.5) { d = min(d, bb); continue; }
      q = turned(q, normalize(vec3(h - 0.5, 0.2, fract(h * 7.7) - 0.5)), t * (1.5 + 2.0 * h));
      d = min(d, sdBox(q, vec3(1.3, 0.7, 1.3) * sz) - 0.15 * sz);
    }
    return d;
  }

  // How near a place on a floor is to the break, 1 at its middle: what is cracked round it.
  float breakNear (vec3 p, float zw) {
    if (uBreak.w < 0.5) return 0.0;
    return exp(-0.3 * length(vec2(p.x - uBreak.x, lapDz(zw, uBreak.y))));
  }
`

// perf: map-side, in the three chapters open to the sky. A subtraction and a
// length while a sample is more than three metres from the hole; five cosines
// and five smoothsteps inside that. The pieces are three ball tests for 2.8
// seconds and nothing after.
