// The makings of a creature: what the brood (brood.ts) is built from. A
// stalk, a limb or an arm on its centre line, a coil, a slug and the one the
// size of a street, a watcher, and one of the standing. None of it knows
// where it stands: brood.ts places each in its chapter's cell and bounds it.
//
// Nothing here is exact, so each returns its distance scaled by the bound of
// what bends it: a stalk or a limb (an arm: it sways, waves, leans toward the
// route, turns after the walk, and drips if it hangs) by a little under half,
// a coil by its pitch.

export const creatureGlsl = /* glsl */`
  // --- the makings of a creature ---------------------------------------------------

  // The nearer of two surfaces, with its material and what it carries.
  void pickT (inout float d, float dn, float m, vec2 tag) {
    if (dn < d) { d = dn; gMat = m; gTag = tag; }
  }

  // What the last stalk, limb or coil carries: x the phase of its ribs (of a
  // stalk's or a limb's suckers: how far down it, counted in the width it has
  // there), y how far out on it the point is. A coil is plated down its back,
  // so it carries (r - R) / tube, within -1.1 and 1.1. A stalk or a limb is
  // not: it carries -2 plus half the cosine of the angle round it from the side
  // that faces the route, so -2.5 to -1.5 (-2 where it is a post or a column).
  vec2 gCoil;

  // How far off the last hanging tentacle's drop is: a lower bound where it is not near.
  float gDrip;

  // The nearer of two surfaces, with how far it has woken as well.
  void pickL (inout float d, float dn, float m, vec2 tag, float live) {
    if (dn < d) { d = dn; gMat = m; gTag = tag; gLive = live; }
  }

  // Where the centre line of a tentacle is, on the floor's plane, h of the way
  // down it (0 at its root, 1 at its tip) and y high; z is its place along the
  // route. Four things move it, all of them growing toward the tip:
  //   a slow sway, and a quicker, smaller wave that runs down it to the tip;
  //   a lean of its own that does not hide;
  //   a lean after the walk: it has started to follow. Across, toward the
  //   route (to 'near' metres from its line, and no more than three tenths of
  //   its length), and along, toward where the walk is (all of it from 6.7 m
  //   off, and no more than 3 m and a quarter of its length), so that its tip
  //   swings round after the walk as it goes by. Beyond 70 m of the walk a
  //   slow clock of its own decides how far it leans, so some lean in and
  //   some do not; from 30 m in, every one of them leans all the way. And
  //   from 14 m to 8 m nothing is let stay within 3.8 m of the route's line
  //   below 2.5 m up (less, the higher, and nothing from 7.5 m up);
  //   the twitch, which takes the whole of it a few tenths of a metre aside.
  // The bound is the slope of all that, in the length of the tentacle: the sway
  // 0.59 (a fifth of it at most, and 2h + 2.9 h h), the wave 0.39 (0.4 m, or a
  // fifth of the sway's, to the metre, and weighed to the tip), the lean of
  // its own 0.09, the lean after the walk 0.59 (0.45 across and 0.38 along, at
  // right angles, both by a smoothstep), and the thinning of its radius 0.18
  // at most: 1.84. The ramp that keeps clear of the route is 1.14, and a
  // rounded larger of two is no steeper than the steeper of them. 1.84 is
  // what 0.47 allows (1 / sqrt(1 + s s)).
  vec2 tentacleAt (float h, float y, vec2 base, float amp, float len, float seed, float pose, float held, float move, float z, float near) {
    float ph    = seed * 37.0 + gT * 0.9;
    float bend  = mix(h * h, 0.5 * sin(PI * h), held);
    // The wave is in metres, about 8 to a turn, and is there in the last 18 m of it.
    float u     = h * len;
    float tw    = sat(1.0 - (len - u) / 18.0);
    vec2  off   = amp * (0.6 * bend * move * vec2(sin(h * 2.9 + ph), cos(h * 2.2 + ph * 0.83 + seed * 9.0))
                       + 0.3 * mix(h, bend, held) * vec2(cos(seed * 61.0), sin(seed * 61.0)))
                + min(0.22 * amp, 0.4) * bend * tw * tw * move * vec2(sin(0.8 * u - gT * 2.6 + seed * 19.0), cos(0.7 * u - gT * 2.1 + seed * 7.0));
    float dz    = abs(z - gRo.z);
    float sg    = base.x < 0.0 ? -1.0 : 1.0;
    float env   = smoothstep(0.15, 0.75, sin(gT * 0.17 + seed * 53.0));
    float want  = mix(env, 1.0, 1.0 - smoothstep(30.0, 70.0, dz));
    float reach = min(0.3 * len, max(abs(base.x) - near, 0.0));
    float bow   = want * mix(h * h * (3.0 - 2.0 * h), 0.5 * sin(PI * h), held);
    off.x      -= sg * reach * bow;
    off.y      += clamp(0.15 * (gRo.z - z), -1.0, 1.0) * min(3.0, 0.25 * len) * bow;
    vec2  c     = base + pose * off;
    if (gJump > 0.0)
      c += pose * 0.6 * gJump * (vec2(hash11(gTwitch * 29.0 + seed * 7.7), hash11(gTwitch * 41.0 + seed * 3.3)) * 2.0 - 1.0);
    float keep  = 3.8 * (1.0 - smoothstep(8.0, 14.0, dz)) * (1.0 - smoothstep(2.5, 7.5, y));
    c.x         = -sg * smin(-sg * c.x, -keep, 0.8);
    return c;
  }

  // A limb: a tentacle that may not have woken. At live 0 it is a straight post
  // of radius r0 from yRoot to yTip. As it wakes it wanders (at half what it
  // does, while 'at', its place in the world, is looked at and it hides) and
  // leans; then it tapers to a fine tip, and the suckers show (fleshOf). yRoot
  // may be above yTip: it hangs as well as it stands, and a hanging one that
  // has flesh drips (gDrip). 'held' is how much of it is still made fast at
  // its tip: such a one bows in the middle and its ends stay where they are.
  // amp is how far the tip strays, and is kept to a fifth of the length, which
  // is what the bound allows; 'near' how close to the route's line it may lean.
  float sdLimb (vec3 p, vec2 base, float yRoot, float yTip, float r0, float amp, float seed, float live, float held, vec3 at, float near) {
    float dy = p.y - clamp(p.y, min(yRoot, yTip), max(yRoot, yTip));
    gDrip    = 1e5;
    // Asleep it is the post, and costs what a post does.
    if (live <= 0.0) {
      gCoil = vec2(p.y * 5.0 / r0, -2.0);
      return length(vec2(length(p.xz - base), dy)) - r0;
    }
    float len   = abs(yTip - yRoot);
    float h     = clamp((p.y - yRoot) / (yTip - yRoot), 0.0, 1.0);
    float flesh = fleshOf(live);
    float pose  = smoothstep(0.0, 0.6, live);
    float move  = 0.5 + 0.5 * unseen(at);
    float a     = min(amp, 0.2 * len);
    vec2  c     = tentacleAt(h, p.y, base, a, len, seed, pose, held, move, at.z, near);
    vec2  v     = p.xz - c;
    // Its suckers are counted along it in the width it has: 2 pi to one.
    float sx    = 4.19 * len / r0 * (h + h * h * h * h * (1.05 + 0.271 * h * h * h));
    float face  = (base.x < 0.0 ? 1.0 : -1.0) * v.x / max(length(v), 0.001);
    gCoil       = vec2(mix(p.y * 5.0 / r0, sx, flesh), -2.0 + 0.5 * flesh * face);
    float r     = r0 * (1.0 - 0.86 * smoothstep(0.1, 1.0, h) * flesh);

    // What hangs may drip from its tip, wherever that has got to.
    if (yRoot > yTip && flesh > 0.0) {
      float on    = flesh * smoothstep(0.1, 0.3, uRot.x);
      float fall  = min(8.0, max(yTip + 0.2, 3.0));
      float close = 1.0 - smoothstep(8.0, 14.0, abs(at.z - gRo.z));
      float reach = min(0.3 * len, max(abs(base.x) - near, 0.0));
      float stray = (1.2 + 1.2 * close) * a + 0.7 + reach + min(3.0, 0.25 * len) + close * (4.0 + abs(base.x));
      float b     = max(length(p.xz - base) - stray - 0.5, max(p.y - yTip - 0.5, yTip - fall - 0.5 - p.y));
      if (b > 0.3) gDrip = b;
      else {
        vec2 ct = tentacleAt(1.0, yTip, base, a, len, seed, pose, held, move, at.z, near);
        gDrip   = sdDrip(vec3(p.x - ct.x, p.y - yTip, p.z - ct.y), r0 * (1.0 - 0.86 * flesh), seed, on, fall);
      }
    }
    return (length(vec2(length(v), dy)) - r) * 0.47;
  }

  // A stalk: a limb that has woken, always. at is its place in the world.
  float sdStalk (vec3 p, vec2 base, float yRoot, float yTip, float r0, float amp, float seed, vec3 at, float near) {
    return sdLimb(p, base, yRoot, yTip, r0, amp, seed, 1.0, 0.0, at, near);
  }

  // A coil about an axis: q is across the axis and s along it. R is the coil's
  // radius, pitch the metres to a turn, tube its thickness and taper how much of
  // that is there, turn how far round it has screwed. 'stone' is how much of
  // it is still what it was built as: a rib of dressed stone, square in
  // section (0.84 of the tube each way, its arrises rounded), every other
  // voussoir standing a twentieth of that proud of the next.
  float sdCoil (vec2 q, float s, float R, float pitch, float tube, float taper, float turn, float stone) {
    float ang = atan(q.y, q.x) + turn;
    float m   = pitch / (TAU * R);
    float w   = sqrt(1.0 + m * m);
    float ds  = s - pitch * ang / TAU;
    float n   = floor(ds / pitch + 0.5);
    ds       -= n * pitch;
    float r   = length(q);
    // The length of coil up to here, which is what its ribs count.
    gCoil     = vec2((ang + TAU * n) * R * w * 2.6 / tube, (r - R) / tube);
    vec2  sec = vec2(r - R, ds / w);
    float rnd = length(sec) - tube * taper * (1.0 + 0.06 * sin(gCoil.x));
    if (stone <= 0.0) return rnd * 0.8;
    float th  = tube * taper;
    vec2  bq  = abs(sec) - th * (0.78 + 0.04 * step(0.0, sin(0.5 * gCoil.x)));
    float box = length(max(bq, 0.0)) + min(max(bq.x, bq.y), 0.0) - 0.06 * th;
    return mix(rnd, box, stone) * 0.8;
  }

  // A slug: q is from the middle of its foot, and it lies along z with its head
  // at +z. L is half its length. It works its way along. Leaves the distance to
  // its eyes in gBulb.
  float gBulb;
  float sdSlug (vec3 q, float L, float seed) {
    float wave = 1.0 + 0.08 * sin(q.z * 4.0 / L - gT * 1.5 + seed * 9.0);
    float body = sdEllipsoid(vec3(q.x, q.y - 0.1 * L, q.z), vec3(0.42 * L, 0.36 * L * wave, L));
    float head = length(q - vec3(0.0, 0.34 * L, 0.7 * L)) - 0.26 * L;
    float d    = smin(body, head, 0.3 * L);
    vec3  e    = vec3(abs(q.x) - 0.12 * L, q.y - 0.5 * L, q.z - 0.84 * L);
    vec3  tip  = vec3(0.07 * L, 0.3 * L + 0.03 * L * sin(gT * 0.9 + seed * 5.0), 0.12 * L);
    d          = smin(d, sdCapsule(e, vec3(0.0), tip, 0.032 * L), 0.06 * L);
    gBulb      = length(e - tip) - 0.058 * L;
    return d * 0.85;
  }

  // The way the thing on the roofs looks, in its own frame (x across as the
  // world's, z toward its head): out over the city to the horizon, away from
  // the road, and slowly along it and back. It is not looking at the walk.
  vec3 colossusGaze () {
    return normalize(vec3(-0.85, 0.2, 0.45 + 0.35 * sin(gT * 0.11) + 0.12 * sin(gT * 0.29 + 1.0)));
  }

  // The thing on the roofs: a slug the length of a street. q is from the middle
  // of its foot, its head at +z, L half its length. It has two eyes on stalks,
  // which rise from its head and lean the way it looks (colossusGaze): neither
  // comes down to the road. Until it wakes ('live') it is a dark length along
  // three roofs and has neither. gBulb again.
  float sdColossus (vec3 q, float L, float live) {
    float wave = 1.0 + 0.05 * live * sin(q.z * 5.0 / L - gT * 0.6);
    float d    = sdEllipsoid(vec3(q.x, q.y - 0.12 * L, q.z), vec3(0.4 * L, 0.34 * L * wave, L));
    d = smin(d, sdEllipsoid(vec3(q.x, q.y - 0.3 * L, q.z - 0.15 * L), vec3(0.3 * L, 0.26 * L, 0.5 * L)), 0.2 * L);
    d = smin(d, length(q - vec3(0.0, 0.2 * L, 0.86 * L)) - 0.24 * L, 0.3 * L);
    gBulb = 1e5;
    if (live < 0.02) return d * 0.8;
    for (int i = 0; i < 2; i++) {
      float sx   = i == 0 ? 1.0 : -1.0;
      vec3  root = vec3(sx * 0.1 * L, 0.36 * L, 0.98 * L);
      float len  = (i == 0 ? 0.6 : 0.42) * L * live;
      vec3  tip  = root + normalize(colossusGaze() + (i == 0 ? vec3(0.0, 0.9, 0.0) : vec3(0.25, 1.3, -0.3))) * len
                 + 0.02 * L * live * vec3(sin(gT * 0.7 + sx), cos(gT * 0.53), sin(gT * 0.41 + 2.0 * sx));
      vec3  knee = 0.5 * (root + tip) + vec3(0.0, 0.16 * len, 0.0);
      d = smin(d, min(sdCapsule(q, root, knee, 0.05 * L), sdCapsule(q, knee, tip, 0.038 * L)), 0.08 * L);
      gBulb = min(gBulb, length(q - tip) - (i == 0 ? 0.075 : 0.042) * L * live);
    }
    return d * 0.8;
  }

  // A watcher: something standing in a wet black shroud, too tall, with a pale
  // mask where a face would be. q is from its feet, and face is the way the
  // mask looks, a unit vector on the floor.
  void addWatcher (inout float d, vec3 q, vec2 face, float tall, float seed) {
    float y    = q.y / tall;
    float robe = max(length(q.xz) - mix(0.34, 0.13, sat(y * 1.15)), q.y - 0.86 * tall) * 0.9;
    vec3  hq   = q - vec3(0.0, 0.9 * tall, 0.0);
    pickT(d, smin(robe, length(hq) - 0.165, 0.1), M_GOO, vec2(seed, 0.0));
    // The mask, in its own frame: x across the face, z out of it.
    vec3  m    = hq - vec3(face.x, 0.0, face.y) * 0.12;
    vec3  l    = vec3(m.x * face.y - m.z * face.x, m.y, m.x * face.x + m.z * face.y);
    pickT(d, sdEllipsoid(l, vec3(0.12, 0.18, 0.05)), M_BONE, vec2(seed, 1.0));
    pickT(d, length(vec3(abs(l.x) - 0.048, l.y - 0.03, l.z - 0.035)) - 0.022, M_EYE, vec2(1.0, seed));
  }

  // The way a watcher at 'foot' looks: along the route, toward what stands over
  // it, until the walk comes within 'near' metres. Then the mask goes round to
  // the walk, whichever way is shorter, and it can go all the way round. In z,
  // how much of that it has done.
  vec3 watching (vec2 foot, float near) {
    vec2  toC = gRo.xz - foot;
    float k   = 1.0 - smoothstep(0.5 * near, near, length(toC));
    float a   = atan(toC.x, toC.y) * k;
    return vec3(sin(a), cos(a), k);
  }

  // A capsule that thickens or thins from one end to the other: a leg, a sleeve.
  float sdTaper (vec3 p, vec3 a, vec3 b, float ra, float rb) {
    vec3  pa = p - a, ba = b - a;
    float h  = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h) - mix(ra, rb, h);
  }

  // One arm of one of the standing, in its own frame (x across, mirrored so
  // that this side is +x; z the way it faces), hung from the shoulder S: too
  // long, with a hand down by the knee. 'lift' 0..1 raises the forearm
  // forward, a little; 'swing' is how far the hanging arm is off the plumb.
  float sdArm (vec3 b, vec3 S, float H, float lift, float swing) {
    float l1 = 0.24 * H;
    float l2 = 0.25 * H;
    vec3  E  = S + vec3(0.04, -l1 * cos(0.15 * lift), l1 * sin(0.15 * lift) + swing);
    vec3  W  = E + vec3(-0.02, -l2 * cos(0.55 * lift), l2 * sin(0.55 * lift) + 0.5 * swing);
    return smin(sdTaper(b, S, E, 0.062, 0.046), sdTaper(b, E, W, 0.042, 0.062), 0.05);
  }

  // One of the standing, in the mourning. It is a marker of stone (graves.ts) until it
  // wakes ('live'): then it leans, and then it is a person under a wet black
  // shroud that clings: a head on a neck, shoulders the widest of it, a waist,
  // two legs under the cloth to the ground and arms hanging from the shoulders,
  // too long, with the hands down by the knees. Too tall (2.2 to 3.3 m), and
  // narrow, the head a little small. Each is built to its seed (height, build,
  // a stoop, a tilt of the head, one arm that lifts or none) and one in seven
  // is a bowed one, the tallest, whose head hangs forward. None has a face: no
  // mask, no eyes; it is a black shape (its tag's y is 4). Each moves to
  // its own time: it breathes (always), sways from the foot, turns its head and
  // body apart from each other, lets an arm up and down, shifts its weight and
  // now and then lurches, and while it hides (unseen) it does none of that but
  // the breathing where it is looked at. All of them bend to the walk as it
  // passes ('look': the way to it, and in z how near). q is from its foot. It
  // keeps inside 0.95 m of its place, whatever it does (a step more on a twitch). 'foot' is where it
  // stands and 'near' how close the walk comes before it bends to it (watching).
  void addStanding (inout float d, vec3 q, vec2 foot, float near, float seed, float live, vec3 at) {
    float t0   = 1.2 + 0.55 * fract(seed * 3.3);
    // Asleep it is the stone, and costs what a stone does.
    if (live <= 0.0) {
      vec4  cut;
      float slab = sdMarker(q, t0, seed, cut) * 0.95;
      if (slab < d) gCut = cut;
      pickL(d, slab, M_GOO, vec2(seed, 4.0), 0.0);
      return;
    }
    float flesh = fleshOf(live);
    float reed  = step(0.857, fract(seed * 11.3));
    float tall  = mix(t0, mix(2.2 + 1.1 * fract(seed * 3.3), 3.0 + 0.3 * fract(seed * 5.9), reed), 0.15 * live + 0.85 * flesh);
    // Far from the person, a capsule round all it can reach stands in for it.
    // On a twitch it is a step from where it stood, for as long as the twitch is on.
    if (gJump > 0.0)
      q.xz -= 0.3 * gJump * smoothstep(0.0, 0.6, live) * (vec2(hash11(gTwitch * 37.0 + seed * 5.1), hash11(gTwitch * 53.0 + seed * 9.7)) * 2.0 - 1.0);
    float bb    = sdCapsule(q, vec3(0.0), vec3(0.0, tall, 0.0), 1.0);
    if (flesh > 0.0 && bb > 0.35) { d = min(d, bb); return; }

    vec3  look = watching(foot, near);
    float m    = unseen(at);
    float post = smoothstep(0.0, 0.6, live);
    float u    = sat(q.y / tall);
    float th   = gT * (0.55 + 0.5 * fract(seed * 7.7)) + seed * 40.0;
    float lur  = sin(0.5 * th + 1.0);
    vec2  sway = vec2(sin(th), 0.7 * lur * lur * lur) * 0.2;
    vec2  off  = u * u * post * (sway * m + look.xy * 0.2 * look.z);
    vec3  s    = vec3(q.x - off.x, q.y, q.z - off.y);

    vec4  cut;
    float stone = sdMarker(s, t0, seed, cut);
    if (stone * 0.85 < d) gCut = cut;
    if (flesh <= 0.0) { pickL(d, stone * 0.85, M_GOO, vec2(seed, 4.0), live); return; }

    // Its own frame: the body turned a part of the way to the walk, and a
    // little off the line of the others; the head turned the rest of it.
    float a    = atan(look.x, look.y);
    float yb   = post * ((fract(seed * 5.1) - 0.5) * 0.9 + 0.45 * a + 0.3 * m * sin(0.21 * gT + seed * 30.0));
    float yr   = 0.55 * a + m * (0.55 * sin(0.33 * gT + seed * 61.0) + 0.2 * sin(0.9 * gT + seed * 13.0));
    vec2  fb   = vec2(sin(yb), cos(yb));
    vec3  b    = vec3(s.x * fb.y - s.z * fb.x, s.y, s.x * fb.x + s.z * fb.y);

    float bw   = 0.85 + 0.3 * fract(seed * 6.7);
    float br   = sin(1.9 * gT + seed * 20.0);
    float lg   = max(sin(0.29 * gT + seed * 70.0), 0.0);
    lg         = lg * lg;
    lg         = lg * lg * lg;
    float stoop = mix(0.04 + 0.08 * fract(seed * 4.7), 0.3, reed) + 0.1 * m * lg;
    float hx    = 0.06 * m * sin(0.15 * gT + seed * 9.0);
    float tilt  = (0.1 * m * sin(0.19 * gT + seed * 17.0) + (fract(seed * 9.7) - 0.5) * 0.12);
    float sy    = 0.78 * tall + 0.05 + 0.012 * br;
    float hy    = sy + 0.3 + 0.08 * (tall - 2.2);
    vec3  sh    = vec3(hx, sy, 0.6 * stoop);
    vec3  hc    = vec3(hx + tilt, hy, stoop * (1.2 + 0.5 * reed));

    // Legs under the cloth, then the waist, the chest, the bar of the shoulders.
    float hip  = 0.47 * tall;
    float p    = sdTaper(vec3(abs(b.x), b.y, b.z), vec3(0.13 * bw, 0.11, 0.02), vec3(0.11 * bw, hip + 0.04, 0.0), 0.12, 0.1);
    p = smin(p, sdTaper(b, vec3(0.0, 0.52 * tall, 0.0), vec3(hx, sy - 0.1, 0.5 * stoop), 0.13 * bw, (0.18 + 0.01 * br) * bw), 0.12);
    p = smin(p, sdCapsule(b, sh - vec3(0.25 * bw, 0.0, 0.0), sh + vec3(0.25 * bw, 0.0, 0.0), 0.075), 0.1);
    // The neck and the head: the head's frame turns with its own angle.
    p = smin(p, sdCapsule(b, sh + vec3(0.0, 0.02, 0.0), hc - vec3(0.0, 0.09, 0.0), 0.05), 0.08);
    vec2  fh   = vec2(sin(yr), cos(yr));
    vec3  hq   = b - hc;
    vec3  l    = vec3(hq.x * fh.y - hq.z * fh.x, hq.y, hq.x * fh.x + hq.z * fh.y);
    p = smin(p, sdEllipsoid(l, vec3(0.085, 0.115, 0.1)), 0.06);
    // An arm to each side: its own pose, and one of them may be let up.
    float sd   = b.x < hx ? 1.0 : 0.0;
    float pick = step(0.5, fract(seed * 31.7));
    float wl   = step(0.4, fract(seed * 23.1)) * mix(0.2, 1.0, 1.0 - abs(sd - pick));
    float lift = smoothstep(0.25, 0.95, sin(0.23 * gT + seed * 50.0 + sd * 1.9)) * wl * m * min(1.0, 2.6 / tall);
    float swg  = 0.05 * m * sin(1.1 * th + sd * 2.0);
    p = smin(p, sdArm(vec3(abs(b.x - hx), b.y, b.z), vec3(0.27 * bw, sy - 0.04, 0.6 * stoop), tall, lift, swg), 0.06);
    // It has no face: no mask and no eyes. A silhouette (its tag's y is 4: shade draws it black).
    pickL(d, mix(stone, p, flesh) * 0.85, M_GOO, vec2(seed, 4.0), live);
  }
`
