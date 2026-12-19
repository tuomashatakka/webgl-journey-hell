// What is on the glass, drawn by the lens pass (lens.ts) over the canvas at its
// own size, in front of everything the picture is: the insect the simulation
// puts there, and the grubs that climb it. The pass works in heights of the
// picture from its middle, +x to the right and +y up, and writes premultiplied
// colour that the pipeline blends over the canvas, so a pixel with nothing on
// it leaves the picture as it is.
//
// None of it is lit by the scene. The screen is behind it, and the screen is
// the brightest thing there is: what is on the glass is backlit, and all but
// black. The room the screen is in, which is as bright as the picture is
// (nine places on it, averaged), gives it a little from the upper left and in
// front (FRONT of what a lit thing would take, and the lamp's glint on
// whatever is polished), enough to find its form by; the picture's own light
// comes through where a body is thin (a wing, the rim of a shell, a leg, a
// grub's skin). Each thing casts its shadow down and to the right of it, as
// far as it stands off the glass: a foot on the glass meets its shadow, a fly
// in the air has left it behind.
//
// An insect's body is a height off the glass (flyHeight, roachHeight): domes
// joined where the animal is joined, so its normal is the height's own slope
// and one light falls across the whole of it, into the creases between its
// parts and over the step of one plate on the next. What it is made of is
// drawn on that: the fly's dusted thorax with its four stripes and its
// bristles, the tergites of its abdomen, its eyes; the roach's shield and the
// veined wing-cases over its back. Legs are round: a thigh, a shin and a foot
// of five joints, lit across their width. The two insects themselves are in
// glassInsects.ts, between the two pieces here: what they are drawn with
// (glassGlsl), and what draws them and the grubs (glassMainGlsl).

export const glassGlsl = /* glsl */`
// The room's light: from the upper left, in front of the glass (z toward whoever looks).
const vec3 SUN    = vec3(-0.3, 0.4, 0.866);
const vec3 HALF   = vec3(-0.1553, 0.2071, 0.9659);
// How much of the room's light is on what the screen lights from behind.
const float FRONT = 0.14;
// Where a shadow falls on the glass, for each unit of height above it.
const vec2 SHADOW = vec2(0.3464, -0.4619);

vec2  gUv;
float gPx;
vec4  gAcc;
float gRoom = -1.0;
vec3  gBack = vec3(-1.0);
vec3  gSun;
vec3  gHalf;
vec2  gShadow;

float sq (float x) { return x * x; }

// What is drawn so far, over the picture: c over it with cover a.
void put (vec3 c, float a) {
  gAcc = vec4(c * a, a) + gAcc * (1.0 - a);
}

// Light added over what is drawn, covering nothing.
void glow (vec3 c) {
  gAcc.rgb += c;
}

// How bright the room is: lit by the picture, the mean of nine places on it.
float room () {
  if (gRoom < 0.0) {
    vec3 s = vec3(0.0);
    for (int i = 0; i < 9; i++)
      s += texture(uScene, vec2(0.2 + 0.3 * float(i % 3), 0.2 + 0.3 * float(i / 3))).rgb;
    gRoom = 0.12 + 0.8 * dot(s / 9.0, vec3(0.299, 0.587, 0.114));
  }
  return gRoom;
}

// The picture right behind this pixel: what comes through a thin body.
vec3 behind () {
  if (gBack.r < 0.0)
    gBack = texture(uScene, vUv).rgb;
  return gBack;
}

// Smooth noise of a place, 0..1: what mottles a skin.
float vn (vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + 1.0), f.x), f.y);
}

// Distance to the segment from a to b, and how far along it (0 at a, 1 at b).
vec2 seg (vec2 p, vec2 a, vec2 b) {
  vec2  pa = p - a;
  vec2  ba = b - a;
  float h  = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return vec2(length(pa - ba * h), h);
}

// Signed distance to an ellipse of radii r, near enough at its edge (Quilez's).
float ell (vec2 p, vec2 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 < 1e-3 ? -min(r.x, r.y) : k0 * (k0 - 1.0) / k1;
}

// The cover of an edge at signed distance d, soft over w.
float edge (float d, float w) {
  return clamp(0.5 - d / w, 0.0, 1.0);
}

// A line of half-width w at distance d from its middle. One thinner than a
// pixel is drawn a pixel wide and as much fainter, so it does not break up.
float thin (float d, float w, float px) {
  float hw = max(w, 0.5 * px);
  return clamp(0.5 + (hw - d) / px, 0.0, 1.0) * min(w / hw, 1.0);
}

// The larger of two heights, rounded where they meet over k.
float smx (float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25;
}

// A dome over an ellipse of radii r, H high at its middle: how high it stands at p.
float cap (vec2 p, vec2 r, float H) {
  vec2 e = p / r;
  return H * sqrt(max(1.0 - dot(e, e), 0.0));
}

// The round of a body over an ellipse: its normal, x and y in the frame p is in.
vec3 dome (vec2 p, vec2 r) {
  vec2  e = p / r;
  float h = sqrt(max(1.0 - dot(e, e), 0.0));
  return normalize(vec3(e * 0.9, h + 0.1));
}

// A body against the screen, lit by the room: a little of the lamp, and of
// the room round it; a gloss that is the lamp, hard and with a soft skirt;
// and at its turned-away edges the room again, as anything polished gives it
// back where it is grazed.
vec3 lit (vec3 base, vec3 n, float gloss, float sharp) {
  float r   = room();
  float dif = max(dot(n, gSun), 0.0);
  float ndh = max(dot(n, gHalf), 0.0);
  float spe = pow(max(ndh, 0.0), sharp) + 0.12 * pow(max(ndh, 0.0), 0.2 * sharp);
  float fre = 1.0 - clamp(n.z, 0.0, 1.0);
  fre = fre * fre * fre;
  return base * (0.16 + 0.24 * (0.5 + 0.5 * n.z) + 0.6 * dif) * (0.15 + 1.4 * r) * FRONT + gloss * (0.45 * spe + 0.1 * fre) * r * vec3(0.95, 0.97, 1.0);
}

// The picture's light through the thin edge of a shell, brightest at its outline.
vec3 rim (float d, float w, vec3 tint) {
  return behind() * tint * smoothstep(-w, 0.0, d);
}

// One length of a leg from a to b, wa thick at a and wb at b (half-widths):
// its cover, and where across it the point is (-1..1, to the left of its way)
// and how far along. gLimb is left holding the way it runs, and gLimbAt how
// far along it and off its line the point is, in the lengths p is in.
vec2 gLimb;
vec2 gLimbAt;
vec3 limb (vec2 p, vec2 a, vec2 b, float wa, float wb, float aa) {
  vec2  ba  = b - a;
  float l   = max(length(ba), 1e-5);
  vec2  dir = ba / l;
  vec2  pa  = p - a;
  float h   = clamp(dot(pa, dir) / l, 0.0, 1.0);
  vec2  off = pa - dir * (h * l);
  float w   = mix(wa, wb, h);
  float hw  = max(w, 0.5 * aa);
  gLimb     = dir;
  gLimbAt   = vec2(dot(pa, dir), dir.x * off.y - dir.y * off.x);
  return vec3(clamp(0.5 + (hw - length(off)) / aa, 0.0, 1.0) * min(w / hw, 1.0), clamp((dir.x * off.y - dir.y * off.x) / hw, -1.0, 1.0), h);
}

// Hairs on a body: a socket to a cell of c, a share 'dens' of them filled,
// each hair 'len' long at most, lying back (toward -x) and a little out
// (toward +y: the caller folds the body down its middle), w thick at its
// socket and a point at its tip. A hair is no longer than a cell, so a place
// is reached only from its own cell and the one ahead, and the row beside.
float bristles (vec2 p, float c, float len, float w, float dens, float aa, float seed) {
  vec2  g  = p / c;
  vec2  id = floor(g);
  float jn = g.y - id.y > 0.5 ? 1.0 : -1.0;
  float m  = 0.0;
  for (int k = 0; k < 4; k++) {
    vec2  o = id + vec2(float(k & 1), k > 1 ? jn : 0.0);
    float h = hash21(o + seed);
    if (fract(h * 3.7) > dens)
      continue;
    vec2 s  = (o + 0.2 + 0.6 * vec2(fract(h * 13.3), fract(h * 29.7))) * c;
    vec2 e  = s + len * (0.55 + 0.45 * fract(h * 7.1)) * vec2(-1.0, 0.1 + 0.3 * fract(h * 17.9));
    vec2 sg = seg(p, s, e);
    m = max(m, thin(sg.x, w * (1.0 - 0.8 * sg.y), aa));
  }
  return m;
}

// The spines of a shin: a row down each side of it, the two rows a half step
// apart, each spine out from the shin's skin and raked toward the foot, a
// point at its tip. at is how far along the shin and off its line the point
// is (gLimbAt), len the shin's length, w its half-width there; sp is how long
// a spine is, how thick at its root and how many to a side.
float spines (vec2 at, float len, float w, vec3 sp, float aa) {
  float sd = at.y < 0.0 ? -1.0 : 1.0;
  float st = len / sp.z;
  float x  = at.x / st - (sd > 0.0 ? 0.0 : 0.5);
  float m  = 0.0;
  for (int k = 0; k < 2; k++) {
    float j = floor(x) - float(k);
    float a = (j + 0.35 + (sd > 0.0 ? 0.0 : 0.5)) * st;
    if (a < 0.12 * len || a > 0.94 * len)
      continue;
    vec2 sg = seg(vec2(at.x, abs(at.y)), vec2(a, 0.7 * w), vec2(a + 0.8 * sp.x, w + 0.62 * sp.x));
    m = max(m, thin(sg.x, sp.y * (1.0 - 0.85 * sg.y), aa));
  }
  return m;
}

// The six legs of whatever is on the glass, round and lit across their width:
// a thigh from the hip to the knee, a shin to the ankle, and the foot along
// the glass, five joints of it. wf, wt and wr are the half-widths of the three
// at their two ends, 'spine' the shin's spines (how long, how thick, how many
// to a side: a roach's are thorns, a fly's bristles), 'base' its colour, 'pad'
// the pale pads under a fly's claws. Leaves its cover in a and its colour in rgb.
vec4 legs (vec2 q, float aa, vec2 wf, vec2 wt, vec2 wr, vec3 spine, vec3 base, float gloss, float pad) {
  float cov  = 0.0;
  float acr  = 0.0;
  float tone = 1.0;
  vec2  dir  = vec2(1.0, 0.0);
  for (int i = 0; i < 6; i++) {
    vec3 f = limb(q, uBugHip[i].xy, uBugKnee[i].xy, wf.x, wf.y, aa);
    if (f.x > cov) { cov = f.x; acr = f.y; dir = gLimb; tone = 1.0; }
    vec3  t  = limb(q, uBugKnee[i].xy, uBugKnee[i].zw, wt.x, wt.y, aa);
    if (t.x > cov) { cov = t.x; acr = t.y; dir = gLimb; tone = 0.9; }
    float sn = spines(gLimbAt, length(uBugKnee[i].zw - uBugKnee[i].xy), mix(wt.x, wt.y, t.z), spine, aa);
    if (sn > cov) { cov = sn; acr = 0.0; dir = gLimb; tone = 0.5; }
    // The foot: five joints, each a little swollen at its far end; and the pads at its tip.
    vec3  r  = limb(q, uBugKnee[i].zw, uBugHip[i].zw, wr.x, wr.y, aa);
    float jt = 0.75 + 0.25 * fract(r.z * 5.0);
    r.x *= mix(1.0, jt, clamp(wr.x / aa, 0.0, 1.0));
    if (r.x > cov) { cov = r.x; acr = r.y; dir = gLimb; tone = 0.8 * jt; }
    if (pad > 0.0) {
      vec2  ft = q - uBugHip[i].zw;
      float pd = edge(length(vec2(dot(ft, gLimb) - 0.008, abs(gLimb.x * ft.y - gLimb.y * ft.x) - 0.007)) - 0.007, aa) * pad;
      if (pd > cov) { cov = pd; acr = 0.0; tone = 6.0; }
    }
  }
  if (cov <= 0.0)
    return vec4(0.0);
  vec3 n = vec3(vec2(-dir.y, dir.x) * acr * 0.95, sqrt(max(1.0 - 0.9 * acr * acr, 0.0)));
  return vec4(lit(base * tone, n, gloss, 18.0), cov);
}
`

export const glassMainGlsl = /* glsl */`
// What walks on the glass: uBugAt is where (heights from the middle) and the
// way it faces, uBugLook its kind, its length in heights (bigger in the air,
// nearer the eye) and how far it is up off the glass.
void bug () {
  float kind = uBugLook.x;
  if (kind < 0.5)
    return;
  float len = uBugLook.y;
  vec2  rel = (gUv - uBugAt.xy) / len;
  float lim = kind < 1.5 ? 1.1 : 1.9;
  if (dot(rel, rel) > lim * lim)
    return;
  vec2 c = uBugAt.zw;
  vec2 q = vec2(dot(rel, c), c.x * rel.y - c.y * rel.x);
  gSun    = vec3(dot(SUN.xy, c), c.x * SUN.y - c.y * SUN.x, SUN.z);
  gHalf   = vec3(dot(HALF.xy, c), c.x * HALF.y - c.y * HALF.x, HALF.z);
  gShadow = vec2(dot(SHADOW, c), c.x * SHADOW.y - c.y * SHADOW.x);
  if (kind < 1.5)
    fly(q, gPx / len, 0.1 * uBugLook.z, uBugLook.z);
  else
    roach(q, gPx / len);
}

// --- the grubs ------------------------------------------------------------------------

// A maggot on the glass: cream, wet and half clear. Twelve segments, creased
// where they meet, that bunch where the wave of its crawl is passing; under
// the skin the fat in pale lobes, the dark of its crop and gut wandering down
// its middle, and the two silver windpipes that run its length from the
// breathing plates on its blunt tail; in the point of its head the black
// hooks it feeds with. Where it lies the glass is wet round it. g0 is its
// tail and head (heights), g1 its radius, how far its head is swung aside,
// where the wave is along it (0 tail, 1 head) and its own number; g2 where
// its wet trail starts, how wet that is, and how hard the wave squeezes.
void grub (vec4 g0, vec4 g1, vec4 g2) {
  vec2  ta  = g0.xy;
  vec2  ax  = g0.zw - ta;
  float L   = max(length(ax), 1e-4);
  vec2  dir = ax / L;
  vec2  pp  = vec2(-dir.y, dir.x);
  float R   = g1.x;
  float rm  = room();

  // The wet line it leaves behind it, drying from where it came onto the
  // glass: a film with a bright edge either side, beaded where it is drying.
  if (g2.z > 0.003) {
    vec2  tr = seg(gUv, g2.xy, ta);
    float wt = g2.z * exp(-(1.0 - tr.y) * length(ta - g2.xy) / 0.22);
    float x  = tr.x / (0.75 * R);
    if (x < 1.2 && wt > 0.003) {
      float film = 1.0 - smoothstep(0.85, 1.05, x);
      float bead = 0.6 + 0.8 * vn(gUv / R * 1.3 + g1.w);
      glow(vec3(wt * film * bead * (0.012 + 0.2 * sq(max(1.0 - abs(x - 0.82) * 5.0, 0.0)) + 0.1 * sq(max(1.0 - abs(x - 0.3) * 3.0, 0.0))) * rm));
    }
  }

  vec2  rel = gUv - ta;
  float lu  = dot(rel, dir);
  float s   = lu / L;
  float lv  = dot(rel, pp) - g1.y * s * s;
  float bd  = 2.2 * R;
  if (lu < -bd || lu > L + bd || abs(lv) > bd)
    return;

  // Its shadow, close under it.
  float dsh = seg(gUv - vec2(0.35, -0.46) * R * 0.7, ta + dir * R * 0.5, g0.zw - dir * R * 0.8).x - 0.85 * R;
  put(vec3(0.0), 0.3 * (1.0 - smoothstep(-0.6 * R, 0.7 * R, dsh)));

  // Its outline: a blunt tail, as wide as it is for half its length, tapering
  // to the point of its head; fatter where the wave squeezes it, nipped at
  // each crease.
  float sc  = clamp(s, 0.0, 1.0);
  float ta0 = clamp(sc / 0.1, 0.0, 1.0);
  float hd0 = clamp((1.0 - sc) / 0.04, 0.0, 1.0);
  float r   = R * sqrt(ta0 * (2.0 - ta0)) * sqrt(hd0 * (2.0 - hd0)) * (1.0 - 0.7 * pow(max(smoothstep(0.5, 1.0, sc), 0.0), 1.4));
  float wx  = (sc - g1.z) / 0.14;
  r *= 1.0 + 0.16 * g2.w * exp(-wx * wx);
  float sg  = 12.0 * (sc + g2.w * 0.06 * wx / (1.0 + abs(wx)));
  float f   = fract(sg);
  float cw  = clamp(1.2 * gPx * 12.0 / L, 0.05, 0.25);
  float cr  = 1.0 - smoothstep(0.0, cw, min(f, 1.0 - f));
  r *= 1.0 - 0.05 * cr - 0.05 * sq(1.0 - min(f, 1.0 - f) * 2.0);
  float d   = (s < 0.0 || s > 1.0) ? length(vec2(s < 0.0 ? lu : lu - L, lv)) : abs(lv) - r;

  // Where it lies the glass is wet: a thin bright line round it.
  float men = 1.0 - smoothstep(0.0, 0.22 * R, abs(d - 0.16 * R));
  glow(vec3(0.05 * men * rm));

  float cov = clamp(0.5 - d / gPx, 0.0, 1.0);
  if (cov <= 0.0)
    return;

  float w = clamp(lv / max(r, 1e-5), -1.0, 1.0);
  float h = sqrt(1.0 - w * w);
  // A crease is not ruled across it: it bows back toward the tail at the sides.
  float fb  = fract(sg + 0.22 * w * w);
  float crb = 1.0 - smoothstep(0.0, cw + 0.1, min(fb, 1.0 - fb));
  // Each segment is a roll: its slope along the body turns the light at every crease.
  float roll = -sin(6.2832 * fb) * (0.2 + 0.25 * crb);
  vec3  n = normalize(vec3(pp * w + dir * (roll - 0.9 * (1.0 - ta0) + 0.9 * (1.0 - hd0)), h + 0.15));
  float see = 1.0 - smoothstep(0.04, 0.14, gPx / R);

  vec3  skin = mix(vec3(0.9, 0.82, 0.63), vec3(0.96, 0.92, 0.8), fract(g1.w * 0.618));
  // The fat body: pale lobes under the skin, packed along its sides.
  vec2  bq   = vec2(sg * 0.9, w * 2.2) + g1.w;
  float fat  = smoothstep(0.35, 0.7, vn(bq * 1.6)) * smoothstep(0.15, 0.5, abs(w)) * see;
  skin = mix(skin, vec3(1.0, 0.97, 0.88), 0.35 * fat);
  // The crop and the gut, dark through the skin, wandering down its middle.
  float gw = 0.2 * sin(sc * 7.0 + g1.w * 6.0) + 0.12 * sin(sc * 19.0 + g1.w * 2.0);
  float gl = (w - gw) / (0.26 + 0.2 * exp(-sq((sc - 0.68) / 0.1)));
  float gut = exp(-gl * gl) * smoothstep(0.1, 0.28, sc) * smoothstep(0.9, 0.72, sc) * (0.7 + 0.6 * vn(vec2(sg * 2.0, g1.w)));
  skin = mix(skin, vec3(0.3, 0.19, 0.1), 0.7 * gut);
  // The windpipes: two silver threads from the tail's plates, converging toward the head.
  float tp = abs(abs(w - 0.4 * gw) - mix(0.42, 0.14, smoothstep(0.05, 0.95, sc))) * r;
  float tr = thin(tp, 0.022 * R, gPx) * smoothstep(0.03, 0.1, sc) * smoothstep(0.93, 0.8, sc) * see;
  skin = mix(skin, vec3(1.0, 1.0, 0.97), 0.4 * tr * (1.0 - 0.6 * gut));
  skin *= 1.0 - 0.17 * crb;
  // The mouth hooks inside the point: two black blades that meet at the tip, and the bar behind them.
  float hk = abs(abs(w) - 0.42 * clamp((0.985 - sc) / 0.1, 0.0, 1.0)) * r;
  float hook = thin(hk, 0.05 * R, gPx) * smoothstep(0.86, 0.9, sc) * (1.0 - smoothstep(0.975, 0.995, sc));
  hook = max(hook, (1.0 - smoothstep(0.08, 0.2, abs(w))) * smoothstep(0.83, 0.86, sc) * (1.0 - smoothstep(0.89, 0.92, sc)));
  skin = mix(skin, vec3(0.03, 0.022, 0.018), 0.85 * hook);
  // The breathing plates on the tail's face: two, brown, each with its slits.
  float spd = length(vec2(lu - 0.045 * L, abs(lv) - 0.3 * R));
  float spi = 1.0 - smoothstep(0.13 * R - gPx, 0.13 * R + gPx, spd);
  skin = mix(skin, vec3(0.3, 0.15, 0.06) * (0.6 + 0.4 * step(0.5, fract(lv / R * 9.0))), 0.9 * spi);

  float dif = max(dot(n, SUN), 0.0);
  vec3  col = skin * (0.2 + 0.18 * h + 0.6 * dif) * (0.45 + 0.9 * rm) * 2.2 * FRONT;
  // It is half clear, and the screen is behind it: the picture comes through
  // it, stained its own colour, most where it is thinnest, and what gets into
  // it comes out again at its edges.
  col += skin * vec3(1.0, 0.9, 0.7) * (1.0 - h) * (1.0 - h) * 0.12 * (0.3 + rm);
  col += skin * skin * behind() * (0.3 + 0.6 * (1.0 - h));
  // Wet: the lamp in a broken streak down the side it is on, hard on each
  // roll's shoulder, and a soft gloss under that.
  vec3  ns  = normalize(vec3(pp * w + dir * (0.45 * roll - 0.9 * (1.0 - ta0) + 0.9 * (1.0 - hd0)), h + 0.15));
  float ndh = max(dot(ns, normalize(HALF + vec3(-0.12, 0.16, 0.0))), 0.0);
  col += (0.9 * pow(max(ndh, 0.0), 40.0) * (1.0 - 0.8 * crb) + 0.06 * pow(max(dot(n, HALF), 0.0), 9.0)) * (0.3 + rm);
  put(col, cov);
}

void main () {
  gUv  = (vUv - 0.5) * vec2(iResolution.x / iResolution.y, 1.0);
  gPx  = 1.0 / iResolution.y;
  gAcc = vec4(0.0);
  int n = int(uGrubs + 0.5);
  for (int i = 0; i < 14; i++) {
    if (i >= n)
      break;
    grub(uGrub[i * 3], uGrub[i * 3 + 1], uGrub[i * 3 + 2]);
  }
  bug();
  if (gAcc.a <= 0.0 && dot(gAcc.rgb, gAcc.rgb) <= 0.0)
    discard;
  fragColor = gAcc;
}
`

// perf: a pixel with nothing near it pays a compare for each grub there is (at
// most fourteen, packed: no empty slot is visited) and one for the insect, and
// is discarded. Near a grub: a capsule for its shadow, one profile and five
// noise taps. Near the insect, inside a circle of its legs' reach, what
// glassInsects.ts says. The room's nine taps of the picture and the one behind
// the pixel are taken once, and only where something is drawn.
