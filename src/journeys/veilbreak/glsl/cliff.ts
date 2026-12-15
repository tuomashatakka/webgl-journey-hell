// Where the ground let go: the left of the ring road's first four cells. A
// wall of the ground on edge, as tall as the towers, across a drop sixty
// metres wide from the road, and on it a shelf: a slab the size of a city
// block, flat on top, hung with spikes underneath, out over the drop. On the
// second lap it lets go (uFall), and not all at once: it cracks, sheds what is
// loose, and comes down in five blocks, the middle one first and the others
// after it outward, each turning its own way, out there, away from the walk,
// into the black at the bottom. The left of the road, which stood on the same
// ground, goes after it in plates, a wave of them out both ways from the
// middle of what goes, each tipping off the edge and down; dust stands where
// the shelf tore off the wall and comes up out of where the road went; and
// what was under the road comes up through the gap.
//
// The wall, the shelf and the gap are asked whole while a sample is in those
// four cells; what hangs and what is adrift are a cell's own. Everything cut
// to a triangle wave is a distance divided by the bound of its slopes. What
// falls is a rigid motion of the sample point in the plane across the road,
// so the distance stays exact and nothing leaves the slice of the road it was
// in: a block, a plate or a piece of rubble is asked of its own slice, and of
// the next where a sample is beside the cut. What comes up is a bent tube
// scaled by the bound of its bend.
//
// Needs hash11, hash21, sdBox, sdBox2. The deck the ring road and the long
// span share (sdDeck) is here, since the plates are made of it.

import { VEILBREAK_FALL } from '../timeline'


export const cliffGlsl = /* glsl */`
  // The deck the ring road and the long span share: a slab and two parapets.
  float sdDeck (vec3 p) {
    float slab = sdBox2(vec2(p.x, p.y + 0.8), vec2(7.4, 0.8));
    float wall = sdBox2(vec2(abs(p.x) - 7.2, p.y - 0.5), vec2(0.2, 0.65));
    return min(slab, wall);
  }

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
  // uFall is the seconds since it let go. It cracks for FALL_CRACK of them
  // and shudders, and then it comes down in five blocks of BLOCK metres of
  // the road each: the middle one first, the two beside it FALL_STEP later
  // and the two ends FALL_STEP after those (the far ones a fifth of a second
  // behind the near). A block falls as something that size does (FALL_G,
  // half of 7.24 m/s2: slowly, to the eye), turning about the line it hung
  // by and drifting out from the wall, each its own amount: the middle
  // block's longest spikes are down at the road's level at FALL_LANDS, which
  // is when the road begins to go. A while after the last it is all too far
  // down to ask.
  const float SHELF_TOP  = 62.0;
  const float SHELF_SOLE = 42.0;
  const float FALL_CRACK = 0.8;
  const float FALL_G     = 3.62;
  const float FALL_LANDS = ${VEILBREAK_FALL.lands.toFixed(1)};
  const float FALL_STEP  = ${VEILBREAK_FALL.step.toFixed(1)};
  const float FALL_GONE  = 9.0;
  const float BLOCK      = 11.8;

  // Which of the shelf's five blocks a place z metres into the ring road is in, 0..4.
  float blockOf (float z) { return clamp(floor((z - 27.0) / BLOCK), 0.0, 4.0); }

  // When block k lets go, seconds into the count.
  float blockGo (float k) { return FALL_CRACK + FALL_STEP * abs(k - 2.0) + 0.2 * step(2.5, k); }

  // When the road z metres into the ring road goes after it: from the middle
  // of what goes, out both ways at 17 m a second.
  float roadGo (float z) { return FALL_LANDS + 0.06 * abs(z - 57.0); }

  // Where a point q (x, y, metres into the ring road) is in the frame block k
  // of the shelf was at rest in: its fall is a rigid motion in the plane
  // across the road, so the distance taken there is exact here, and q.z is
  // its own.
  vec3 shelfRest (vec3 q, float k) {
    if (uFall <= 0.0) return q;
    float hk   = hash11(k * 3.1 + 17.0);
    float go   = blockGo(k);
    float s    = max(uFall - go, 0.0);
    float jar  = 0.05 * sin(uFall * 71.0 + 2.0 * k) * (1.0 - smoothstep(go, go + 0.4, uFall));
    float a    = min((0.01 + 0.016 * hk) * s * s, 0.08 + 0.14 * hk);
    vec2  v    = vec2(q.x + CLIFF_OFF + 16.0 + jar - min(0.3 * hk * s * s, 5.0), q.y - 52.0 + FALL_G * s * s + 0.6 * jar);
    return vec3(cos(a) * v.x - sin(a) * v.y - 16.0 - CLIFF_OFF, sin(a) * v.x + cos(a) * v.y + 52.0, q.z);
  }

  // The shelf at r, a place in the frame it hung in, asked through a box. Its
  // lip, its sole and its two ends are cut to triangle waves (bounds 1.52,
  // 1.29, 1.24); its top is flat. Under it, spikes: one to a cell of 4.2 by
  // 4.4 m, a four-sided point of its own length (4 to 14 m), width and turn,
  // rooted in the sole. A spike keeps 0.4 m inside its cell, which stands in
  // for the next one, and below the longest of them there is only the
  // distance up to it.
  float shelfBox (vec3 r) {
    return sdBox(r - vec3(-18.5 - CLIFF_OFF, 0.5 * (SHELF_TOP + SHELF_SOLE) - 7.4, 56.5), vec3(16.0, 0.5 * (SHELF_TOP - SHELF_SOLE) + 7.6, 30.0));
  }

  float shelfBody (vec3 r) {
    float bb = shelfBox(r);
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

  // The face the shelf breaks along between block k - 1 and block k, at x in
  // the frame it hung in: across the road, and ragged (1.4 m either way; its
  // slope is under 0.84, so a distance to it is divided by 1.3).
  float blockCut (float k, float x) {
    return 27.0 + BLOCK * k + 1.4 * (2.0 * tri(x / 6.7 + 0.37 * k) - 1.0);
  }

  // Block k of the shelf at q, wherever it has got to.
  float sdShelfBlock (vec3 q, float k) {
    vec3  r  = shelfRest(q, k);
    float lo = k > 0.5 ? blockCut(k, r.x) - r.z : -1e5;
    float hi = k < 3.5 ? r.z - blockCut(k + 1.0, r.x) : -1e5;
    return max(shelfBody(r), max(lo, hi) / 1.3);
  }

  // The block beside the one a sample is in, u metres past the cut between
  // them: asked where the cut is within 4 m and the block's box within 3;
  // else how far off the cut is, less what the cut strays, or how far off
  // its box is wherever it has got to, the greater, stands in for it. So a
  // ray past a block that has gone down, or over one, does not creep along
  // the cut.
  float sdShelfNext (vec3 q, float k, float u) {
    float bb = shelfBox(shelfRest(q, k));
    return u < 4.0 && bb < 3.0 ? sdShelfBlock(q, k) : max(u - 1.5, bb);
  }

  // The shelf: whole until it lets go, and then its five blocks. A sample is
  // in one block's slice of the road and asks that block, and the ones
  // beside it through sdShelfNext.
  float sdShelf (vec3 p, float z) {
    if (uFall > FALL_GONE) return 1e5;
    vec3  q = vec3(p.x, p.y, z);
    if (uFall <= 0.0) return shelfBody(q);
    float k = blockOf(z);
    float u = z - 27.0 - BLOCK * k;
    float d = sdShelfBlock(q, k);
    if (k > 0.5) d = min(d, sdShelfNext(q, k - 1.0, u));
    if (k < 3.5) d = min(d, sdShelfNext(q, k + 1.0, BLOCK - u));
    return d;
  }

  // What comes off the shelf as it goes: two pieces to every 5.9 m of it,
  // loose in its lip until a little before or after their block lets go, then
  // thrown out from the wall and down, tumbling. Each is asked through a
  // ball, moves only in the plane across the road and keeps 0.4 m inside its
  // own 5.9 m. A sample asks its own 5.9 m and the nearer of the two beside
  // it, and how far off the others are stands in for them.
  float sdRubble (vec3 p, float z) {
    if (uFall < 0.15 || uFall > FALL_GONE + 1.0) return 1e5;
    if (p.x > -46.0) return p.x + 50.0;
    if (z < 26.0 || z > 87.0) return max(26.0 - z, z - 87.0) + 1.0;
    if (p.y > 62.0) return p.y - 60.5;
    float c0 = clamp(floor((z - 27.0) / 5.9), 0.0, 9.0);
    float l0 = z - 27.0 - 5.9 * (c0 + 0.5);
    float sd = l0 < 0.0 ? -1.0 : 1.0;
    float d  = 2.95 + abs(l0) + 0.4;
    for (int i = 0; i < 4; i++) {
      float ci = c0 + (i < 2 ? 0.0 : sd);
      if (ci < 0.0 || ci > 9.0) break;
      float cz = 27.0 + 5.9 * (ci + 0.5);
      float h  = hash21(vec2(ci, mod(float(i), 2.0) + 43.0));
      float sz = 0.45 + 0.65 * fract(h * 7.3);
      float s  = uFall - blockGo(blockOf(cz)) + 0.6 - 1.4 * fract(h * 3.7);
      if (s <= 0.0) continue;
      vec3  c  = vec3(-CLIFF_OFF - 5.5 - 3.0 * fract(h * 5.1) + min((2.0 + 4.0 * fract(h * 9.7)) * s, 14.0),
                      44.0 + 15.0 * fract(h * 2.3) - (1.0 + 3.0 * fract(h * 13.3)) * s - FALL_G * s * s,
                      1.1 * (2.0 * fract(h * 11.9) - 1.0));
      vec3  v  = vec3(p.x, p.y, z - cz) - c;
      float bb = length(v) - 1.3 * sz;
      if (bb > 0.4) { d = min(d, bb); continue; }
      vec3 ax = normalize(vec3(h - 0.5, fract(h * 17.0) - 0.5, fract(h * 29.0) - 0.5) + 1e-3);
      d = min(d, sdBox(turned(v, ax, s * (0.8 + 1.6 * fract(h * 13.0)) + h * 30.0), vec3(0.92, 0.5, 0.74) * sz) - 0.06 * sz);
    }
    return d;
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

  // Where the road's left breaks across as it goes: plate k of twelve lies
  // from roadCut(k) to roadCut(k + 1), no two a width.
  float roadCut (float k) { return 30.0 + 4.5 * (k + 0.5 * (hash11(k * 7.7 + 3.0) - 0.5)); }

  // The two plates of slice k of what goes: the outer, which carries the
  // parapet, and the inner, split along the road a metre or so either side of
  // 4.4 m left of the middle. Each lets go a tenth to seven tenths of a
  // second after the wave has reached its slice (the inner a quarter second
  // behind the outer), tips about its own middle, its outer edge down, and
  // drops (9.8 m/s2: it is small, and near). The deck's own slab, cut by
  // the gap's edge, the split and the slice's two cuts, in the frame it lay
  // in.
  float platePair (vec3 p, float z, float k) {
    float za = roadCut(k), zb = roadCut(k + 1.0);
    float go = roadGo(0.5 * (za + zb));
    float xs = -4.4 + 0.9 * (hash11(k * 3.3 + 1.0) - 0.5);
    float d  = 1e5;
    for (int i = 0; i < 2; i++) {
      float h = hash21(vec2(k, float(i) + 5.0));
      float s = uFall - go - 0.08 - 0.5 * h - 0.25 * float(i);
      if (s > 3.6) continue;
      vec2  r = p.xy;
      if (s > 0.0) {
        vec2  c = vec2(i == 0 ? -5.9 : -3.0, -0.8);
        float a = (fract(h * 3.1) < 0.8 ? 1.0 : -0.6) * (0.5 + 1.3 * fract(h * 7.3)) * s;
        vec2  v = p.xy - c - vec2(-0.6 * fract(h * 5.1) * s, -1.5 * s - 4.9 * s * s);
        r = vec2(cos(a) * v.x + sin(a) * v.y, cos(a) * v.y - sin(a) * v.x) + c;
      }
      float side = i == 0 ? r.x - xs : xs - r.x;
      d = min(d, max(max(sdDeck(vec3(r, 0.0)), side), max(sdGap(vec3(r, 0.0), z), max(za - z, z - zb))));
    }
    return d;
  }

  // The left of the road as it goes, from FALL_LANDS: what sdGap takes out
  // of the ring road is here in plates until each has let go and fallen. A
  // plate moves only in the plane across the road, so a sample asks its own
  // slice's two, and the next slice's where it is within a metre of the cut;
  // further off, the cut stands in.
  float sdPlates (vec3 p, float z) {
    if (uFall > FALL_LANDS + 6.6) return 1e5;
    if (p.x > 2.0) return p.x - 1.0;
    if (p.y > 2.6) return p.y - 1.4;
    if (z < 27.0 || z > 87.0) return max(27.0 - z, z - 87.0) + 1.0;
    float k = clamp(floor((z - 30.0) / 4.5), 0.0, 11.0);
    if (z < roadCut(k)) k = max(k - 1.0, 0.0);
    else if (z > roadCut(k + 1.0)) k = min(k + 1.0, 11.0);
    float lo = z - roadCut(k), hi = roadCut(k + 1.0) - z;
    float d  = platePair(p, z, k);
    if (k > 0.5)  d = min(d, lo < 1.0 ? platePair(p, z, k - 1.0) : lo);
    if (k < 10.5) d = min(d, hi < 1.0 ? platePair(p, z, k + 1.0) : hi);
    return d;
  }

  // --- the dust ---------------------------------------------------------------------------

  // How much of what is behind it a ball of dust at c hides along a ray from
  // o as far as T: R metres through, k thick. A Gaussian's own integral.
  float dustBall (vec3 o, vec3 rd, vec3 c, float R, float k, float T) {
    vec3  v  = c - o;
    float tc = dot(v, rd);
    float b2 = dot(v, v) - tc * tc;
    return k * R * exp(-b2 / (R * R)) * smoothstep(-R, R, min(tc, T - tc));
  }

  // The dust of what has broken, over the picture as far as T: where each
  // block of the shelf tore off the wall it stands and sinks, and spreads,
  // for some twenty seconds; out of the gap it comes up where each stretch
  // of the road went; and a floor that a bolt broke (breach.ts) smokes for a
  // few seconds. Lit as the air is.
  vec3 dustOver (vec3 col, vec3 ro, vec3 rd, float T) {
    float tau = 0.0;
    float zr  = gCamZ - Z1;
    if (uFall > 0.0 && uFall < 30.0 && zr > -60.0 && zr < 150.0) {
      vec3 o = vec3(ro.x, ro.y, zr);
      for (int i = 0; i < 5; i++) {
        float k  = float(i);
        float s  = uFall - blockGo(k);
        if (s > 0.0) tau += dustBall(o, rd, vec3(-CLIFF_OFF - 15.0, 45.0 - 1.4 * s, 27.0 + BLOCK * (k + 0.5)), 6.0 + 2.0 * s, 0.07 * (1.0 - exp(-3.0 * s)) * exp(-0.2 * s), T);
        float zc = 35.4 + 10.8 * k;
        s = uFall - roadGo(zc) - 0.3;
        if (s > 0.0) tau += dustBall(o, rd, vec3(-6.0, -1.5 + 0.9 * s, zc), 2.4 + 0.8 * s, 0.13 * (1.0 - exp(-4.0 * s)) * exp(-0.7 * s), T);
      }
    }
    if (uBreak.w > 0.5 && uBreak.z < 7.0) {
      float s = uBreak.z;
      tau += dustBall(vec3(ro.x, ro.y, 0.0), rd, vec3(uBreak.x, 0.2 + 0.7 * s, lapDz(uBreak.y, gCamZ)), 1.5 + 1.2 * s, 0.34 * (1.0 - exp(-6.0 * s)) * exp(-0.7 * s), T);
    }
    if (tau <= 0.0) return col;
    vec3 lit = uAir.rgb * 2.3 + uSun * 0.04 + vec3(0.3, 0.22, 0.55) * uPulse.y * 0.25;
    return mix(col, lit, 1.0 - exp(-tau));
  }

  // What the nearest of the arms carries, as a stalk does (creature.ts): x counts its suckers, y has the cosine of the angle round it, about -4 where a stalk's is about -2.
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
// metres of it, then seven waves and one spike (two hashes); while it is
// coming down (nine seconds) that is a block's, with a hash, a sine and a
// cosine for where the block has got to and two waves for its cuts, and a
// second block's within 1.9 m of a cut; nothing once it has fallen. Its
// rubble is two balls to 5.9 m, a box behind each, for ten seconds, left of
// the drop's middle only. The road's plates are asked for 6.6 s, left of the
// road's middle and under 2.6 m: two to a slice (the deck's two boxes, the
// gap's four waves, a sine and a cosine each), four beside a cut. The pieces
// adrift are five balls to a cell, a box behind each. The arms are nothing
// until the road has begun to go, then three sines and two lengths for the
// one whose eleven metres the sample is in. The dust is once a pixel and no
// map: ten Gaussians while the shelf's count is under thirty seconds, one for
// seven seconds after a bolt breaks the floor.
