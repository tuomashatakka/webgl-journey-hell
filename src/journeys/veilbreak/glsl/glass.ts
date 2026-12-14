// What is on the glass, drawn by the lens pass (lens.ts) over the canvas at its
// own size, in front of everything the picture is: the insect the simulation
// puts there, and the grubs that climb it. The pass works in heights of the
// picture from its middle, +x to the right and +y up, and writes premultiplied
// colour that the pipeline blends over the canvas, so a pixel with nothing on
// it leaves the picture as it is.
//
// None of it is lit by the scene. The screen is behind it: what is on the glass
// is lit by the room the screen is in, which is as bright as the picture is
// (nine places on it, averaged), from the upper left and in front; the
// picture's own light comes through only where a body is thin (a wing, the
// rim of a shell, a leg, a grub's skin). Each thing casts its shadow down and
// to the right of it, as far as it stands off the glass: a foot on the glass
// meets its shadow, a fly in the air has left it behind.
//
// An insect's body is a height off the glass (flyHeight, roachHeight): domes
// joined where the animal is joined, so its normal is the height's own slope
// and one light falls across the whole of it, into the creases between its
// parts and over the step of one plate on the next. What it is made of is
// drawn on that: the fly's dusted thorax with its four stripes and its
// bristles, the tergites of its abdomen, its eyes; the roach's shield and the
// veined wing-cases over its back. Legs are round: a thigh, a shin and a foot
// of five joints, lit across their width.

export const glassGlsl = /* glsl */`
// The room's light: from the upper left, in front of the glass (z toward whoever looks).
const vec3 SUN    = vec3(-0.3, 0.4, 0.866);
const vec3 HALF   = vec3(-0.1553, 0.2071, 0.9659);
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

// A body lit by the room: the lamp, and the room round it; a gloss that is
// the lamp, hard and with a soft skirt; and at its turned-away edges the room
// again, as anything polished gives it back where it is grazed.
vec3 lit (vec3 base, vec3 n, float gloss, float sharp) {
  float r   = room();
  float dif = max(dot(n, gSun), 0.0);
  float ndh = max(dot(n, gHalf), 0.0);
  float spe = pow(ndh, sharp) + 0.12 * pow(ndh, 0.2 * sharp);
  float fre = 1.0 - clamp(n.z, 0.0, 1.0);
  fre = fre * fre * fre;
  return base * (0.16 + 0.24 * (0.5 + 0.5 * n.z) + 0.6 * dif) * (0.15 + 1.4 * r) + gloss * (spe + 0.2 * fre) * r * vec3(0.95, 0.97, 1.0);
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

// --- the housefly ---------------------------------------------------------------------

// The fly's body, as how far it stands off the glass at q (body lengths, x to
// its head): an abdomen of four tergites, each lapped over the next; the
// humped thorax with the suture across it, and the scutellum behind; the head,
// and an eye bulging from each side of it. 'part' is which of them is on top:
// 0 the abdomen, 1 the thorax, 2 the scutellum, 3 the head, 4 an eye.
float flyHeight (vec2 q, out float part) {
  vec2  a  = q - vec2(-0.175, 0.0);
  float ka = 1.0 + 0.74 * a.x;
  float h  = cap(vec2(a.x, a.y / ka), vec2(0.27, 0.152), 0.125) * (0.95 + 0.07 * fract(-a.x / 0.128 + 0.33));
  part = 0.0;

  vec2  t  = q - vec2(0.15, 0.0);
  float ht = cap(t, vec2(0.178, 0.16), 0.175) * (1.0 - 0.07 * exp(-sq((t.x - 0.03) / 0.014)) * smoothstep(0.015, 0.09, abs(t.y)));
  if (ht > h) part = 1.0;
  h = smx(h, ht, 0.022);
  float hs = cap(q - vec2(-0.04, 0.0), vec2(0.062, 0.088), 0.118);
  if (hs > h) part = 2.0;
  h = smx(h, hs, 0.012);

  float hh = cap(q - vec2(0.372, 0.0), vec2(0.07, 0.15), 0.112);
  if (hh > h) part = 3.0;
  h = smx(h, hh, 0.01);
  float he = cap(vec2(q.x - 0.386, abs(q.y) - 0.096), vec2(0.085, 0.08), 0.136);
  if (he > h) part = 4.0;
  return smx(h, he, 0.008);
}

// The fly's outline on the glass: negative inside it.
float flyOutline (vec2 q) {
  vec2  a = q - vec2(-0.175, 0.0);
  float d = ell(vec2(a.x, a.y / (1.0 + 0.74 * a.x)), vec2(0.27, 0.152));
  d = min(d, ell(q - vec2(0.15, 0.0), vec2(0.178, 0.16)));
  d = min(d, ell(q - vec2(0.372, 0.0), vec2(0.07, 0.15)));
  return min(d, ell(vec2(q.x - 0.386, abs(q.y) - 0.096), vec2(0.085, 0.08)));
}

// One wing of the fly over what is drawn, on 'side' (+1 its left): hinged at
// the shoulder and folded back, further out the further it is off the glass.
// Clear and a little smoky; its veins are a housefly's: the costa along the
// leading edge, the subcosta and the first radial into it, two more radials
// to the tip, the media that runs out and then bends sharply up to all but
// meet them, the cubitus down to the trailing edge, and the two cross-veins
// that close the cells; a pale lobe (the calypter) over its root. Its sheen
// breaks into colour, as oil does.
void flyWing (vec2 q, float side, float aa, float lift) {
  float ang = 3.1416 - side * (mix(0.34, 1.15, lift) + 0.35 * lift * sin(iTime * 150.0 + side));
  vec2  wd  = vec2(cos(ang), sin(ang));
  vec2  po  = side * vec2(wd.y, -wd.x);
  vec2  w   = q - vec2(0.19, 0.1 * side);
  float u   = dot(w, wd);
  float v   = dot(w, po);
  float t   = u / 0.72;
  if (t < -0.1 || t > 1.1)
    return;
  float tc  = clamp(t, 0.0, 1.0);
  float wv  = 0.17 * sqrt(tc) * sqrt(max(1.0 - tc * tc * tc, 0.0));
  float d   = max(v > 0.0 ? v - 0.8 * wv : -v - 1.15 * wv, max(-t, t - 1.0) * 0.72);
  float mem = edge(d, aa) * (1.0 - 0.6 * lift);
  if (mem <= 0.0)
    return;

  // Across it, in its own half-widths: 0.8 at the leading edge, -1.15 at the trailing one.
  float s  = v / max(wv, 1e-4);
  float k  = wv;
  float fw = 0.004;
  float vn_ = thin(abs(s - 0.8) * k, 0.011 * (1.0 - 0.6 * smoothstep(0.7, 1.0, t)), aa);
  // The subcosta and first radial, into the costa half way out.
  vn_ = max(vn_, thin(abs(s - mix(0.42, 0.8, smoothstep(0.05, 0.55, t))) * k, fw, aa) * step(t, 0.55));
  // The second radial to the leading edge short of the tip, the third to the tip.
  float r1 = (t - 0.2) / 0.7;
  vn_ = max(vn_, thin(abs(s - mix(0.3, 0.8, r1 * r1)) * k, fw, aa) * step(0.2, t) * step(t, 0.9));
  vn_ = max(vn_, thin(abs(s - (0.3 - 0.12 * smoothstep(0.2, 0.7, t) + 0.3 * smoothstep(0.8, 1.0, t))) * k, 1.2 * fw, aa) * step(0.1, t));
  // The media, and its bend.
  float md = -0.14 - 0.2 * smoothstep(0.15, 0.76, t) + 0.52 * smoothstep(0.76, 0.93, t);
  vn_ = max(vn_, thin(abs(s - md) * k, fw, aa) * step(0.08, t) * step(t, 0.975));
  // The cubitus to the trailing edge, and the anal vein, which does not reach it.
  float c1 = clamp((t - 0.1) / 0.6, 0.0, 1.0);
  vn_ = max(vn_, thin(abs(s - mix(-0.3, -1.15, c1 * sqrt(c1))) * k, fw, aa) * step(0.1, t) * step(t, 0.7));
  vn_ = max(vn_, thin(abs(s + 0.62 + 0.9 * t) * k, 0.8 * fw, aa) * step(0.06, t) * (1.0 - smoothstep(0.3, 0.42, t)));
  // The cross-veins: one between the radial and the media, one that closes the discal cell.
  vn_ = max(vn_, thin(abs(u - 0.31), fw, aa) * step(-0.27, s) * step(s, 0.2));
  float cu = mix(-0.3, -1.15, 0.72);
  vn_ = max(vn_, thin(abs(u - 0.44 - 0.03 * (s + 0.3)), fw, aa) * step(cu, s) * step(s, -0.31));
  vn_ *= smoothstep(0.0, 0.06, t) * (1.0 - 0.7 * lift);

  // The membrane: it takes a little of what is under it, and gives the lamp
  // back in a sheen that the pleats between its veins break up.
  float rm   = room();
  put(vec3(0.07, 0.065, 0.055) * (0.3 + rm), 0.2 * mem);
  put(vec3(0.045, 0.032, 0.02) * (0.4 + rm), 0.85 * vn_ * mem);
  vec3  wn   = normalize(vec3(po * (0.22 * s + 0.16 * sin(s * 6.5 + 2.0 * t)) + wd * (t - 0.55) * 0.25, 1.0));
  float shn  = pow(max(dot(wn, gHalf), 0.0), 26.0);
  float film = 1.3 * t + 0.42 * s + 0.35 * vn(vec2(u, v) * 9.0 + side * 7.0);
  vec3  irid = 0.5 + 0.5 * cos(6.2832 * (film + vec3(0.0, 0.33, 0.67)));
  glow((0.025 + 0.55 * shn) * mix(vec3(0.8, 0.85, 0.9), irid, 0.6) * rm * mem * (1.0 - 0.5 * vn_));

  // The calypter, a pale scale over the wing's root.
  vec2  cq = vec2(dot(w, wd) - 0.085, dot(w, po) + 0.03);
  float cd = ell(cq, vec2(0.046, 0.026));
  if (cd < aa && lift < 0.5) {
    vec3 cn = normalize(vec3(wd * cq.x * 4.0 + po * cq.y * 9.0, 1.0));
    put(lit(vec3(0.5, 0.48, 0.4), cn, 0.3, 12.0) + behind() * vec3(0.3, 0.28, 0.22), 0.5 * edge(cd, aa) * smoothstep(-0.03, 0.0, -cd - 0.03 + 0.03) * (1.0 - 2.0 * lift));
  }
}

// A housefly from above. q is in its body lengths, x to its head and y to its
// left; px is a pixel in them, soft how far out of focus it is and lift how
// far up off the glass.
void fly (vec2 q, float px, float soft, float lift) {
  float aa = px + soft;
  float rm = room();

  // Its shadow: the body a fifth of its length up off the glass, the knees
  // higher, the feet on it; a fly in the air has left its shadow behind. And
  // close under it the dark of whatever sits on a pane.
  float up = 0.2 + 5.0 * lift;
  vec2  sp = q - gShadow * up;
  float sb = flyOutline(sp);
  float sl = 9.0;
  for (int i = 0; i < 6; i++) {
    vec2 hp = uBugHip[i].xy + gShadow * up * 0.8;
    vec2 kn = uBugKnee[i].xy + gShadow * (up + 0.08);
    vec2 an = uBugKnee[i].zw + gShadow * (0.03 + 5.0 * lift);
    vec2 ft = uBugHip[i].zw + gShadow * 5.0 * lift;
    sl = min(sl, min(seg(q, hp, kn).x - 0.02, min(seg(q, kn, an).x - 0.011, seg(q, an, ft).x - 0.006)));
  }
  float sw = aa + 0.03 + 0.25 * lift;
  float sd = max(edge(sb, sw) * 0.36, edge(sl, sw) * 0.26) * (1.0 - 0.75 * lift);
  sd = max(sd, 0.3 * (1.0 - smoothstep(0.0, 0.05, flyOutline(q))) * (1.0 - lift));
  put(vec3(0.0), sd);

  // Six legs: black, bristled, the thigh stout and the foot a thread, pale pads at its end.
  vec4 lg = legs(q, aa, vec2(0.027, 0.019), vec2(0.014, 0.011), vec2(0.0075, 0.0055), vec3(0.03, 0.0032, 7.0), vec3(0.035, 0.032, 0.03), 0.45, 0.085);
  put(lg.rgb, lg.a);

  // The body.
  float d = flyOutline(q);
  if (d < aa) {
    float part, other;
    float e  = max(aa, 0.0035);
    float h0 = flyHeight(q, part);
    vec3  n  = normalize(vec3(h0 - flyHeight(q + vec2(e, 0.0), other), h0 - flyHeight(q + vec2(0.0, e), other), e));
    float ay = abs(q.y);
    // What is finer than a pixel goes to its mean.
    float see = 1.0 - smoothstep(0.004, 0.012, aa);
    vec3  base;
    float gloss = 0.3;
    float sharp = 22.0;
    vec3  thru  = vec3(0.35, 0.3, 0.25);
    float dust  = vn(q * 34.0);

    if (part < 0.5) {
      // The abdomen: four tergites, buff and a little clear at the sides of
      // the first three, a dark line down the middle and a dark hind margin
      // to each, and over it a grey dust in a checker that shifts with the light.
      vec2  a   = q - vec2(-0.175, 0.0);
      float tg  = fract(-a.x / 0.128 + 0.33);
      float fro = smoothstep(-0.16, 0.02, a.x);
      vec3  buf = vec3(0.5, 0.36, 0.15);
      base  = mix(vec3(0.17, 0.155, 0.13), buf, smoothstep(0.03, 0.085, ay) * fro);
      base *= 1.0 - 0.6 * (1.0 - smoothstep(0.012, 0.032, ay + 0.012 * tg));
      base *= 1.0 - 0.55 * smoothstep(0.78, 0.97, tg);
      float chk = sin(a.x * 49.0 + 1.0) * sin(ay * 44.0 + 2.6 + 1.5 * tg);
      float pol = smoothstep(-0.25, 0.25, chk * sign(0.3 + n.x + 0.6 * n.y));
      base  = mix(base, vec3(0.5, 0.5, 0.47), 0.42 * pol * (0.4 + 0.6 * dust));
      float hair = bristles(vec2(a.x, ay), 0.027, 0.027, 0.0022, 0.75, aa, 3.0);
      base  = mix(base, vec3(0.015), 0.7 * hair);
      thru  = buf * (0.25 + 0.6 * fro);
      gloss = 0.4;
      sharp = 30.0;
    }
    else if (part < 2.5) {
      // The thorax and its scutellum: dusted grey, four dark stripes down it
      // (broken at the suture, the outer pair the broader), and its bristles
      // in rows, long and raked back.
      vec2  t   = q - vec2(0.15, 0.0);
      float in_ = 1.0 - smoothstep(0.004, 0.013, abs(ay - 0.03));
      float out_ = (1.0 - smoothstep(0.008, 0.02, abs(ay - 0.086 - 0.1 * sq(t.x)))) * (1.0 - 0.8 * exp(-sq((t.x - 0.03) / 0.016)));
      float str = max(in_, out_) * smoothstep(0.31, 0.25, q.x) * smoothstep(-0.07, 0.02, q.x);
      base  = mix(vec3(0.4, 0.4, 0.38) * (0.75 + 0.5 * dust), vec3(0.075, 0.07, 0.066), 0.82 * str * (0.7 + 0.3 * dust));
      base *= 1.0 - 0.35 * step(1.5, part) * (1.0 - smoothstep(0.0, 0.05, ay));
      float big  = bristles(vec2(t.x, ay), 0.062, 0.062, 0.0042, 0.8, aa, 11.0);
      float fine = bristles(vec2(t.x, ay), 0.019, 0.019, 0.0016, 0.65, aa, 5.0) * see;
      base  = mix(base, vec3(0.012), max(0.92 * big, 0.5 * fine));
      // A dusted thing has no hard gloss: a broad pale sheen where it is lit.
      gloss = 0.14;
      sharp = 9.0;
    }
    else if (part < 3.5) {
      // The head between the eyes: a dark stripe down the brow, silver beside
      // the eyes, the three simple eyes in a triangle on the crown.
      float br = 1.0 - smoothstep(0.012, 0.024, ay);
      base  = mix(vec3(0.5, 0.49, 0.44) * (0.75 + 0.5 * dust), vec3(0.06, 0.045, 0.04), br);
      vec2  oc = vec2(q.x - 0.335, ay - 0.011);
      base  = mix(base, vec3(0.18, 0.07, 0.03), edge(min(length(oc), length(q - vec2(0.352, 0.0))) - 0.006, aa) * see);
      base  = mix(base, vec3(0.012), 0.8 * bristles(vec2(q.x - 0.3, ay), 0.024, 0.024, 0.0026, 0.7, aa, 23.0));
      gloss = 0.25;
      sharp = 16.0;
    }
    else {
      // An eye: thousands of lenses, dark red, the dark spot where it looks
      // straight back, a satin gloss the lenses break up, and red where the
      // lamp gets into its edge.
      vec2  ey  = vec2(q.x - 0.386, ay - 0.096);
      float er  = length(ey / vec2(0.085, 0.08));
      vec2  hx  = vec2(ey.x + 0.5774 * ey.y, 1.1547 * ey.y) / 0.0075;
      vec2  hf  = fract(hx) - 0.5;
      float fac = (1.0 - smoothstep(0.25, 0.5, max(abs(hf.x), abs(hf.y)))) * (1.0 - smoothstep(0.002, 0.0045, aa));
      base  = mix(vec3(0.2, 0.03, 0.022), vec3(0.42, 0.085, 0.035), smoothstep(0.35, 1.0, er));
      base *= 1.0 - 0.6 * (1.0 - smoothstep(0.08, 0.34, length(ey - vec2(0.004, 0.008)) / 0.08));
      base *= 0.8 + 0.3 * fac;
      thru  = vec3(0.6, 0.12, 0.05);
      gloss = 0.75 + 0.2 * fac;
      sharp = 46.0;
    }

    // Under its own overhang it is in its own shade.
    float ao  = 0.5 + 0.5 * smoothstep(0.0, 0.07, h0);
    vec3  col = lit(base, n, gloss, sharp) * ao + rim(d, 0.022, thru);
    put(col, edge(d, aa));
  }

  // What it feels and feeds with: a short dark antenna a side with its one
  // bristle, and the end of the proboscis under the face.
  float fe = 0.0;
  for (int k = 0; k < 2; k++) {
    float side = k == 0 ? 1.0 : -1.0;
    fe = max(fe, thin(seg(q, vec2(0.437, 0.02 * side), vec2(0.466, 0.03 * side)).x, 0.0075, aa));
    fe = max(fe, 0.8 * thin(seg(q, vec2(0.455, 0.027 * side), vec2(0.492, 0.072 * side)).x, 0.002, aa));
  }
  fe = max(fe, 0.9 * edge(ell(q - vec2(0.452, 0.0), vec2(0.016, 0.013)), aa));
  put(lit(vec3(0.05, 0.04, 0.035), vec3(0.0, 0.0, 1.0), 0.2, 12.0), fe * (1.0 - 0.8 * lift));

  // The wings, over it all, folded back in a V. In the air they beat too fast
  // to see: spread, fainter, flickering.
  flyWing(q, 1.0, aa, lift);
  flyWing(q, -1.0, aa, lift);
}

// --- the roach ------------------------------------------------------------------------

// Where the roach's shield ends over its wings: positive ahead of that edge.
float roachBack (vec2 q) {
  return q.x - 0.118 + 0.55 * q.y * q.y;
}

// Which way the wing-cases' veins run across them: they fan from the shoulders.
float roachFan (vec2 q) {
  return abs(q.y) / (1.0 + 0.5 * (q.x + 0.15)) + 0.05 * q.x;
}

// The roach's body, as how far it stands off the glass: the wing-cases, a long
// low dome that narrows to the rear, the left lapped over the right along a
// seam; the shield over them at the front, a step higher at its hind edge;
// and the crown of the head showing from under it. 'part': 0 the wings, 1 the
// shield, 2 the head.
float roachHeight (vec2 q, out float part) {
  vec2  w  = q - vec2(-0.15, 0.0);
  float kw = 1.0 + 0.43 * w.x;
  float h  = cap(vec2(w.x, w.y / kw), vec2(0.42, 0.205), 0.074);
  float seam = q.y + 0.012 + 0.05 * smoothstep(0.1, -0.5, q.x);
  h += 0.005 * smoothstep(-0.004, 0.004, seam) * step(1e-4, h);
  part = 0.0;
  float hp = cap(q - vec2(0.24, 0.0), vec2(0.216, 0.207), 0.088) * smoothstep(-0.004, 0.008, roachBack(q));
  if (hp > h) part = 1.0;
  h = max(h, hp);
  float hh = cap(q - vec2(0.448, 0.0), vec2(0.045, 0.082), 0.05);
  if (hh > h) part = 2.0;
  return smx(h, hh, 0.008);
}

// The roach's outline on the glass: negative inside it.
float roachOutline (vec2 q) {
  vec2  w = q - vec2(-0.15, 0.0);
  float d = ell(vec2(w.x, w.y / (1.0 + 0.43 * w.x)), vec2(0.42, 0.205));
  d = min(d, max(ell(q - vec2(0.24, 0.0), vec2(0.216, 0.207)), -roachBack(q)));
  return min(d, ell(q - vec2(0.448, 0.0), vec2(0.045, 0.082)));
}

// A roach from above, as the fly: flat, lacquered and red-brown. The shield
// over its head has a pale rim the picture shows through and a dark mask on
// its disc; the wing-cases over its back are leathery and veined, the left
// over the right, clear amber at their margins; spined legs, two feelers
// longer than it is, ringed, and two jointed cerci at its tail.
void roach (vec2 q, float px) {
  float aa = px;
  float rm = room();

  // Its shadow: it is flat to the glass, so the shadow is close under it.
  vec2  sp = q - gShadow * 0.12;
  float sb = roachOutline(sp);
  float sl = 9.0;
  for (int i = 0; i < 6; i++) {
    vec2 hp = uBugHip[i].xy + gShadow * 0.1;
    vec2 kn = uBugKnee[i].xy + gShadow * 0.18;
    vec2 an = uBugKnee[i].zw + gShadow * 0.03;
    sl = min(sl, min(seg(q, hp, kn).x - 0.03, min(seg(q, kn, an).x - 0.02, seg(q, an, uBugHip[i].zw).x - 0.01)));
    vec2 fq = q - gShadow * 0.15;
    sl = min(sl, min(seg(fq, uBugFeel[i].xy, uBugFeel[i + 1].xy).x, seg(fq, uBugFeel[i].zw, uBugFeel[i + 1].zw).x) - 0.006);
  }
  float sw = aa + 0.035;
  float sd = max(edge(sb, sw) * 0.42, edge(sl, sw) * 0.28);
  sd = max(sd, 0.36 * (1.0 - smoothstep(0.0, 0.045, roachOutline(q))));
  put(vec3(0.0), sd);

  // Legs: red amber, thin enough to glow with the picture; a flat stout
  // thigh, a shin raked with spines, a foot of five joints.
  vec4 lg = legs(q, aa, vec2(0.04, 0.03), vec2(0.021, 0.016), vec2(0.011, 0.007), vec3(0.042, 0.0085, 4.0), vec3(0.34, 0.15, 0.055), 0.6, 0.0);
  put(lg.rgb + behind() * vec3(0.5, 0.25, 0.09) * 0.4, lg.a);

  // The feelers, from under the front of the shield: a thread of a hundred
  // rings, thinner to its tip. And the cerci: short, jointed, tapered.
  float fe = 0.0;
  float rg = 1.0;
  for (int i = 0; i < 6; i++) {
    float w  = 0.0115 - 0.0015 * float(i);
    vec2  sa = seg(q, uBugFeel[i].xy, uBugFeel[i + 1].xy);
    vec2  sb2 = seg(q, uBugFeel[i].zw, uBugFeel[i + 1].zw);
    vec2  sn = sa.x < sb2.x ? sa : sb2;
    float c  = thin(sn.x, w - 0.0015 * sn.y, aa);
    if (c > fe) { fe = c; rg = 0.72 + 0.28 * smoothstep(0.2, 0.5, abs(fract((float(i) + sn.y) * 7.0) - 0.5) * 2.0); }
  }
  for (int k = 0; k < 2; k++) {
    float side = k == 0 ? 1.0 : -1.0;
    vec2  c    = seg(q, vec2(-0.5, 0.05 * side), vec2(-0.635, 0.115 * side));
    float cc   = thin(c.x, (0.021 - 0.015 * c.y) * (0.8 + 0.2 * fract(c.y * 8.0)), aa);
    if (cc > fe) { fe = cc; rg = 0.8 + 0.2 * fract(c.y * 8.0); }
  }
  rg = mix(1.0, rg, 1.0 - smoothstep(0.002, 0.006, aa));
  put(lit(vec3(0.2, 0.095, 0.04) * rg, vec3(0.0, 0.0, 1.0), 0.35, 16.0) + behind() * vec3(0.3, 0.15, 0.05) * 0.4, fe);

  float d = roachOutline(q);
  if (d >= aa)
    return;
  float part, other;
  float e   = max(aa, 0.003);
  float h0  = roachHeight(q, part);
  vec3  n   = normalize(vec3(h0 - roachHeight(q + vec2(e, 0.0), other), h0 - roachHeight(q + vec2(0.0, e), other), e));
  float ay  = abs(q.y);
  float see = 1.0 - smoothstep(0.003, 0.009, aa);
  float mar = smoothstep(-0.04, -0.006, d);
  float mot = vn(q * 21.0);
  vec3  base;
  vec3  thru = vec3(0.7, 0.4, 0.15);
  float clear = 0.0;

  if (part < 0.5) {
    // The wing-cases: red-brown leather, darker where the body lies under
    // them and where one lies on the other, clear amber toward their edges;
    // veined along their length in a fan from the shoulders, the veins
    // standing a little proud; and at each shoulder the curved furrow that
    // marks off the wing's hind field.
    float seam = q.y + 0.012 + 0.05 * smoothstep(0.1, -0.5, q.x);
    float fan  = (roachFan(q) + 0.006 * vn(q * vec2(7.0, 30.0))) / 0.0125;
    float vf   = abs(fract(fan) - 0.5) * 2.0;
    float vvar = hash21(vec2(floor(fan), 3.0));
    float vein = (1.0 - smoothstep(0.0, 0.3, vf)) * see * (0.35 + 0.65 * vvar) * (0.5 + 0.5 * vn(q * vec2(12.0, 40.0) + 5.0));
    base  = mix(vec3(0.3, 0.115, 0.04), vec3(0.14, 0.05, 0.02), smoothstep(0.15, 0.02, ay) * 0.75) * (0.85 + 0.3 * mot);
    base  = mix(base, vec3(0.44, 0.21, 0.075), 0.3 * vein);
    // Cross-veins, in the cells between them, toward the wing's tip.
    float xv   = thin(abs(fract(q.x * 38.0 + 7.0 * vvar) - 0.5) / 38.0, 0.0012, aa) * smoothstep(0.3, 0.6, vf) * smoothstep(0.0, -0.25, q.x) * see;
    base  = mix(base, vec3(0.42, 0.2, 0.07), 0.2 * xv);
    base *= 1.0 - 0.5 * thin(abs(seam), 0.005, aa);
    base *= 1.0 - 0.3 * smoothstep(0.03, 0.0, seam) * step(0.0, seam);
    float fur = abs(length(vec2(q.x - 0.13, ay - 0.02) / vec2(0.3, 0.155)) - 1.0) * 0.155;
    base *= 1.0 - 0.45 * thin(fur, 0.004, aa) * step(q.x, 0.11) * step(-0.16, q.x);
    n     = normalize(n + vec3(0.0, sign(q.y) * 0.14 * (vf - 0.5) * (0.4 + 0.6 * vvar) * see * (1.0 - mar), 0.0));
    clear = 0.75 * mar + 0.2 * smoothstep(-0.25, -0.5, q.x);
  }
  else if (part < 1.5) {
    // The shield: a dark mask of two lobes on its disc, joined down the
    // middle, and round it a pale band, thin and clear at the very rim.
    vec2  p   = q - vec2(0.25, 0.0);
    float lob = min(ell(vec2(p.x, ay - 0.055), vec2(0.088, 0.062)), ell(vec2(p.x + 0.03, ay), vec2(0.075, 0.05))) + 0.012 * (mot - 0.5);
    float msk = 1.0 - smoothstep(-0.012, 0.012, lob);
    base  = mix(vec3(0.58, 0.4, 0.17), vec3(0.17, 0.062, 0.022), msk) * (0.88 + 0.24 * mot);
    base *= 0.72 + 0.28 * smoothstep(0.0, 0.03, roachBack(q));
    clear = 0.7 * smoothstep(-0.03, -0.004, d) * smoothstep(0.1, 0.2, q.x);
  }
  else {
    // The crown of its head, and an eye a side: black, faceted.
    base  = mix(vec3(0.16, 0.06, 0.025), vec3(0.015), smoothstep(0.035, 0.055, ay));
    thru  = vec3(0.3, 0.12, 0.05);
  }

  // Lacquer: the lamp small and hard in it, with a broad sheen round that.
  float ao  = 0.55 + 0.45 * smoothstep(0.0, 0.035, h0);
  vec3  col = lit(base, n, 1.5, 70.0) * ao + 0.13 * pow(max(dot(n, gHalf), 0.0), 5.0) * rm;
  put(col + behind() * thru * 0.6 * clear, edge(d, aa));
}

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
  vec3  col = skin * (0.2 + 0.18 * h + 0.6 * dif) * (0.45 + 0.9 * rm);
  // It is half clear: the light that gets into it comes out again at its
  // edges, and the picture comes through it, most where it is thinnest.
  col += skin * vec3(1.0, 0.9, 0.7) * (1.0 - h) * (1.0 - h) * 0.3 * (0.3 + rm);
  col += skin * skin * behind() * (0.22 + 0.55 * (1.0 - h));
  // Wet: the lamp in a broken streak down the side it is on, hard on each
  // roll's shoulder, and a soft gloss under that.
  vec3  ns  = normalize(vec3(pp * w + dir * (0.45 * roll - 0.9 * (1.0 - ta0) + 0.9 * (1.0 - hd0)), h + 0.15));
  float ndh = max(dot(ns, normalize(HALF + vec3(-0.12, 0.16, 0.0))), 0.0);
  col += (1.3 * pow(ndh, 40.0) * (1.0 - 0.8 * crb) + 0.14 * pow(max(dot(n, HALF), 0.0), 9.0)) * (0.3 + rm);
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
// noise taps. Near the insect, inside a circle of its legs' reach: eighteen
// segments for its shadow and eighteen lengths of leg (a roach's shins twice,
// for their spines, and twelve segments more for its feelers); on its body,
// its height three times (five domes for a fly, three for a roach) for the
// normal, one noise, and up to twelve hairs (a fly's thorax); and a fly's two
// wings, ten veins each and one noise. The room's nine taps of the picture
// and the one behind the pixel are taken once, and only where something is
// drawn.
