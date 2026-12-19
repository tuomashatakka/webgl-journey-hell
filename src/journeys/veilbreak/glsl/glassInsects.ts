// The two insects that walk on the glass, drawn by the lens pass (lens.ts)
// with what glass.ts gives it: a housefly and a roach, from above, in their own
// body lengths (x to the head, y to the left).
//
// Each body is a height off the glass (flyHeight, roachHeight): domes joined
// where the animal is joined, so its normal is the height's own slope and one
// light falls across the whole of it, into the creases between its parts and
// over the step of one plate on the next. What it is made of is drawn on
// that, and what is finer than a pixel where it is seen goes to its mean.

export const glassInsectsGlsl = /* glsl */`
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
  put(vec3(0.07, 0.065, 0.055) * (0.3 + rm) * 0.4, 0.24 * mem);
  put(vec3(0.045, 0.032, 0.02) * (0.4 + rm) * 0.3, 0.9 * vn_ * mem);
  vec3  wn   = normalize(vec3(po * (0.22 * s + 0.16 * sin(s * 6.5 + 2.0 * t)) + wd * (t - 0.55) * 0.25, 1.0));
  float shn  = pow(max(dot(wn, gHalf), 0.0), 26.0);
  float film = 1.3 * t + 0.42 * s + 0.35 * vn(vec2(u, v) * 9.0 + side * 7.0);
  vec3  irid = 0.5 + 0.5 * cos(6.2832 * (film + vec3(0.0, 0.33, 0.67)));
  glow((0.012 + 0.3 * shn) * mix(vec3(0.8, 0.85, 0.9), irid, 0.6) * rm * mem * (1.0 - 0.5 * vn_));

  // The calypter, a pale scale over the wing's root.
  vec2  cq = vec2(dot(w, wd) - 0.085, dot(w, po) + 0.03);
  float cd = ell(cq, vec2(0.046, 0.026));
  if (cd < aa && lift < 0.5) {
    vec3 cn = normalize(vec3(wd * cq.x * 4.0 + po * cq.y * 9.0, 1.0));
    put(lit(vec3(0.5, 0.48, 0.4), cn, 0.3, 12.0) + behind() * vec3(0.45, 0.42, 0.33), 0.5 * edge(cd, aa) * smoothstep(-0.03, 0.0, -cd - 0.03 + 0.03) * (1.0 - 2.0 * lift));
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
  vec3  col = lit(base, n, 1.5, 70.0) * ao + 0.03 * pow(max(dot(n, gHalf), 0.0), 5.0) * rm;
  put(col + behind() * thru * 0.6 * clear, edge(d, aa));
}
`

// perf: only inside the circle of the insect's reach (glass.ts's bug): eighteen
// segments for its shadow and eighteen lengths of leg, each shin with its
// spines (and twelve segments more for a roach's feelers); on its body, its
// height three times (five domes for a fly, three for a roach) for the normal,
// one noise, and up to twelve hairs (a fly's thorax); and a fly's two wings,
// ten veins each and one noise.
