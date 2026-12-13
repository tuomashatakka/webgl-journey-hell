// Where the ground let go: the left of the ring road's first four cells. A
// wall of the ground on edge, as tall as the towers, across a drop sixty
// metres wide from the road, and on it a shelf: a slab the size of a city
// block, flat on top, hung with spikes underneath, out over the drop. On the
// second lap it lets go (uFall), comes down as one piece out there, away from
// the walk, and goes into the black at the bottom; the left of the road, which
// stood on the same ground, goes with it; and what was under the road comes
// up through the gap.
//
// The wall, the shelf and the gap are asked whole while a sample is in those
// four cells; what hangs and what is adrift are a cell's own. Everything cut
// to a triangle wave is a distance divided by the bound of its slopes, the
// shelf's fall is a rigid motion of the sample point, and what comes up is a
// bent tube scaled by the bound of its bend.
//
// Needs hash11, hash21, sdBox.

import { VEILBREAK_FALL } from '../timeline'


export const cliffGlsl = /* glsl */`
  // A triangle wave between 0 and 1, of period 1: what a broken edge is cut to. Its slope is 2.
  float tri (float u) { return abs(fract(u) - 0.5) * 2.0; }

  // q turned by 'a' about a unit axis: what floats, turns as it does.
  vec3 turned (vec3 q, vec3 axis, float a) {
    return mix(dot(axis, q) * axis, q, cos(a)) + cross(axis, q) * sin(a);
  }

  // --- the wall ----------------------------------------------------------------------

  // The cliff: what the ground on the left of the ring road's first four cells
  // has become. It let go of the city, and stands on edge across the drop,
  // fifty to sixty-eight metres of it, leaning over a little. Its face and
  // its top are cut to triangle waves, so each is a distance divided by the
  // bound of its slopes (1.42, 2.55), and its two ends are steep ramps (8.06):
  // it is at its full height from ten metres in to ten from its end. CLIFF_OFF
  // is how much further out than the road's edge it all stands: the wall, the
  // shelf and the line the shelf hangs by.
  const float CLIFF_END = 94.0;
  const float CLIFF_OFF = 60.0;
  float cliffTop (float z) {
    return 50.0 + 12.0 * tri(z / 41.0 + 0.2) + 5.0 * tri(z / 12.7) + 1.6 * tri(z / 3.3);
  }
  float sdCliff (vec3 p, float z) {
    float face = CLIFF_OFF + 14.5 + 2.6 * tri(z / 14.3) + 1.1 * tri(z / 4.7 + 0.3) + 0.9 * tri(p.y / 4.1) - 0.08 * p.y;
    float d    = max((p.x + face) / 1.42, (p.y - cliffTop(z)) / 2.55);
    return max(d, (p.y + 4.0 - 8.0 * min(z - 2.0, CLIFF_END - z)) / 8.06);
  }

  // --- the shelf ---------------------------------------------------------------------

  // The shelf juts from the wall from z 27 to 86, its top at 62 m and its sole
  // at about 42, from inside the wall out to a ragged lip over the drop.
  // uFall is the seconds since it let go: it cracks for FALL_CRACK of
  // them and shudders, and then it falls as something that size does
  // (FALL_G, half of 7.24 m/s2: slowly, to the eye), turning a little about
  // the line it hung by: its longest spikes are down at the road's level at
  // FALL_LANDS, which is when the road goes, and the slab itself is past
  // it half a second later. A while after that it is too far down to ask.
  const float SHELF_TOP  = 62.0;
  const float SHELF_SOLE = 42.0;
  const float FALL_CRACK = 0.8;
  const float FALL_G     = 3.62;
  const float FALL_LANDS = ${VEILBREAK_FALL.lands.toFixed(1)};
  const float FALL_GONE  = 7.2;

  // Where a point q (x, y, metres into the ring road) is in the shelf's own
  // frame, the one it was at rest in: the fall is a rigid motion, so the
  // distance taken there is exact here.
  vec3 shelfRest (vec3 q) {
    if (uFall <= 0.0) return q;
    float s    = max(uFall - FALL_CRACK, 0.0);
    float jar  = 0.05 * sin(uFall * 71.0) * (1.0 - smoothstep(FALL_CRACK, FALL_CRACK + 0.4, uFall));
    float a    = min(0.016 * s * s, 0.12);
    vec2  v    = vec2(q.x + CLIFF_OFF + 16.0 + jar, q.y - 52.0 + FALL_G * s * s + 0.6 * jar);
    return vec3(cos(a) * v.x - sin(a) * v.y - 16.0 - CLIFF_OFF, sin(a) * v.x + cos(a) * v.y + 52.0, q.z);
  }

  // The shelf, asked through a box. Its lip, its sole and its two ends are cut
  // to triangle waves (bounds 1.52, 1.29, 1.24); its top is flat. Under it,
  // spikes: one to a cell of 4.2 by 4.4 m, a four-sided point of its own
  // length (4 to 14 m), width and turn, rooted in the sole. A spike keeps
  // 0.4 m inside its cell, which stands in for the next one, and below
  // the longest of them there is only the distance up to it.
  float sdShelf (vec3 p, float z) {
    if (uFall > FALL_GONE) return 1e5;
    vec3  r  = shelfRest(vec3(p.x, p.y, z));
    float bb = sdBox(r - vec3(-18.5 - CLIFF_OFF, 0.5 * (SHELF_TOP + SHELF_SOLE) - 7.4, 56.5), vec3(16.0, 0.5 * (SHELF_TOP - SHELF_SOLE) + 7.6, 30.0));
    if (bb > 3.0) return bb;
    float lip  = -3.2 - CLIFF_OFF - 2.4 * tri(r.z / 9.3) - 0.9 * tri(r.z / 2.9 + 0.4);
    float sole = SHELF_SOLE + 1.8 * tri(r.x / 6.1 + 0.3) + 1.2 * tri(r.z / 4.3);
    float ends = max(27.0 + 1.5 * tri(r.x / 5.3) - r.z, r.z - 86.0 + 1.5 * tri(r.x / 4.1 + 0.2));
    float d    = max(max((r.x - lip) / 1.52, (sole - r.y) / 1.29), max(max(r.y - SHELF_TOP, -34.0 - CLIFF_OFF - r.x), ends / 1.24));
    if (r.y < SHELF_SOLE - 15.0) return min(d, SHELF_SOLE - 14.0 - r.y);

    vec2  g   = vec2(r.x / 4.2, r.z / 4.4);
    vec2  id  = floor(g);
    vec2  l   = (g - id - 0.5) * vec2(4.2, 4.4);
    float h   = hash21(id + 7.0);
    vec2  c   = (id + 0.5) * vec2(4.2, 4.4);
    float gap = min(2.1 - abs(l.x), 2.2 - abs(l.y)) + 0.4;
    if (c.x > -8.4 - CLIFF_OFF || c.x < -32.0 - CLIFF_OFF || c.y < 30.0 || c.y > 83.0) return min(d, gap);
    float len = 4.0 + 10.0 * h;
    float R   = 0.5 + 0.5 * fract(h * 7.3);
    float an  = h * 40.0;
    vec2  o   = l - (vec2(fract(h * 13.1), fract(h * 29.7)) - 0.5) * 0.5;
    o         = vec2(cos(an) * o.x - sin(an) * o.y, sin(an) * o.x + cos(an) * o.y);
    float tip = SHELF_SOLE - len;
    float w   = R * (r.y - tip) / (SHELF_SOLE + 3.5 - tip);
    float ice = max((max(abs(o.x), abs(o.y)) - w) * 0.94, r.y - SHELF_SOLE - 3.5);
    return min(min(d, ice), gap);
  }

  // What the shelf leaves of the light through the tears at q (x, y, metres
  // into the ring road), 0..1: it stands between what is under it and the
  // light until it falls, and its shadow lies ahead of it.
  float shelfLight (vec3 q) {
    if (uFall > FALL_LANDS || q.y > SHELF_SOLE) return 1.0;
    vec2  at = q.xz + SUN.xz * ((SHELF_SOLE - q.y) / SUN.y);
    float in_ = (1.0 - smoothstep(-6.5 - CLIFF_OFF, -2.5 - CLIFF_OFF, at.x)) * smoothstep(-36.0 - CLIFF_OFF, -32.0 - CLIFF_OFF, at.x) * smoothstep(25.0, 29.0, at.y) * (1.0 - smoothstep(84.0, 88.0, at.y));
    return 1.0 - in_ * (1.0 - smoothstep(FALL_CRACK, FALL_LANDS, uFall));
  }

  // --- what hangs over it, and what is adrift ------------------------------------------

  // Where the tower let down over cell ci hangs: x across the route, y how far
  // down its roof has come (the veil's own height while it is not let down at
  // all), z its lean. Over the first cell one is let down in the second lap,
  // to 28 to 38 m, and lower every lap. Over the other three the shelf is in
  // the way: theirs come down only once it has gone, over twenty seconds, and
  // stop high, over what has come up through the gap.
  vec3 hungAt (float ci) {
    float h   = hash21(vec2(ci, 57.0));
    float let = ci < 0.5 ? smoothstep(0.24, 0.5, uRot.x) : smoothstep(5.0, 25.0, uFall);
    float low = ci < 0.5 ? mix(38.0, 28.0, fract(h * 3.7)) - 9.0 * uRot.x : 72.0 + 6.0 * fract(h * 3.7) - 5.0 * uRot.x;
    return vec3(-4.0 - 3.5 * fract(h * 9.3), mix(VEIL_Y, low, let), (fract(h * 13.1) - 0.5) * 0.24);
  }

  // What has come off the cliff and not fallen: five pieces to a cell, each
  // hanging where it is and turning. They are on their way across the drop
  // from the wall's face to whatever hangs over the road: most have only just
  // left, one is beside the road, and every lap they are further along. Each
  // is asked through a ball. Those under the shelf go down with it.
  float sdChunks (vec3 p, float cz, float ci) {
    if (p.x > 2.5) return p.x - 1.4;
    float s0   = max(uFall - FALL_CRACK, 0.0);
    float drop = ci > 0.5 ? FALL_G * s0 * s0 : 0.0;
    if (drop > 150.0) return 1e5;
    float d   = 1e5;
    vec3  to  = hungAt(ci);
    for (int i = 0; i < 5; i++) {
      float h  = hash21(vec2(ci, float(i) + 19.0));
      float s  = 0.7 + 2.1 * fract(h * 7.3);
      float up = fract(h * 5.7);
      float w  = min((0.03 + up * up) * (0.5 + 1.1 * uRot.x), 0.96);
      vec3  c  = mix(vec3(-10.6 - CLIFF_OFF, 8.0 + 26.0 * fract(h * 2.3), 0.0), vec3(to.x - 5.0, min(to.y, 58.0) - 9.0, 0.0), w)
               + vec3(2.5 * (fract(h * 3.1) - 0.5), 0.5 * sin(gT * 0.23 + h * 40.0) - drop, (fract(h * 11.9) - 0.5) * 11.0);
      if (i == 0) { c.xy = vec2(-9.4 - 1.8 * fract(h * 3.1), 1.4 + 4.5 * up + 0.3 * sin(gT * 0.23 + h * 40.0) - drop); s *= 0.6; }
      vec3  q  = vec3(p.x, p.y, cz) - c;
      float bb = length(q) - 1.5 * s;
      if (bb > 0.4) { d = min(d, bb); continue; }
      vec3 ax = normalize(vec3(h - 0.5, fract(h * 17.0) - 0.5, fract(h * 29.0) - 0.5) + 1e-3);
      q = turned(q, ax, gT * (0.04 + 0.09 * fract(h * 13.0)) + h * 30.0);
      d = min(d, sdBox(q, vec3(0.92, 0.5, 0.74) * s) - 0.07 * s);
    }
    return d;
  }

  // A tower let down out of the veil, roof first, over the road's left side:
  // the city's, from somewhere else. What was its top is the lowest of it:
  // two setbacks, and a spire, eleven metres of it, pointing at the road.
  float sdHung (vec3 p, float cz, float ci) {
    vec3  at   = hungAt(ci);
    if (at.y > VEIL_Y - 1.0) return 1e5;
    float h    = hash21(vec2(ci, 57.0));
    float hw   = 4.5 + 2.5 * fract(h * 5.1);
    vec3  q    = vec3(p.x - at.x - at.z * (p.y - at.y), p.y - at.y, cz);
    float tall = 0.5 * (VEIL_Y - at.y);
    float d    = sdBox(vec3(q.x, q.y - tall, q.z), vec3(hw, tall, 6.0 + 2.0 * h));
    d = min(d, sdBox(vec3(q.x, q.y + 1.5, q.z), vec3(0.72 * hw, 1.5, 4.4)));
    d = min(d, sdBox(vec3(q.x, q.y + 4.5, q.z), vec3(0.44 * hw, 1.5, 2.7)));
    d = min(d, max(length(q.xz) - mix(0.9, 0.05, sat((-6.0 - q.y) / 11.0)), abs(q.y + 11.5) - 5.5));
    // Its tag is under -2: a facade that is lived in, the wrong way up.
    if (d < gTag.y) gTag = vec2(h - 3.0, d);
    return d / sqrt(1.0 + at.z * at.z);
  }

  // --- the gap, and what comes up through it --------------------------------------------

  // What the shelf took of the road: the left of it from z 30 to 84, to a
  // ragged edge a metre or three left of the middle. Negative inside what is
  // gone; its edge and its ends are cut to triangle waves (1.43, 1.6).
  float sdGap (vec3 p, float z) {
    float edge = -1.2 - 1.6 * tri(z / 7.7) - 0.7 * tri(z / 2.3 + 0.3);
    return max((p.x - edge) / 1.43, max(30.0 + 1.6 * tri(p.x / 3.1) - z, z - 84.0 + 1.6 * tri(p.x / 2.7 + 0.5)) / 1.6);
  }

  // What the nearest of the arms carries, as a stalk does (brood.ts): x counts its suckers, y has the cosine of the angle round it, about -4 where a stalk's is about -2.
  vec2 gArm;

  // Five arms up through the gap, one to every eleven metres of it, each
  // three metres through at the root and as tall as the towers. They come up
  // one after another from under the road, 0.7 to 6.3 s after the shelf has
  // gone through it, each in two and a half seconds, and stay. An arm works,
  // and leans out over the road by its height over it: nothing under five
  // metres, eleven at fifty-five, so at the height of the walk it keeps to
  // the gap, coming up or come. It strays less than a metre along the road
  // and is 3 m at its thickest, so it keeps 1.6 m inside its own eleven; the
  // bend's slope is under 0.9, so 0.75 of the distance. Returns the arm's own
  // distance; 'rest' is what stands in for the others, which is no surface
  // and carries no material.
  float sdArms (vec3 p, float z, out float rest) {
    rest = 1e5;
    gArm = vec2(0.0, -4.0);
    if (uFall < FALL_LANDS + 0.7) return 1e5;
    rest = p.x - 9.0;
    if (p.x > 10.0) return 1e5;
    // Past the first and the last of them there is only how far off those are.
    float past = max(29.5 - z, z - 82.5);
    rest = past - 1.0;
    if (past > 2.6) return 1e5;
    float gi   = clamp(floor((z - 28.5) / 11.0), 0.0, 4.0);
    float lz   = z - 34.0 - 11.0 * gi;
    rest       = abs(lz) > 5.5 ? 1e5 : 5.5 - abs(lz) + 1.6;
    float h0   = hash11(gi + 211.0);
    float e    = sat((uFall - FALL_LANDS - 0.7 - 1.4 * mod(gi * 2.0 + 1.0, 5.0)) / 2.5);
    if (e <= 0.0) return 1e5;
    float up   = 1.0 - (1.0 - e) * (1.0 - e) * (1.0 - e);
    float L    = 80.0 + 20.0 * h0;
    float top  = mix(-50.0, L - 45.0, up + 0.06 * sin(PI * e) * sin(PI * e));
    float h    = clamp((p.y - top + L) / L, 0.0, 1.0);
    float ph   = h0 * 37.0 + gT * 0.55;
    float k    = h * h;
    float u    = clamp((p.y - 5.0) / 50.0, 0.0, 1.1);
    vec2  off  = vec2(u * u * (6.0 + 5.0 * sin(ph + 2.2 * h)) + 1.2 * k * sin(1.3 * ph - 5.0 * h), 0.9 * k * sin(0.8 * ph + 3.1 * h));
    float r0   = 2.6 + 0.4 * h0;
    float r    = r0 * (0.02 + 0.98 * (1.0 - h) * (1.0 + 0.9 * h));
    float dy   = p.y - clamp(p.y, top - L, top);
    vec2  v    = vec2(p.x + 9.5, lz) - off;
    // Its suckers are counted along it in the width it has, 2 pi to one, on the side that faces the road.
    gArm       = vec2(2.2 * L / r0 * log((1.0 + 0.9 * h) / (1.02 - h)), -4.0 + 0.5 * v.x / max(length(v), 0.001));
    return (length(vec2(length(v), dy)) - r) * 0.75;
  }
`

// perf: map-side, and only in the ring road's first four cells. The wall is
// eight triangle waves. The shelf is a box test until a sample is within three
// metres of it, then seven waves and one spike (two hashes); nothing once it
// has fallen. The pieces adrift are five balls to a cell, a box behind each.
// The arms are nothing until the shelf has landed, then three sines and two
// lengths for the one whose eleven metres the sample is in.
