// The brood: what has come through the veil and into the city.
//
// Each chapter has its own, joined to what the chapter is built of by the same
// rule the city keeps: what repeats is asked of one cell, and the distance to
// the cell's end, plus what the thing keeps clear of it, stands in for its
// neighbours. A thing that is one of a kind is asked through a sphere round it.
//
// Nothing here is exact, so each returns its distance scaled by the bound of
// what bends it: a stalk or a limb (an arm: it sways, waves, leans toward the
// route, turns after the walk, and drips if it hangs) by a little under half,
// a coil by its pitch, a growth by what bends its plane.
//
// Everything comes on with the rot (uRot.x), and little of it is there to be
// seen as what it is in the first lap. What stands in the city then is posts,
// pipes, cables, markers: each of them wakes on its own eased threshold
// (wakeOf, foundation.ts), and as it wakes it leans, wanders, tapers and ribs,
// until it is what it was all along. While it still hides (gShy) it moves only
// at the edge of what the camera sees (unseen): what is looked at stands still.

export const broodGlsl = /* glsl */`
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

  // One of the standing, in the mourning. It is a marker of stone until it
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
      pickL(d, sdBox(q - vec3(0.0, 0.5 * t0, 0.0), vec3(0.27, 0.5 * t0, 0.16)) - 0.03, M_GOO, vec2(seed, 4.0), 0.0);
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

    float stone = sdBox(s - vec3(0.0, 0.5 * t0, 0.0), vec3(0.27, 0.5 * t0, 0.16)) - 0.03;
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

  // --- I: THE RED CONCOURSE --------------------------------------------------------

  // What hangs through the skylights, one to a skylight and a second with the
  // rot, none of them over the way through; who stands by a column; and who
  // waits at the head of the red stair.
  float broodConcourse (vec3 p, float z, float d) {
    float ci = floor(z / CELL);
    float cz = z - (ci + 0.5) * CELL;
    if (p.y > 0.8 && abs(p.x) < 10.0) {
      for (int i = 0; i < 2; i++) {
        float h    = hash11(ci * 3.0 + float(i) * 7.0 + 21.0);
        float grow = i == 0 ? step(0.5, ci) * (0.75 + 0.25 * uRot.x) : smoothstep(0.08 + 0.6 * h, 0.22 + 0.6 * h, uRot.x);
        if (grow <= 0.0) continue;
        vec2  base = vec2((h < 0.5 ? -1.0 : 1.0) * (3.3 + 2.5 * fract(h * 7.3)), (fract(h * 13.7) - 0.5) * 2.4);
        float tip  = mix(4.8, 1.2, sat(0.2 + 0.5 * fract(h * 5.1) + 0.6 * uRot.x));
        float st   = sdStalk(vec3(p.x, p.y, cz), base, 12.6, mix(12.4, tip, grow), (0.5 + 0.45 * uRot.x) * grow, 1.5, h, vec3(base.x, 3.0, p.z - cz + base.y), 2.0);
        pickT(d, st, M_COIL, gCoil);
        pickL(d, gDrip, M_GOO, vec2(0.5, 0.0), 1.0);
      }
    }
    d = min(d, 0.5 * CELL - abs(cz) + 5.0);

    // The beams drip.
    pickL(d, sdDrips(vec3(p.x, p.y - 8.8, abs(cz) - 8.0), 26.0, 1.1, 4.5, ci * 31.0 + (cz < 0.0 ? 0.0 : 13.0)), M_GOO, vec2(0.5, 0.0), 1.0);

    // By a column: nobody in the first lap, then in one cell, then in most of them.
    float hw   = hash11(ci + 47.0);
    float grow = smoothstep(hw - 0.12, hw - 0.06, 1.15 * uRot.x - 0.22);
    float sx   = fract(hw * 5.7) < 0.5 ? -1.0 : 1.0;
    vec3  q    = vec3(p.x - sx * 8.7, p.y, cz + 6.3);
    float bound = length(q - vec3(0.0, 1.4, 0.0)) - 1.7;
    if (grow > 0.02) {
      if (bound < 0.4) addWatcher(d, q, watching(p.xz - q.xz, 16.0).xy, (2.3 + 0.6 * fract(hw * 3.3)) * grow, hw);
      else d = min(d, bound);
    }

    // At the head of the stair, once the rot is half way.
    grow = smoothstep(0.46, 0.54, uRot.x);
    if (grow > 0.02) {
      q     = vec3(p.x - 19.7, p.y - 5.5, z - 113.6);
      bound = length(q - vec3(0.0, 1.4, 0.0)) - 1.7;
      if (bound < 0.4)
        addWatcher(d, q, watching(p.xz - q.xz, 46.0).xy, 2.7 * grow, 0.37);
      else
        d = min(d, bound);
    }
    return d;
  }

  // --- II: THE RING ROAD -----------------------------------------------------------

  // The coil: a pipe round the road, over it and under, until it wakes. Then
  // it is one worm, thicker every lap, and it is going somewhere (uCrawl). The
  // thing on the roofs, which is bigger every lap and is going nowhere: asked
  // through a box round its body and a ball round all its eyes can reach. And
  // what is let down from the veil over the road, a cell at a time: nothing in
  // the first lap but one or two a long way up, and lower every time round.
  float broodRingRoad (vec3 p, float z, float d) {
    float life  = smoothstep(0.3, 0.6, uRot.x);
    float taper = smoothstep(2.0, 30.0, z) * smoothstep(2.0, 30.0, Z2 - Z1 - z);
    // Where the shelf came down through the road it took the coil with it: its two ends taper off into the gap.
    if (uFall >= FALL_LANDS) taper *= 1.0 - smoothstep(14.0, 34.0, z) * (1.0 - smoothstep(80.0, 100.0, z)) * smoothstep(FALL_LANDS, FALL_LANDS + 2.2, uFall);
    float c     = sdCoil(vec2(p.x, p.y + 1.0), z, 10.4, 48.0, 0.75 + 1.55 * uRot.x, taper, 0.6 + uCrawl, 1.0 - smoothstep(0.0, 0.5, fleshOf(life)));
    pickL(d, c, M_COIL, gCoil, life);

    float ci   = floor(z / CELL);
    float cz   = z - (ci + 0.5) * CELL;
    float hh   = hash11(ci + 131.0);
    float down = smoothstep(0.0, 0.34, 1.3 * uRot.x - 0.1 - 0.8 * hh);
    if (down > 0.0) {
      vec2  base = vec2((fract(hh * 7.3) - 0.5) * 22.0, (fract(hh * 13.7) - 0.5) * 2.0);
      float tip  = mix(VEIL_Y - 8.0, mix(26.0, 4.2, fract(hh * 5.1)) - 1.2 * uRot.x, down);
      float st   = sdStalk(vec3(p.x, p.y, cz), base, VEIL_Y + 4.0, tip, 1.5 + 1.3 * hh, min(5.0, 0.16 * (VEIL_Y + 4.0 - tip)), hh + 0.5, vec3(base.x, tip, p.z - cz + base.y), 2.0);
      pickL(d, st, M_COIL, gCoil, 1.0);
      pickL(d, gDrip, M_GOO, vec2(0.5, 0.0), 1.0);
      // The sway, the leans, the twitch and the drop take it up to 9.9 m out of its cell's middle at most.
      d = min(d, 14.0 - abs(cz));
    }

    float L    = 18.0 + 13.0 * uRot.x;
    float wake = smoothstep(0.36, 0.62, uRot.x);
    vec3  q    = vec3(p.x - COLOSSUS_X, p.y - COLOSSUS_Y, COLOSSUS_Z - z);
    float bb   = min(sdBox(q - vec3(0.0, 5.3, 1.6), vec3(15.0, 14.7, 35.2)), length(q - vec3(0.0, 0.36 * L, 0.98 * L)) - 1.4 * L - 1.5);
    if (bb > 1.5) return min(d, bb);
    float sl = sdColossus(q, L, wake);
    pickL(d, sl, M_SLUG, vec2(0.61, 1.0), wake);
    pickT(d, gBulb, M_EYE, vec2(0.5, 7.0));
    return d;
  }

  // --- III: BLACKWATER QUAY --------------------------------------------------------

  // What stands in the sea: a mooring post to a cell, in a line, as tall as
  // the quay. Each wakes: it is out of line, it is taller, it tapers, and it
  // is a stalk as tall as the sheds. The hoist that hangs from every gantry,
  // which is a cable until it is not. And the arch, a pipe out of the sea, over
  // the way and down through the sheds, which wakes with the coil.
  float broodQuay (vec3 p, float z, float d) {
    float ci   = floor(z / CELL);
    float cz   = z - (ci + 0.5) * CELL;
    float h    = hash11(ci + 61.0);
    float live = wakeOf(fract(h * 3.7));
    float fl   = fleshOf(live);
    vec2  base = mix(vec2(-16.0, 0.0), vec2(-15.0 - 15.0 * h, (fract(h * 9.1) - 0.5) * 3.0), live);
    float root = uRot.y - 8.0;
    float top  = mix(2.4, uRot.y + 10.0 + 24.0 * fract(h * 5.3), 0.12 * live + 0.88 * fl);
    float st   = sdLimb(vec3(p.x, p.y, cz), base, root, top, mix(0.7, 1.0 + 1.2 * h, fl), min(0.16 * (top - root), 4.5), h, live, 0.0, vec3(base.x, 1.7, p.z - cz + base.y), 5.0);
    pickL(d, st, M_COIL, gCoil, live);

    if (mod(ci, 2.0) > 0.5) {
      float hl = wakeOf(fract(h * 7.9));
      vec2  hb = vec2(-3.0 + 9.0 * (fract(h * 4.3) - 0.5), 0.0);
      st = sdLimb(vec3(p.x, p.y, cz), hb, 14.6, mix(5.4, 2.3, hl), mix(0.14, 0.75, fleshOf(hl)), 2.3, h + 0.3, hl, 0.0, vec3(hb.x, 4.0, p.z - cz), 2.0);
      pickL(d, st, M_COIL, gCoil, hl);
      pickL(d, gDrip, M_GOO, vec2(0.5, 0.0), 1.0);
      // And the gantry drips.
      pickL(d, sdDrips(vec3(p.x + 3.0, p.y - 14.4, cz), 17.0, 1.3, 7.0, ci * 31.0 + 5.0), M_GOO, vec2(0.5, 0.0), 1.0);

      // From the second lap, a growth (threads.ts) in a top corner of the frame, then in the
      // other: its hub in the corner, made fast down the leg and along the
      // haunch over it (slope 0.45, the 24 degrees its last spoke runs at),
      // and its free edge out over the way, 6.6 m up at the lowest. It grows
      // as it comes, and as the walk comes it fills toward it like a sail
      // (0.6 m at most, over 3 m from what it is made fast to). The slope of
      // the bend (1.14) and of the filling (0.34) is what 0.78 allows.
      float sx  = p.x < 2.0 ? -1.0 : 1.0;
      float wh  = hash21(vec2(ci, sx + 4.0));
      float won = smoothstep(0.0, 0.1, uRot.x - 0.36 - 0.45 * wh);
      if (won > 0.0) {
        vec2  wq   = vec2(8.9 - abs(p.x - 2.0), p.y - 12.6);
        float r1   = mix(1.5, 5.4 + 0.6 * fract(wh * 7.0), won);
        float gz   = p.z - cz;
        float bow  = (0.2 + 0.32 * (1.0 - smoothstep(6.0, 30.0, abs(gRo.z - gz))) + 0.08 * sin(gT * 0.8 + wh * 20.0))
                   * clamp(0.2 * (gRo.z - gz), -1.0, 1.0) * sat(wq.x / 3.0) * sat((0.445 * wq.x - wq.y) / 3.3);
        // Its slime hangs under its free edge, 1.2 m of thread at the most and a drop that falls 2 m: a box under the fan holds all of it.
        float web  = max(min(length(wq) - r1 - 0.35, sdBox2(wq - vec2(0.5 * r1, -0.5 * (r1 + 3.5)), vec2(0.5 * r1, 0.5 * (r1 + 3.5)))), abs(cz) - 0.8);
        if (web < 0.4) {
          float px = 0.7 * gPx * length(p - gRo);
          vec2  wb = webBend(wq, 0.14, 0.0, 0.0, wh * 9.0);
          web = sdWeb(wb, cz - bow, -0.5 * PI, 1.994, 5.0 + floor(3.0 * fract(wh * 3.7)), 0.25, r1, 0.46,
                      vec2(0.06, 0.72), wh * 40.0, vec4(0.17, 0.055, 0.045, 0.1), px, 0.0);
          float oz = sdOoze(wb, cz - bow, r1, -1.0, vec2(0.6, 0.96 * r1), 1.2, 2.0, wh * 70.0);
          if (oz < web) { web = oz; gWeb = vec2(wb.x, 3.0); }
          pickT(d, web * 0.78, M_BONE, vec2(gWeb.x, 2.0 + gWeb.y));
        }
        else d = min(d, web);
      }
    }
    d = min(d, 0.5 * CELL - abs(cz) + 2.0);

    vec2  o    = vec2(p.x + 6.0, p.y + 5.0);
    float rad  = length(o);
    float tube = 2.3 + 1.3 * uRot.x;
    vec2  tag  = vec2((atan(o.y, o.x) * 26.0 + uCrawl * 6.0) * 2.6 / tube, (rad - 26.0) / tube);
    float life = smoothstep(0.3, 0.6, uRot.x);
    // The arch over the way: until it wakes, a rib of dressed stone as the ring road's are (sdCoil).
    vec2  sec  = vec2(rad - 26.0, z - 146.0);
    vec2  bq   = abs(sec) - tube * (0.78 + 0.04 * step(0.0, sin(0.5 * tag.x)));
    float arch = mix(length(sec) - tube * (1.0 + 0.05 * life * sin(tag.x)), length(max(bq, 0.0)) + min(max(bq.x, bq.y), 0.0) - 0.06 * tube, 1.0 - smoothstep(0.0, 0.5, fleshOf(life)));
    pickL(d, arch * 0.9, M_COIL, tag, life);
    return d;
  }

  // --- IV: THE BROOD HALL ----------------------------------------------------------

  // A bay's clutch: where it lies in the hall's own frame, and in w its size (none: the bay is empty).
  vec4 clutchAt (float bi) {
    float h    = hash11(bi + 17.0);
    float side = fract(h * 5.3) < 0.5 ? -1.0 : 1.0;
    float here = step(0.42 - 0.4 * uRot.x, h) * step(0.5, bi) * step(bi, 22.5);
    return vec4(side * 5.2, 0.0, (bi + 0.5) * 6.0 + (fract(h * 9.7) - 0.5), here * (0.55 + 0.3 * fract(h * 3.1)) * (0.85 + 0.4 * uRot.x));
  }

  // A clutch in a bay, at the foot of the wall, and a slug to a cell, coming the other way.
  float broodHall (vec3 p, float z, float d) {
    float ax = abs(p.x);

    // The clutches keep to the walls' feet: from the middle of the bore they are this far at least.
    float reach = length(max(vec2(3.0 - ax, p.y - 2.8), 0.0));
    float bi    = floor(z / 6.0);
    vec4  c     = clutchAt(bi);
    float eggs  = 3.0 - abs(z - (bi + 0.5) * 6.0) + 1.0;
    if (c.w > 0.0 && reach >= 0.5) d = min(d, reach);
    if (c.w > 0.0 && reach < 0.5) {
      float s  = c.w;
      float sd = sign(c.x);
      vec3  q  = vec3(p.x - c.x, p.y, z - c.z);
      float e  = length(q - vec3(0.0, 0.8 * s, 0.0)) - s;
      // Laid together: the eggs are webbed where they touch.
      e = smin(e, length(q - vec3(sd * 0.75 * s, 1.75 * s, 0.55 * s)) - 0.68 * s, 0.18 * s);
      e = smin(e, length(q - vec3(-sd * 1.25 * s, 0.45 * s, -0.6 * s)) - 0.56 * s, 0.18 * s);
      pickT(d, e, M_GEL, vec2(fract(c.z * 0.37), s));
    }
    d = min(d, max(eggs, reach));

    // The slugs keep to one side of the way or the other.
    float crawl = z + gT * 0.12;
    float si    = floor(crawl / CELL);
    float sz    = crawl - (si + 0.5) * CELL;
    float h     = hash11(si + 83.0);
    float side  = h < 0.5 ? -1.0 : 1.0;
    // None in the first lap.
    float grow  = smoothstep(0.0, 0.2, 1.5 * uRot.x - 0.38 - 0.6 * fract(h * 4.1));
    float lane  = length(max(vec2(abs(p.x - side * 3.5) - 1.3, p.y - 2.2), 0.0));
    if (grow > 0.0 && lane >= 0.5) d = min(d, lane);
    if (grow > 0.0 && lane < 0.5) {
      float L = (1.4 + 0.8 * fract(h * 7.7)) * grow;
      // It is coming toward the walk: its head is at -z.
      float sl = sdSlug(vec3(p.x - side * 3.5, p.y, -sz), L, h);
      pickT(d, sl, M_SLUG, vec2(h, 0.0));
      pickT(d, gBulb, M_EYE, vec2(0.07, h));
    }
    d = min(d, 0.5 * CELL - abs(sz) + 8.0);

    // What has been spun across the bore, from the second lap, here and there:
    // a growth (threads.ts) over the crown midway between two ribs, made fast to the shell,
    // its hub where the walk goes and torn out of it: the inner metres are
    // gone, and what is left of the inner edge hangs 0.35 m lower than it was
    // spun, 2.4 m up at the lowest, over the slugs' lanes. One may be in every
    // other bay, 18 m to 126 m in, which keeps them 6 m from the tears in the
    // crown and 18 m from the ends: one or two in the second lap, five or so
    // in the third. It grows in from the shell as it comes, and fills toward
    // the walk (0.6 m at most, over 2.2 m from the shell). The slope of the
    // bend (1.42) and of the filling (0.27) is what 0.68 allows.
    float wi  = floor(z / 6.0 + 0.5);
    float ws  = z - 6.0 * wi;
    float wh  = hash11(wi + 211.0);
    float won = step(0.5, mod(wi, 2.0)) * step(1.5, wi) * step(wi, 22.5) * smoothstep(0.0, 0.08, uRot.x - 0.4 - 0.75 * wh);
    if (won > 0.0) {
      vec2  wq  = vec2(p.x, p.y - 1.6);
      float rq  = length(wq);
      float r0  = mix(6.3, 3.9 + 0.5 * fract(wh * 3.3), won);
      float gz  = p.z - ws;
      float bow = (0.15 + 0.37 * (1.0 - smoothstep(6.0, 30.0, abs(gRo.z - gz))) + 0.08 * sin(gT * 0.7 + wh * 30.0))
                * clamp(0.2 * (gRo.z - gz), -1.0, 1.0) * sat((7.0 - rq) / 2.2);
      // Its slime hangs from its inner edge over the middle of the bore, 0.9 m of thread and a metre's fall, which is all 2.6 m inside the edge.
      float web = max(max(r0 - 2.6 - rq, (1.5 - wq.y - 0.3 * abs(wq.x)) * 0.95), abs(ws) - 0.8);
      if (web < 0.4) {
        float px = 0.7 * gPx * length(p - gRo);
        vec2  wb = webBend(wq, 0.16, 0.35, sat((7.0 - rq) / 2.8), wh * 11.0);
        web = sdWeb(wb, ws - bow, 0.35, PI - 0.7, 7.0 + floor(3.0 * fract(wh * 5.9)), r0, 7.1, 0.44,
                    vec2(0.75, 0.12), wh * 50.0, vec4(0.05, 0.17, 0.045, 0.1), px, 1.0);
        float oz = sdOoze(wb, ws - bow, r0, 1.0, vec2(-0.6 * r0, 0.6 * r0), 0.9, 1.0, wh * 90.0);
        if (oz < web) { web = oz; gWeb = vec2(wb.x, 3.0); }
        pickT(d, web * 0.68, M_BONE, vec2(gWeb.x, 2.0 + gWeb.y));
      }
      else d = min(d, web);
    }
    // The next web is a bay away, and fills toward the walk by 0.71 m at most.
    d = min(d, 6.0 - abs(ws) - 0.8);

    // And everything else that crawls it: the floor, the walls, the crown (vermin.ts).
    return sdVermin(p, z, d);
  }

  // --- V: THE LONG SPAN ------------------------------------------------------------

  // One of the span's hangers, the one on 'side' of cell ci: how far off, and
  // in 'live' how far it has woken.
  float sdHanger (vec3 p, float cz, float ci, float side, out float live) {
    float hh = hash21(vec2(ci, side + 9.0));
    live     = wakeOf(fract(hh * 6.7));
    float fl = fleshOf(live);
    vec2  base = vec2(side * 8.1, 0.0);
    float tip  = mix(-1.6, 2.5 + 11.0 * fract(hh * 3.1), fl);
    return sdLimb(vec3(p.x, p.y, cz), base, VEIL_Y + 4.0, tip, mix(0.2, 1.1 + 0.7 * hh, fl), 5.5, hh, live, 1.0 - smoothstep(0.0, 0.5, fl), vec3(base.x, 6.0, p.z - cz), 3.0);
  }

  // The span's hangers: a cable from the deck's edge up into the veil, one to
  // a cell on each side. Each wakes: it lets go of the deck, it thickens from
  // the veil down, and it hangs there and looks for the road. What stands up
  // from under the span either side of it, from the second lap. And what has
  // got a hold of each pylon, and climbs it.
  float broodSpan (vec3 p, float z, float d) {
    float ci   = floor(z / CELL);
    float cz   = z - (ci + 0.5) * CELL;
    float ax = abs(p.x);
    if (uRot.x < 0.3) {
      // Nothing on the span has stirred yet: a cable a side, and the two are one shape.
      float cab = length(vec2(length(vec2(ax - 8.1, cz)), max(-1.6 - p.y, 0.0))) - 0.2;
      pickL(d, cab, M_COIL, vec2(p.y * 25.0, -2.0), 0.0);
    }
    else {
      // The sample's own side's is asked. The other side's is asked only where
      // it can have strayed to within a metre of here; otherwise how far it
      // can have strayed stands in for it.
      float side = p.x < 0.0 ? -1.0 : 1.0;
      float live;
      pickL(d, sdHanger(p, cz, ci, side, live), M_COIL, gCoil, live);
      pickL(d, gDrip, M_GOO, vec2(0.5, 0.0), 1.0);
      float lo  = wakeOf(fract(hash21(vec2(ci, 9.0 - side)) * 6.7));
      float far = ax + 8.1 - mix(13.0, 7.2, 1.0 - smoothstep(0.0, 0.5, fleshOf(lo))) * smoothstep(0.0, 0.6, lo) - mix(0.2, 1.8, fleshOf(lo));
      if (far < 1.0) {
        pickL(d, sdHanger(p, cz, ci, -side, live), M_COIL, gCoil, live);
        pickL(d, gDrip, M_GOO, vec2(0.5, 0.0), 1.0);
      }
      else d = min(d, far);
    }

    float sx   = p.x < 0.0 ? -1.0 : 1.0;
    float h    = hash21(vec2(ci, sx + 3.0));
    float grow = smoothstep(0.0, 0.3, 1.4 * uRot.x - 0.36 - 0.6 * fract(h * 3.7));
    if (grow > 0.0) {
      vec2  base = vec2(sx * (13.5 + 8.0 * h), (fract(h * 9.1) - 0.5) * 4.0);
      float root = uRot.y - 8.0;
      float top  = (4.0 + 30.0 * fract(h * 5.3)) * grow;
      float st   = sdStalk(vec3(p.x, p.y, cz), base, root, top, (0.9 + 1.0 * h) * (0.5 + 0.5 * grow), min(0.16 * (top - root), 4.0), h + sx, vec3(base.x, 6.0, p.z - cz + base.y), 8.5);
      pickL(d, st, M_COIL, gCoil, 1.0);
    }
    if (abs(ci - 1.0) < 0.5 || abs(ci - 6.0) < 0.5) {
      float climb = smoothstep(0.12, 0.7, uRot.x);
      float taper = smoothstep(-26.0, -6.0, p.y) * (1.0 - smoothstep(mix(-20.0, 16.0, climb), mix(-4.0, 40.0, climb), p.y));
      float c     = sdCoil(vec2(p.x - (ci < 3.0 ? -9.0 : 9.0), cz), p.y, 2.2, 9.0, 0.55 + 0.6 * uRot.x, taper, uCrawl * 1.4 + ci, 0.0);
      pickL(d, c, M_COIL, gCoil, 1.0);
    }
    // What stands on the other side of the span keeps to its side: only the hangers are asked from both.
    return min(d, min(0.5 * CELL - abs(cz) + 2.0, abs(p.x) + 6.0));
  }

  // --- VI: THE MOURNING ------------------------------------------------------------

  // The standing: four files a side between the stelae, a marker in nearly
  // every place, in rows. They are stone, and a head shorter than the walk.
  // Each wakes. In a slip, one of them is not where it was (it is asked alone,
  // through a ball, wherever it has got to), or all of them are turned to the
  // lens.
  float broodMourning (vec3 p, float z, float d) {
    float turn = slip(5.0);
    vec3  gone = vec3(-9.0);
    if (slip(2.0) > 0.5 && uSpot.z > Z5 + 6.0 && uSpot.z < Z5 + 162.0) {
      float tsx = uSpot.x < 0.0 ? -1.0 : 1.0;
      gone      = vec3(floor((uSpot.z - Z5) / 2.8), clamp(floor((abs(uSpot.x) - 3.5) / 2.6), 0.0, 4.0), tsx);
      float th  = hash21(vec2(gone.x, (gone.y + 2.0) * tsx));
      vec2  jit = (vec2(fract(th * 7.1), fract(th * 13.3)) - 0.5) * 0.5;
      vec3  q   = vec3(p.x - tsx * (3.5 + 2.6 * (gone.y + 0.5) - uSpot.w) - jit.x, p.y, z - (gone.x + 0.5) * 2.8 - jit.y);
      float bb  = length(q - vec3(0.0, 1.7, 0.0)) - 2.3;
      if (bb < 0.4) addStanding(d, q, p.xz - q.xz, 1e4, th, max(wakeOf(fract(th * 13.7)), 0.25), vec3(p.x - q.x, 1.7, p.z - q.z));
      else d = min(d, bb);
    }

    if (p.y > 4.0) return min(d, p.y - 3.6);

    // The wanderers. To every 11.2 m of the avenue one of the standing, once
    // it is flesh, does not keep to its file. On a clock of its own (8 to 14
    // s) it is in its place for the first two fifths; then it is not: it is
    // in the way, between the files, standing a little off the middle or
    // (half of them) walking across it from one side to the other, the whole
    // width in five to seven seconds; and then it is back in its place. It
    // goes and comes back in no time at all, as a picture glitches: for a
    // tenth of a second it is in both places by turns, 24 times a second.
    // And only far off: one that is in the way when the walk comes within 24
    // to 27 m of it is back at the edge, by the same glitch. It moves only
    // across the way, in one of its block's two middle rows, so it keeps
    // 2.7 m inside its own 11.2, and that stands in for the next block's.
    float bi    = floor(z / 11.2);
    float hb    = hash11(bi * 5.3 + 77.0);
    float wsx   = hb < 0.5 ? -1.0 : 1.0;
    float wrow  = 4.0 * bi + 1.0 + step(0.5, fract(hb * 7.7));
    float wcol  = step(0.5, fract(hb * 3.1));
    float wh    = hash21(vec2(wrow, (wcol + 2.0) * wsx));
    float wlive = wakeOf(fract(wh * 13.7));
    vec3  wcell = vec3(-9.0);
    if (bi > 0.5 && bi < 13.5 && fract(wh * 19.3) > 0.125 && fleshOf(wlive) > 0.3) {
      wcell = vec3(wrow, wcol, wsx);
      vec2  jit   = (vec2(fract(wh * 7.1), fract(wh * 13.3)) - 0.5) * 0.5;
      float zrow  = (wrow + 0.5) * 2.8 + jit.y;
      float ahead = lapDz(Z5 + zrow, gCamZ);
      float tick  = hash11(floor(gT * 24.0) * 1.7 + wh * 31.0);
      float ph    = fract(gT / (8.0 + 6.0 * fract(wh * 5.9)) + fract(wh * 23.3) + 0.024 * (tick - 0.5));
      float wx    = wsx * (3.5 + 2.6 * (wcol + 0.5)) + jit.x;
      if (ph > 0.42 && ph < 0.94 && ahead > 24.0 + 3.0 * tick && ahead < 130.0)
        wx = fract(wh * 41.3) < 0.5 ? wsx * (0.3 + 1.5 * fract(wh * 9.1)) : wsx * mix(2.7, -2.7, (ph - 0.42) / 0.52);
      vec3  q  = vec3(p.x - wx, p.y, z - zrow);
      float bb = length(q - vec3(0.0, 1.7, 0.0)) - 2.3;
      if (bb < 0.4) addStanding(d, q, p.xz - q.xz, mix(6.0 + 12.0 * uRot.x, 1e4, turn), wh, wlive, vec3(p.x - q.x, 1.7, p.z - q.z));
      else d = min(d, bb);
    }
    d = min(d, 5.6 - abs(z - (bi + 0.5) * 11.2) + 2.7);

    float ax  = abs(p.x);
    float sx  = p.x < 0.0 ? -1.0 : 1.0;
    float col = clamp(floor((ax - 3.5) / 2.6), 0.0, 4.0);
    float lx  = ax - (3.5 + 2.6 * (col + 0.5));
    float wi  = floor(z / 2.8);
    float wz  = z - (wi + 0.5) * 2.8;
    float off = max(max(abs(lx) - 1.3, 6.0 - z), z - 162.0);
    if (off > 0.0) return min(d, off + 0.35);

    float h    = hash21(vec2(wi, (col + 2.0) * sx));
    // The middle file is where the stelae stand, and a place in eight is empty.
    bool  here = abs(col - 2.0) > 0.5 && fract(h * 19.3) > 0.125 && (abs(wi - gone.x) + abs(col - gone.y) + abs(sx - gone.z)) > 0.5
              && (abs(wi - wcell.x) + abs(col - wcell.y) + abs(sx - wcell.z)) > 0.5;
    if (here) {
      vec2 jit = (vec2(fract(h * 7.1), fract(h * 13.3)) - 0.5) * 0.5;
      vec3 q   = vec3(lx * sx - jit.x, p.y, wz - jit.y);
      addStanding(d, q, p.xz - q.xz, mix(6.0 + 12.0 * uRot.x, 1e4, turn), h, wakeOf(fract(h * 13.7)), vec3(p.x - q.x, 1.7, p.z - q.z));
    }
    return min(d, min(1.3 - abs(lx), 1.4 - abs(wz)) + 0.35);
  }

  // The chapter's creatures, joined to what the chapter is built of. z is metres into its band.
  float sdBrood (vec3 p, float ch, float z, float d) {
    if (ch < 0.5)      return broodConcourse(p, z, d);
    else if (ch < 1.5) return broodRingRoad(p, z, d);
    else if (ch < 2.5) return broodQuay(p, z, d);
    else if (ch < 3.5) return broodHall(p, z, d);
    else if (ch < 4.5) return broodSpan(p, z, d);
    return broodMourning(p, z, d);
  }
`

// perf: map-side. A sample pays for its own cell's creatures: one to three
// limbs (the long span asks a hanger on each side, and from the second lap a
// stalk as well), a coil, one of the standing. A stalk or a limb is a centre
// line (six sines, two cosines and two smoothsteps, and one normalise for what
// the camera sees of it) and two lengths; a hanging one that is awake asks the
// centre line once more at its tip, but only inside a cylinder about where its
// tip can be, and then a thread, a ball and a smooth minimum for the drop. A
// coil is one atan, one of the standing a capsule asleep, or, awake, a capsule
// round it until the march is near and then about ten capsules, tapers and an
// ellipsoid, and one more of them in a block of the avenue (the wanderer); the thing on the roofs is two
// ellipsoids, a ball and four capsules behind one box and one ball, on one
// chapter; a sample asks one growth and its slime at most (threads.ts). No loop runs past two
// turns.
