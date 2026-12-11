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

// The round of a body over an ellipse: its normal, x and y in the frame p is in.
vec3 dome (vec2 p, vec2 r) {
  vec2  e = p / r;
  float h = sqrt(max(1.0 - dot(e, e), 0.0));
  return normalize(vec3(e * 0.9, h + 0.1));
}

// Shell lit by the room: a dim diffuse, and a gloss that is the room's lamp.
vec3 lit (vec3 base, vec3 n, float gloss, float sharp) {
  float r   = room();
  float dif = max(dot(n, gSun), 0.0);
  float spe = pow(max(dot(n, gHalf), 0.0), sharp);
  return base * (0.25 + 0.75 * dif) * (0.15 + 1.4 * r) + gloss * spe * r * vec3(0.95, 0.97, 1.0);
}

// The picture's light through the thin edge of a shell, brightest at its outline.
vec3 rim (float d, float w, vec3 tint) {
  return behind() * tint * smoothstep(-w, 0.0, d);
}

// A housefly from above. q is in its body lengths, x to its head and y to its
// left; px is a pixel in them, soft how far out of focus it is and lift how
// far up off the glass.
void fly (vec2 q, float px, float soft, float lift) {
  float aa = px + soft;

  // Its shadow: the body a fifth of its length up off the glass, the knees
  // higher, the feet on it; a fly in the air has left its shadow behind.
  float up = 0.2 + 5.0 * lift;
  vec2  sp = q - gShadow * up;
  float sb = min(ell(sp - vec2(-0.14, 0.0), vec2(0.34, 0.17)), ell(sp - vec2(0.3, 0.0), vec2(0.2, 0.17)));
  float sl = 9.0;
  for (int i = 0; i < 6; i++) {
    vec2 hp = uBugHip[i].xy + gShadow * up * 0.8;
    vec2 kn = uBugKnee[i].xy + gShadow * (up + 0.08);
    vec2 an = uBugKnee[i].zw + gShadow * (0.03 + 5.0 * lift);
    vec2 ft = uBugHip[i].zw + gShadow * 5.0 * lift;
    sl = min(sl, min(seg(q, hp, kn).x - 0.02, min(seg(q, kn, an).x - 0.013, seg(q, an, ft).x - 0.008)));
  }
  float sw = aa + 0.03 + 0.25 * lift;
  put(vec3(0.0), max(edge(sb, sw) * 0.34, edge(sl, sw) * 0.24) * (1.0 - 0.75 * lift));

  // Six legs, black and bristled: thigh, shin and the foot along the glass.
  float lc = 0.0;
  for (int i = 0; i < 6; i++) {
    vec2 f = seg(q, uBugHip[i].xy, uBugKnee[i].xy);
    vec2 t = seg(q, uBugKnee[i].xy, uBugKnee[i].zw);
    vec2 r = seg(q, uBugKnee[i].zw, uBugHip[i].zw);
    lc = max(lc, max(thin(f.x, 0.024 - 0.006 * f.y, aa), max(thin(t.x, 0.015, aa), thin(r.x, 0.009 - 0.004 * r.y, aa))));
    lc = max(lc, 0.3 * max(thin(f.x, 0.036, aa), thin(t.x, 0.026, aa)));
  }
  put(lit(vec3(0.03, 0.027, 0.024), vec3(0.0, 0.0, 1.0), 0.25, 12.0), lc);

  // The abdomen, under the wings: grey over a dull yellow in a checker, a dark
  // line down its middle and the rims of its rings.
  vec2  ab = q - vec2(-0.15, 0.0);
  float da = ell(ab, vec2(0.31, 0.165));
  if (da < aa) {
    float chk  = (sin(q.x * 31.0) > 0.0) == (q.y > 0.0) ? 1.0 : 0.72;
    vec3  base = vec3(0.34, 0.31, 0.25) * chk;
    base *= 1.0 - 0.55 * (1.0 - smoothstep(0.012, 0.03, abs(q.y)));
    base *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.05, abs(fract(q.x * 9.0 + 0.3) - 0.5) - 0.4));
    put(lit(base, dome(ab, vec2(0.31, 0.165)), 0.25, 24.0) + rim(da, 0.03, vec3(0.4, 0.3, 0.18)), edge(da, aa));
  }

  // The thorax: grey, four dark stripes down it, and bristles.
  vec2  th = q - vec2(0.16, 0.0);
  float dt = ell(th, vec2(0.165, 0.155));
  if (dt < aa) {
    float ay   = abs(q.y);
    float str  = max(thin(abs(ay - 0.03), 0.012, aa), thin(abs(ay - 0.088), 0.013, aa)) * smoothstep(0.31, 0.25, q.x);
    vec3  base = mix(vec3(0.37, 0.36, 0.34), vec3(0.06, 0.055, 0.05), 0.85 * str);
    vec2  cell = th * 46.0;
    float br   = step(0.8, hash21(floor(cell))) * thin(length(fract(cell) - 0.5) / 46.0, 0.005, aa);
    base = mix(base, vec3(0.02), br);
    put(lit(base, dome(th, vec2(0.165, 0.155)), 0.22, 18.0) + rim(dt, 0.025, vec3(0.35, 0.3, 0.25)), edge(dt, aa));
  }

  // The scutellum, a small shield behind it.
  vec2  sc = q - vec2(-0.005, 0.0);
  float ds = ell(sc, vec2(0.05, 0.075));
  if (ds < aa)
    put(lit(vec3(0.3, 0.27, 0.23), dome(sc, vec2(0.05, 0.075)), 0.25, 20.0), edge(ds, aa));

  // The head, nearly all eye: two of them, dark red, glossy, each with the
  // dark spot a compound eye has where it looks back; between them the frons,
  // dark with a silver sheen.
  vec2  hd = q - vec2(0.385, 0.0);
  float dh = ell(hd, vec2(0.095, 0.17));
  if (dh < aa) {
    vec2  ey   = vec2(q.x - 0.392, abs(q.y) - 0.085);
    float eye  = edge(ell(ey, vec2(0.092, 0.088)), aa);
    vec3  base = mix(vec3(0.17, 0.17, 0.18), vec3(0.36, 0.07, 0.035), eye);
    base *= 1.0 - 0.55 * eye * (1.0 - smoothstep(0.012, 0.035, length(ey - vec2(0.0, 0.01))));
    vec3 n = normalize(mix(dome(hd, vec2(0.095, 0.17)), dome(ey, vec2(0.092, 0.088)), eye));
    put(lit(base, n, mix(0.35, 0.8, eye), mix(16.0, 40.0, eye)) + rim(dh, 0.02, vec3(0.5, 0.2, 0.12)), edge(dh, aa));
  }

  // The wings, over it all, folded back in a V: clear and a little smoky,
  // veined, the costa dark along the leading edge, a sheen that breaks into
  // colour. In the air they beat too fast to see: spread, fainter, flickering.
  for (int k = 0; k < 2; k++) {
    float side = k == 0 ? 1.0 : -1.0;
    float ang  = 3.1416 - side * (mix(0.36, 1.15, lift) + 0.35 * lift * sin(iTime * 150.0 + side));
    vec2  wd   = vec2(cos(ang), sin(ang));
    vec2  po   = side * vec2(wd.y, -wd.x);
    vec2  w    = q - vec2(0.13, 0.095 * side);
    float u    = dot(w, wd);
    float v    = dot(w, po);
    float t    = u / 0.64;
    if (t < -0.1 || t > 1.1)
      continue;
    float wv  = 0.17 * sqrt(clamp(t, 0.0, 1.0)) * sqrt(clamp(1.0 - t * t * t, 0.0, 1.0));
    float d   = max(v > 0.0 ? v - 0.8 * wv : -v - 1.15 * wv, max(-t, t - 1.0) * 0.64);
    float mem = edge(d, aa) * (1.0 - 0.6 * lift);
    if (mem <= 0.0)
      continue;
    float vn = thin(abs(v - 0.8 * wv), 0.011, aa);
    vn = max(vn, thin(abs(v - 0.38 * wv), 0.0045, aa));
    vn = max(vn, thin(abs(v + 0.05 * wv), 0.0045, aa));
    vn = max(vn, thin(abs(v + 0.52 * wv), 0.0045, aa));
    vn = max(vn, thin(abs(u - 0.27), 0.004, aa) * step(-0.05 * wv, v) * step(v, 0.38 * wv));
    vn = max(vn, thin(abs(u - 0.38), 0.004, aa) * step(-0.52 * wv, v) * step(v, -0.05 * wv));
    vn *= smoothstep(0.0, 0.08, t);
    put(vec3(0.05, 0.05, 0.055), 0.17 * mem);
    put(vec3(0.04, 0.03, 0.02), 0.75 * vn * mem);
    vec3  wn   = normalize(vec3(po * (v / max(wv, 1e-3)) * 0.3 + wd * (t - 0.5) * 0.2, 1.0));
    float shn  = pow(max(dot(wn, gHalf), 0.0), 30.0);
    vec3  irid = 0.5 + 0.5 * cos(6.2832 * (t * 1.3 + v * 5.0 + vec3(0.0, 0.33, 0.67)));
    glow((0.03 + 0.6 * shn) * (0.4 + 0.6 * irid) * room() * mem);
  }
}

// A roach from above, as the fly: flat, glossy and brown, the pronotum a
// shield over its head with a pale rim the picture shows through, the wings
// over its back the right under the left, spined legs, two feelers longer
// than it is, and two cerci at its tail.
void roach (vec2 q, float px) {
  float aa = px;

  // Its shadow: it is flat to the glass, so the shadow is close under it.
  vec2  sp = q - gShadow * 0.12;
  float sb = ell(sp - vec2(-0.02, 0.0), vec2(0.52, 0.215));
  float sl = 9.0;
  for (int i = 0; i < 6; i++) {
    vec2 hp = uBugHip[i].xy + gShadow * 0.1;
    vec2 kn = uBugKnee[i].xy + gShadow * 0.18;
    vec2 an = uBugKnee[i].zw + gShadow * 0.03;
    sl = min(sl, min(seg(q, hp, kn).x - 0.03, min(seg(q, kn, an).x - 0.02, seg(q, an, uBugHip[i].zw).x - 0.012)));
    vec2 fq = q - gShadow * 0.15;
    sl = min(sl, min(seg(fq, uBugFeel[i].xy, uBugFeel[i + 1].xy).x, seg(fq, uBugFeel[i].zw, uBugFeel[i + 1].zw).x) - 0.008);
  }
  float sw = aa + 0.035;
  put(vec3(0.0), max(edge(sb, sw) * 0.42, edge(sl, sw) * 0.28));

  // Legs: amber, thin enough to glow with the picture, the shins toothed with spines.
  float lc = 0.0;
  for (int i = 0; i < 6; i++) {
    vec2  f  = seg(q, uBugHip[i].xy, uBugKnee[i].xy);
    vec2  t  = seg(q, uBugKnee[i].xy, uBugKnee[i].zw);
    vec2  r  = seg(q, uBugKnee[i].zw, uBugHip[i].zw);
    float sn = 0.026 * pow(max(1.0 - fract(t.y * 6.0 + 0.3), 0.0), 6.0);
    lc = max(lc, max(thin(f.x, 0.042 - 0.014 * f.y, aa), max(thin(t.x, 0.02 + sn, aa), thin(r.x, 0.012 - 0.004 * r.y, aa))));
  }
  vec3 leg = vec3(0.3, 0.16, 0.07);
  put(lit(leg, vec3(0.0, 0.0, 1.0), 0.4, 16.0) + behind() * vec3(0.55, 0.3, 0.12) * 0.5, lc);

  // The feelers, from under the front of the shield, and the cerci.
  float fe = 0.0;
  for (int i = 0; i < 6; i++) {
    float w = 0.013 - 0.0013 * float(i);
    fe = max(fe, thin(min(seg(q, uBugFeel[i].xy, uBugFeel[i + 1].xy).x, seg(q, uBugFeel[i].zw, uBugFeel[i + 1].zw).x), w, aa));
  }
  for (int k = 0; k < 2; k++) {
    float side = k == 0 ? 1.0 : -1.0;
    vec2  c    = seg(q, vec2(-0.47, 0.045 * side), vec2(-0.6, 0.1 * side));
    fe = max(fe, thin(c.x, 0.02 - 0.012 * c.y, aa));
  }
  put(lit(vec3(0.16, 0.08, 0.035), vec3(0.0, 0.0, 1.0), 0.3, 16.0) + behind() * vec3(0.3, 0.15, 0.05) * 0.4, fe);

  // Its body is one flat oval. The wings over its back: reddish brown, finely
  // veined along their length, the seam where the left lies over the right,
  // a margin thin enough to see through; a hard gloss and a broad sheen.
  vec2  wq = q - vec2(-0.02, 0.0);
  vec2  wr = vec2(0.52, 0.215);
  float dw = ell(wq, wr);
  if (dw < aa) {
    vec3  n    = normalize(dome(wq, wr) * vec3(0.7, 0.7, 1.0));
    float seam = q.y + 0.018 + 0.04 * smoothstep(0.1, -0.5, q.x);
    vec3  base = vec3(0.29, 0.115, 0.04) * (0.92 + 0.08 * sin(q.y * 60.0 + q.x * 6.0));
    base *= 1.0 - 0.45 * thin(abs(seam), 0.006, aa);
    float mar  = smoothstep(-0.035, -0.005, dw);
    base = mix(base, vec3(0.48, 0.27, 0.1), 0.5 * mar);
    vec3 col = lit(base, n, 0.95, 46.0) + 0.15 * pow(max(dot(n, gHalf), 0.0), 6.0) * room();
    put(col + behind() * vec3(0.7, 0.4, 0.15) * 0.45 * mar, edge(dw, aa));
  }

  // The pronotum, the front of the oval: a shield over its head, its back
  // edge nearly straight across the wings; dark at its disc with two darker
  // bands, its rim round the front and the sides pale and thin.
  float back = q.x - 0.13 + 0.7 * q.y * q.y;
  float dp   = max(dw, -back);
  if (dp < aa) {
    vec3  n    = normalize(dome(q - vec2(0.3, 0.0), vec2(0.21, 0.215)) * vec3(0.5, 0.5, 1.0));
    float mar  = smoothstep(-0.045, -0.02, dw) * smoothstep(0.1, 0.2, q.x);
    vec3  base = mix(vec3(0.2, 0.08, 0.03), vec3(0.46, 0.32, 0.15), 0.8 * mar);
    base *= 1.0 - 0.35 * (1.0 - smoothstep(0.015, 0.04, abs(abs(q.y) - 0.055))) * (1.0 - mar);
    base *= 0.65 + 0.35 * smoothstep(0.0, 0.03, back);
    vec3 col = lit(base, n, 0.9, 50.0) + 0.12 * pow(max(dot(n, gHalf), 0.0), 6.0) * room();
    put(col + behind() * vec3(0.8, 0.5, 0.2) * 0.55 * mar, edge(dp, aa));
  }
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

// A maggot on the glass: pale, wet and a little clear, the dark of its gut
// showing through, ringed in eleven segments that bunch where the wave of its
// crawl is passing, a blunt tail with its two dark spiracles and a pointed
// head with the black of its mouth hooks inside the point. g0 is its tail and
// head (heights), g1 its radius, how far its head is swung aside, where the
// wave is along it (0 tail, 1 head) and its own number; g2 where its wet trail
// starts, how wet that is, and how hard the wave squeezes.
void grub (vec4 g0, vec4 g1, vec4 g2) {
  vec2  ta  = g0.xy;
  vec2  ax  = g0.zw - ta;
  float L   = max(length(ax), 1e-4);
  vec2  dir = ax / L;
  vec2  pp  = vec2(-dir.y, dir.x);
  float R   = g1.x;

  // The wet line it leaves behind it, drying from where it came onto the glass.
  if (g2.z > 0.003) {
    vec2  tr = seg(gUv, g2.xy, ta);
    float wt = g2.z * exp(-(1.0 - tr.y) * length(ta - g2.xy) / 0.22);
    float x  = tr.x / (0.75 * R);
    if (x < 1.2 && wt > 0.003) {
      float film = 1.0 - smoothstep(0.85, 1.05, x);
      glow(vec3(wt * film * (0.015 + 0.22 * pow(max(1.0 - abs(x - 0.35) * 3.0, 0.0), 2.0)) * room()));
    }
  }

  vec2  rel = gUv - ta;
  float lu  = dot(rel, dir);
  float s   = lu / L;
  float lv  = dot(rel, pp) - g1.y * s * s;
  float bd  = 2.0 * R;
  if (lu < -bd || lu > L + bd || abs(lv) > bd)
    return;

  // Its shadow, close under it.
  float dsh = seg(gUv - vec2(0.35, -0.46) * R * 0.7, ta + dir * R * 0.5, g0.zw - dir * R * 0.8).x - 0.85 * R;
  put(vec3(0.0), 0.28 * (1.0 - smoothstep(-0.6 * R, 0.7 * R, dsh)));

  // Its outline: a blunt tail, as wide as it is for half its length, tapering
  // to the point of its head; fatter where the wave squeezes it, nipped a
  // little at each crease.
  float sc  = clamp(s, 0.0, 1.0);
  float ta0 = clamp(sc / 0.1, 0.0, 1.0);
  float hd0 = clamp((1.0 - sc) / 0.04, 0.0, 1.0);
  float r   = R * sqrt(ta0 * (2.0 - ta0)) * sqrt(hd0 * (2.0 - hd0)) * (1.0 - 0.7 * pow(max(smoothstep(0.5, 1.0, sc), 0.0), 1.4));
  float wx  = (sc - g1.z) / 0.14;
  r *= 1.0 + 0.16 * g2.w * exp(-wx * wx);
  float sg  = 11.0 * (sc + g2.w * 0.06 * wx / (1.0 + abs(wx)));
  float f   = fract(sg);
  float cw  = clamp(1.2 * gPx * 11.0 / L, 0.04, 0.25);
  float cr  = 1.0 - smoothstep(0.0, cw, min(f, 1.0 - f));
  r *= 1.0 - 0.035 * cr;
  float d   = (s < 0.0 || s > 1.0) ? length(vec2(s < 0.0 ? lu : lu - L, lv)) : abs(lv) - r;
  float cov = clamp(0.5 - d / gPx, 0.0, 1.0);
  if (cov <= 0.0)
    return;

  float w = clamp(lv / max(r, 1e-5), -1.0, 1.0);
  float h = sqrt(1.0 - w * w);
  vec3  n = normalize(vec3(pp * w + dir * (0.1 * sin(6.2832 * f) * (1.0 - cr) - 0.9 * (1.0 - ta0) + 0.9 * (1.0 - hd0)), h + 0.15));

  vec3 skin = mix(vec3(0.92, 0.85, 0.68), vec3(0.97, 0.93, 0.82), fract(g1.w * 0.618));
  // The gut, dark through the skin, wandering down its middle.
  float gl = (lv - 0.2 * r * sin(sc * 7.0 + g1.w * 6.0)) / max(r, 1e-5);
  skin = mix(skin, vec3(0.42, 0.36, 0.28), 0.45 * exp(-gl * gl / 0.09) * smoothstep(0.08, 0.3, sc) * smoothstep(0.92, 0.7, sc));
  skin *= 1.0 - 0.12 * cr;
  // The mouth hooks inside the point, and the two spiracles on the tail's face.
  float hook = (1.0 - smoothstep(0.1, 0.25, abs(lv) / max(r, 1e-5))) * smoothstep(0.85, 0.9, sc) * (1.0 - smoothstep(0.96, 0.995, sc));
  skin = mix(skin, vec3(0.03, 0.025, 0.02), 0.8 * hook);
  float spi = 1.0 - smoothstep(0.1 * R - gPx, 0.1 * R + gPx, length(vec2(lu - 0.05 * L, abs(lv) - 0.28 * R)));
  skin = mix(skin, vec3(0.25, 0.13, 0.06), 0.85 * spi);

  float rm  = room();
  float dif = max(dot(n, SUN), 0.0);
  vec3  col = skin * (0.3 + 0.7 * dif) * (0.45 + 0.9 * rm);
  // The picture comes through it, most where it is thinnest.
  col += skin * behind() * (0.25 + 0.5 * (1.0 - h));
  // Wet: a hard small gloss and a soft one.
  col += (1.1 * pow(max(dot(n, HALF), 0.0), 70.0) + 0.12 * pow(max(dot(n, HALF), 0.0), 10.0)) * (0.3 + rm);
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
// is discarded. Near a grub: a capsule for its shadow and one profile; near
// the insect, inside a circle of its legs' reach: eighteen segments for its
// shadow and eighteen for its legs, four ellipses and two wings, and twelve
// segments more for a roach's feelers. The room's nine taps of the picture and
// the one behind the pixel are taken once, and only where something is drawn.
