// What swims over the city, and is not there for long.
//
// Whales, in the air under the veil: huge, slow, dark against the dusk, a few
// seconds each. The shader is stateless, so a whale is a function of the clock
// alone. There are three tracks; each cuts the clock into slots of its own
// length, a hash of the slot says whether a whale is in it, when, how long it
// stays, where it hangs and which way it heads, and the camera's own place only
// anchors it (a whale is metres ahead of whoever is looking, and moves on top of
// that). It is not in the map: a short trace of its own against its own small
// field, inside a bounding sphere, laid over what the march and the far field
// found wherever it is nearer.
//
// It arrives and leaves by a glitch, not a fade: horizontal slices of it slid
// sideways, blocks of it gone by a hash that sweeps, cyan and magenta copies
// beside it, colour crushed to a few steps, and the whole of it on and off at
// 24 Hz. Between those it is solid.
//
// Its hide is a whale's, and lit as the city is (surface.ts): near black on
// the back and pale under, mottled and raked with old scars, grooved along
// the throat and crusted on the head, the chin and the knobbed edges of its
// fins; the sky in its sheen, a tear's light on it only where one comes down,
// the strips' from below, and the air between it and the eye.
//
// And it is not a whale. It has six eyes, three a side in a row over the line
// of its mouth, lit violet and the middle one of each three cyan, and seen
// from a long way off; its maw opens on a hinge under them, and there are
// fangs in it; arms hang from its belly and trail, longer every lap. Most
// drift and look, and now and then gape. Some come for the walk, more with the
// rot: out of the distance and down at it, head on, or sweeping low across in
// front of it and turning to it as they pass, the maw opening as they come;
// and a breath before they are there they are gone, by the glitch.

export const whaleGlsl = /* glsl */`
  // --- the tracks ----------------------------------------------------------------

  // The slot of a track, seconds: 3600 divides each of them, so the wrap of
  // the clock is not a seam.
  float whalePeriod (float k) {
    return k < 0.5 ? 30.0 : k < 1.5 ? 36.0 : 45.0;
  }

  // How likely a slot of a track is to have one in it. The first lap has one
  // track, about one whale in thirty-five seconds; the others join as the rot
  // comes on, and the more the picture is lost the more there are.
  float whaleChance (float k) {
    float r = uRot.x;
    float c = k < 0.5 ? mix(0.85, 1.0, r)
            : k < 1.5 ? 0.9 * smoothstep(0.3, 0.65, r)
            :           0.9 * smoothstep(0.5, 0.9, r);
    return k < 0.5 ? c : max(c, 0.9 * uLost);
  }

  // The j-th random number of a slot of a track.
  float whaleHash (float e, float k, float j) {
    return hash21(vec2(e + 211.0 * k, j * 13.7 + 5.3));
  }

  // The one whale being drawn: where it is, how it is turned, how big, how far
  // into its swim. Set by whaleLife, read by the field and the trace.
  vec3  gWc;
  vec3  gWr;
  vec3  gWu;
  vec3  gWf;
  float gWs;
  float gWt;
  float gWseed;
  // How far its maw is open (radians), how long its arms are (in its own
  // units), how bright its eyes; and, set by whaleMap, what of it the point
  // last asked was nearest: 0 its hide, 1 an arm, 2 the inside of its maw, 3
  // a fang, 4 a fin or the flukes.
  float gWgape;
  float gWarm;
  float gWeye;
  float gWpart;

  // A track's whale at this instant: 0 when there is none, else how far
  // through the glitch it is, 1 at the very start of its arrival and the very
  // end of its leaving, 0 through the swim, with 1 added so that 0 is none:
  // the caller subtracts it. Sets the globals above.
  float whaleLife (float k, vec3 ro) {
    float P   = whalePeriod(k);
    float e   = floor(gT / P);
    if (whaleHash(e, k, 0.0) > whaleChance(k)) return 0.0;

    // Some come for the walk, more of them with the rot; the rest drift.
    float come = step(whaleHash(e, k, 14.0), mix(0.12, 0.5, uRot.x));
    float swim = come > 0.5 ? 4.5 + 2.0 * whaleHash(e, k, 2.0) : 6.0 + 6.0 * whaleHash(e, k, 2.0);
    float tot  = swim + 1.0;
    float tl   = gT - e * P - (0.5 + whaleHash(e, k, 1.0) * (P - tot - 1.0));
    if (tl < 0.0 || tl > tot) return 0.0;

    float ph   = whaleHash(e, k, 10.0) * 6.0;
    float pit  = 0.14 * sin(tl * 0.45 + ph) + 0.05;
    float roll = 0.2 * sin(tl * 0.33 + ph * 1.7);
    vec3  f;
    if (come > 0.5) {
      // It comes: from a, ahead and high, to b, low in front of the walk,
      // gathering speed, and turned to the walk as it comes. Head on it is out
      // of the distance and down; else it sweeps across from one side.
      float u    = sat(tl / tot);
      float sx   = whaleHash(e, k, 7.0) < 0.5 ? -1.0 : 1.0;
      float head = step(whaleHash(e, k, 15.0), 0.5);
      vec3  a    = mix(vec3(sx * 55.0, 20.0 + 8.0 * whaleHash(e, k, 4.0), 60.0 + 12.0 * whaleHash(e, k, 3.0)),
                       vec3(sx * (4.0 + 16.0 * whaleHash(e, k, 5.0)), 30.0 + 8.0 * whaleHash(e, k, 4.0), 105.0 + 15.0 * whaleHash(e, k, 3.0)), head);
      vec3  b    = mix(vec3(-sx * 14.0, 8.0 + 3.0 * whaleHash(e, k, 5.0), 32.0), vec3(sx * 2.0, 7.5, 26.0), head);
      gWc    = vec3(0.0, 0.0, ro.z) + mix(a, b, u * (0.6 + 0.4 * u));
      f      = normalize(mix(normalize(b - a), normalize(ro - gWc), mix(0.45 * u, 0.6, head)));
      roll  *= 0.5;
      gWgape = 0.62 * smoothstep(0.25, 0.75, u);
    }
    else {
      // Where it hangs: ahead of the eye, under the veil and over the roofs,
      // and across the route or along beside it. Turned: its heading, a slow
      // pitch and a roll that leans into the way it goes.
      float ahead = 55.0 + 75.0 * whaleHash(e, k, 3.0);
      float high  = clamp(ahead * (0.2 + 0.32 * whaleHash(e, k, 4.0)), 28.0, 76.0) + 3.0 * sin(tl * 0.35 + 6.0 * whaleHash(e, k, 11.0));
      float side  = whaleHash(e, k, 7.0) < 0.5 ? -1.0 : 1.0;
      float along = step(whaleHash(e, k, 6.0), 0.3);
      float x0    = mix((whaleHash(e, k, 5.0) - 0.5) * 70.0, side * (16.0 + 22.0 * whaleHash(e, k, 5.0)), along);
      float yaw   = mix(side * (1.57 + 0.9 * (whaleHash(e, k, 8.0) - 0.5)), (side < 0.0 ? 0.0 : PI) + 0.3 * (whaleHash(e, k, 8.0) - 0.5), along);
      float speed = 2.5 + 2.5 * whaleHash(e, k, 9.0);
      vec3  hd    = vec3(sin(yaw), 0.0, cos(yaw));
      gWc    = vec3(x0, high, ro.z + ahead) + hd * speed * (tl - 0.5 * tot);
      f      = vec3(sin(yaw) * cos(pit), sin(pit), cos(yaw) * cos(pit));
      // Now and then it opens its maw, and wider as the rot comes on.
      gWgape = (0.12 + 0.4 * uRot.x) * smoothstep(0.6, 1.0, sin(tl * 0.55 + ph));
    }
    vec3 r0 = normalize(cross(vec3(0.0, 1.0, 0.0), f));
    vec3 u0 = cross(f, r0);
    gWf    = f;
    gWr    = r0 * cos(roll) + u0 * sin(roll);
    gWu    = cross(f, gWr);
    gWs    = (22.0 + 18.0 * whaleHash(e, k, 12.0)) / 30.0;
    gWt    = tl + 40.0 * whaleHash(e, k, 13.0);
    gWseed = e + 97.0 * k;
    gWarm  = mix(3.0, 11.0, uRot.x) * (0.85 + 0.3 * whaleHash(e, k, 16.0));
    gWeye  = (0.3 + 0.7 * come) * (0.5 + 0.8 * uRot.x);

    // How much of the glitch is on: in over the first half second, out over the last.
    return 1.0 + max(1.0 - tl * 2.0, 0.0) + max(tl - (tot - 0.5), 0.0) * 2.0;
  }

  // --- the body ------------------------------------------------------------------

  // The line of its mouth, in its own frame: a hinge under the eyes, and the
  // way to its lip from there (rising 0.12 to the metre), and the way up off it.
  const vec2 HINGE   = vec2(6.5, -1.1);
  const vec2 MOUTH   = vec2(0.99287, 0.11914);
  const vec2 MOUTH_N = vec2(-0.11914, 0.99287);

  // Its eyes, on the hide over the line of the mouth: one side of them (x
  // mirrors), the hindmost first.
  const vec3 EYE0 = vec3(3.45, 0.45, 8.6);
  const vec3 EYE1 = vec3(3.30, 0.15, 10.2);
  const vec3 EYE2 = vec3(3.13, -0.1, 11.6);

  // Fusiform: a radius along the length, the stock thin, the girth a third of
  // the way back, the head blunt; and the lower jaw, heavy and a little
  // forward of the upper. Before the maw opens or anything is added to it.
  float whaleHull (vec3 p) {
    float t  = clamp((p.z + 15.0) / 30.0, 0.0, 1.0);
    float r  = 0.45;
    r = mix(r, 1.0, smoothstep(0.0, 0.22, t));
    r = mix(r, 2.7, smoothstep(0.22, 0.46, t));
    r = mix(r, 3.7, smoothstep(0.46, 0.62, t));
    r = mix(r, 3.3, smoothstep(0.72, 0.86, t));
    r = mix(r, 2.5, smoothstep(0.86, 0.95, t));
    float nz   = sat((t - 0.93) / 0.07);
    r *= sqrt(1.0 - nz * nz);
    // Round through the girth, but the stock is narrow and deep (a keel to
    // the flukes) and the head flat on top, broad as a spade seen from above.
    float stock = 1.0 - smoothstep(0.12, 0.4, t);
    float spade = smoothstep(0.72, 0.95, t) * step(-0.15, p.y);
    float body  = (length(vec2(p.x * (1.0 + 0.4 * stock), (p.y + 0.15) * (1.12 - 0.2 * stock) * (1.0 + 0.3 * spade))) - r) * 0.6;
    float jaw  = sdEllipsoid(p - vec3(0.0, -1.35, 10.2), vec3(2.6, 1.5, 4.8));
    return smin(body, jaw, 0.6);
  }

  // The fangs along a jaw, in the frame of its face: x across, s from the
  // hinge along the mouth's line, dn off the face into the mouth. The rim of
  // the mouth on its line is a superellipse 3.5 across to a side and 8.65
  // along (power 2.5); twelve fangs a side stand 0.35 in from it, evenly by
  // the superellipse's own angle, 0.2 through at the root and 'len' long. The
  // nearest two are asked.
  float whaleFangs (float x, float s, float dn, float len) {
    vec2  uv = vec2(abs(x) / 3.15, max(s, 0.0) / 8.3);
    float th = atan(pow(max(uv.y, 0.0), 1.25), pow(max(uv.x, 0.0), 1.25));
    float w  = 1.5708 / 12.0;
    float i  = clamp(floor(th / w), 0.0, 11.0);
    float j  = clamp(i + (th > (i + 0.5) * w ? 1.0 : -1.0), 0.0, 11.0);
    float d  = 1e5;
    for (int n = 0; n < 2; n++) {
      float m  = n == 0 ? i : j;
      float a  = (m + 0.5) * w;
      vec2  c  = vec2(3.15 * pow(max(cos(a), 0.0), 0.8), 8.3 * pow(max(sin(a), 0.0), 0.8));
      float q  = length(vec2(abs(x) - c.x, s - c.y));
      // No two the same: some broken short, the long ones toward the front.
      float l  = len * (0.45 + 0.35 * sat(m / 6.0) + 0.5 * hash11(m * 7.3 + step(0.0, x) * 31.0 + len * 5.0 + gWseed));
      d = min(d, max((q + 0.2 / l * dn - 0.2) * l / length(vec2(l, 0.2)), -dn));
    }
    return d;
  }

  // What hangs from its belly: five arms, gWarm long or near it, from three
  // places down the belly, hanging and trailing back from where it is going
  // and swaying, thinning to a point. A point is on one by how far it is
  // under the arm's root. The slope of the trail and the sway is under 0.95,
  // so 0.7 of the distance is short of true.
  float whaleArms (vec3 p) {
    if (p.y > -1.2) return p.y + 1.3;
    // A box round all they can reach stands in for them from outside it.
    float lm  = 1.28 * gWarm;
    float box = sdBox(p - vec3(0.0, -0.5 * (4.7 + lm), 0.5 * (2.0 - 0.45 * lm)), vec3(2.0 + 0.18 * lm, 0.5 * (2.1 + lm), 0.5 * (6.8 + 0.65 * lm)));
    if (box > 0.3) return box;
    float d = 1e5;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      vec3  R  = i < 2 ? vec3(i == 0 ? 1.4 : -1.4, -3.0, 4.0)
               : i < 4 ? vec3(i == 2 ? 1.6 : -1.6, -1.7, -2.0)
               :         vec3(0.0, -2.6, 0.8);
      float L  = gWarm * (0.8 + 0.12 * fi);
      float s  = clamp(R.y - p.y, 0.0, L);
      float h  = s / L;
      vec2  c  = R.xz + vec2(0.18 * L * h * h * sin(gWt * 1.2 + fi * 1.7 + s * 0.15),
                             -0.45 * s + 0.1 * L * h * h * cos(gWt * 0.9 + fi * 2.3 + s * 0.15));
      float dy = p.y - clamp(p.y, R.y - L, R.y);
      d = min(d, (length(vec2(length(p.xz - c), dy)) - mix(0.38, 0.05, h)) * 0.7);
    }
    return d;
  }

  // The swim: a slow wave down the body, none in the head and a long swing in
  // the tail. How far it lifts the body at z (x), and its slope there (y).
  vec2 whaleWave (float z) {
    float kz    = sat((2.0 - z) / 17.0);
    float amp   = 0.15 + 2.2 * kz * kz;
    float phase = z * 0.2 - gWt * 1.6;
    return amp * vec2(sin(phase), 0.2 * cos(phase));
  }

  // The whale in its own frame, thirty units long: nose at +z, back up, the
  // swim along the body and tail. A distance, a little short of true. The
  // maw: in front of the hinge, what is under the mouth's line is the lower
  // jaw, and it is turned down about the hinge by gWgape (both halves are
  // asked only while it is open), with the fangs of each jaw on its face.
  float whaleMap (vec3 p) {
    vec2  wave  = whaleWave(p.z);
    float slope = wave.y;
    p.y -= wave.x;

    float d = whaleHull(p);
    gWpart  = 0.0;
    if (gWgape > 0.01) {
      vec2  hz = vec2(p.z, p.y) - HINGE;
      float up = dot(hz, MOUTH_N);
      float cu = min(hz.x, -up);
      float g  = gWgape;
      vec2  hr = vec2(hz.x * cos(g) - hz.y * sin(g), hz.x * sin(g) + hz.y * cos(g));
      vec3  pr = vec3(p.x, hr.y + HINGE.y, hr.x + HINGE.x);
      float ur = dot(hr, MOUTH_N);
      float cl = max(ur, -hr.x);
      float hu = max(d, cu);
      float hl = max(whaleHull(pr), cl);
      d = min(hu, hl);
      gWpart = (hu < hl ? cu > d - 0.01 : cl > d - 0.01) ? 2.0 : 0.0;
      // The fangs, only near the faces of the open maw.
      if (hz.x > -0.3 && hz.x < 9.2 && abs(p.x) < 3.6 && (abs(up) < 1.4 || abs(ur) < 1.4)) {
        float len = 0.55 + 0.5 * smoothstep(0.1, 0.5, g);
        float fu  = whaleFangs(p.x, dot(hz, MOUTH), -up, len);
        float fl  = whaleFangs(p.x, dot(hr, MOUTH), ur, 0.8 * len);
        float fg  = min(fu, fl);
        if (fg < d) { d = fg; gWpart = 3.0; }
      }
    }

    // What hangs from its belly.
    if (gWarm > 0.5) {
      float arms = whaleArms(p);
      if (arms < d) gWpart = 1.0;
      d = smin(d, arms, 0.4);
    }

    // The long pectoral fins, swept back and down, stroking.
    vec3 q = vec3(abs(p.x), p.y, p.z) - vec3(2.9, -2.2, 6.0);
    q.xy = rot(-0.5 - 0.3 * sin(gWt * 1.6 + 1.0)) * q.xy;
    q.xz = rot(0.6) * q.xz;
    // Knobbed along the leading edge, as a humpback's are.
    float fins = sdEllipsoid(q - vec3(5.0, 0.0, 0.0), vec3(5.2, 0.28, 1.6)) - 0.07 * smoothstep(0.2, 1.3, q.z) * (0.5 + 0.5 * sin(q.x * 3.4));

    // The small dorsal fin, leaning back.
    vec3 s = p - vec3(0.0, 3.3, -5.0);
    s.yz = rot(0.55) * s.yz;
    fins = min(fins, sdEllipsoid(s, vec3(0.22, 1.25, 1.3)));

    // The flukes: two broad plates off the stock, horizontal, tipped by the swing of the tail.
    vec3 f = p - vec3(0.0, 0.0, -15.6);
    f.yz = rot(slope) * f.yz;
    f.x  = abs(f.x);
    f.xz = rot(-0.6) * (f.xz - vec2(3.2, 0.0));
    fins = min(fins, sdEllipsoid(f, vec3(3.8, 0.24, 1.5)));
    if (fins < d) gWpart = 4.0;
    return smin(d, fins, 0.5);
  }

  vec3 whaleNormal (vec3 p, float t) {
    vec2 e = vec2(0.05 + 0.002 * t, -0.05 - 0.002 * t);
    return normalize(e.xyy * whaleMap(p + e.xyy) + e.yyx * whaleMap(p + e.yyx) + e.yxy * whaleMap(p + e.yxy) + e.xxx * whaleMap(p + e.xxx));
  }

  // --- what it looks like ----------------------------------------------------------

  // One eye, mirrored to the side x is on: where it is in the frame the hide is drawn in.
  vec3 whaleEye (vec3 e, float side) {
    return vec3(side * e.x, e.y + 0.15 * sin(e.z * 0.2 - gWt * 1.6), e.z);
  }

  // The light of the eyes along a ray in the whale's frame, before what it
  // hits at tHit: a small hot core and a wide halo round each, for the eyes
  // on the side of it that faces the ray, so they are seen from a long way
  // off. Violet, and the middle one of each three cyan; they swell and ebb.
  vec3 whaleGlare (vec3 oL, vec3 dL, float tHit) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float side = i < 3 ? 1.0 : -1.0;
      int   m    = i < 3 ? i : i - 3;
      vec3  E    = whaleEye(m == 0 ? EYE0 : m == 1 ? EYE1 : EYE2, side);
      float tc   = dot(E - oL, dL);
      if (tc < 0.0 || tc > tHit + 0.4) continue;
      float face = sat(dot(normalize(vec3(side * 0.95, 0.25, 0.2)), -dL) * 3.0 + 0.2);
      float dd   = length(oL + dL * tc - E);
      vec3  hue  = m == 1 ? vec3(0.25, 0.9, 1.0) : vec3(0.85, 0.25, 1.0);
      float beat = 0.75 + 0.25 * sin(gT * 2.3 + float(i) * 1.9);
      sum += hue * face * beat * (exp(-dd * dd * 9.0) * 1.6 + exp(-dd * dd * 0.35) * 0.12);
    }
    return sum * gWeye;
  }

  // The whale along a ray, solid: its colour and whether it is there (a), and
  // how far off in metres. 'lim' is how far the nearest thing already seen is.
  // 'glare' is the light of its eyes along the ray, whether it hits or not.
  vec4 whaleLook (vec3 ro, vec3 rd, float lim, out float dist, out vec3 glare) {
    dist  = 1e5;
    glare = vec3(0.0);
    vec3  o  = ro - gWc;
    vec3  oL = vec3(dot(o, gWr), dot(o, gWu), dot(o, gWf)) / gWs;
    vec3  dL = vec3(dot(rd, gWr), dot(rd, gWu), dot(rd, gWf));

    // The bounding sphere first: most of the screen pays for this and no more.
    float b = dot(oL, dL);
    float h = b * b - dot(oL, oL) + 19.0 * 19.0;
    if (h < 0.0) return vec4(0.0);
    float sh = sqrt(h);
    float t  = max(-b - sh, 0.0);
    if (-b + sh < 0.0 || t * gWs > lim) return vec4(0.0);

    float tEnd = -b + sh;
    bool  hit  = false;
    for (int i = 0; i < 30; i++) {
      float d = whaleMap(oL + dL * t);
      if (d < 0.025 + 0.0007 * t) { hit = true; break; }
      t += d;
      if (t > tEnd) break;
    }
    glare = whaleGlare(oL, dL, hit ? t : min(tEnd, lim / gWs));
    if (!hit || t * gWs > lim) return vec4(0.0);

    vec3  pL = oL + dL * t;
    vec3  nL = whaleNormal(pL, t);
    // What of it was hit: the normal's taps have asked round it, so it is asked once more.
    whaleMap(pL);
    float pt = gWpart;
    dist = t * gWs;
    // A pixel, in its own units, here: what is finer than that is let go.
    float px   = dist * gPx / gWs;
    float fine = 1.0 - smoothstep(0.12, 0.45, px);

    // Its hide, in the frame the swim is undone in, so what is on it rides
    // with it: near black on the back and pale under the throat and belly,
    // the line between them never clean; mottled, scarred in rakes, grooved
    // in pleats from the chin back along the throat, and crusted on the head,
    // the chin and the fins' edges. 'lean' is what all that does to the normal.
    vec3  bp   = vec3(pL.x, pL.y - whaleWave(pL.z).x, pL.z);
    float yc   = bp.y + 0.15;
    float rr   = max(length(vec2(bp.x, yc)), 1e-3);
    float ang  = atan(bp.x, -yc);
    float mott = fbm3(bp * 0.32 + gWseed);
    float spot = vnoise3(bp * 1.7 + 4.0);
    float ven  = 1.0 - smoothstep(0.8, 1.5, abs(ang) + 0.9 * (mott - 0.5) + 0.25 * (spot - 0.5));
    vec3  base = mix(vec3(0.03, 0.032, 0.038), vec3(0.36, 0.36, 0.38), ven) * (0.7 + 0.6 * mott);
    float pr   = 0.38 + 0.2 * spot;
    // Wrinkled, as old skin is, and finer than anything else on it.
    vec3  wq   = bp * vec3(2.6, 2.6, 0.9);
    float w0   = vnoise3(wq);
    vec3  lean = (vec3(vnoise3(wq + vec3(0.15, 0.0, 0.0)), vnoise3(wq + vec3(0.0, 0.15, 0.0)), w0) - w0) * vec3(1.2, 1.2, 0.0) * fine;

    // The pleats: grooves round the underside, from the chin to the navel.
    float zone = smoothstep(-3.5, 0.5, bp.z) * (1.0 - smoothstep(11.5, 13.5, bp.z)) * (1.0 - smoothstep(0.75, 1.2, abs(ang))) * step(pt, 0.5);
    float pw   = ang * 26.0 + 0.5 * sin(bp.z * 0.31);
    base *= 1.0 - 0.6 * zone * smoothstep(0.4, 1.0, cos(pw));
    lean += vec3(-yc, bp.x, 0.0) / rr * (0.5 * zone * fine * sin(pw));

    // The crust: barnacles in clusters, pale and rough, knuckled at their own small scale.
    float crust = smoothstep(0.55, 0.72, vnoise3(bp * 0.75 + 3.1 + gWseed)) * max(smoothstep(8.0, 12.0, bp.z) * (0.3 + 0.7 * smoothstep(-0.5, 0.6, abs(ang) - 1.9) + ven), step(3.5, pt) * 0.8);
    if (crust > 0.01) {
      vec3  cq  = bp * 5.0;
      float c0  = vnoise3(cq);
      vec3  cg  = vec3(vnoise3(cq + vec3(0.2, 0.0, 0.0)), vnoise3(cq + vec3(0.0, 0.2, 0.0)), vnoise3(cq + vec3(0.0, 0.0, 0.2))) - c0;
      float lip = smoothstep(0.35, 0.6, c0);
      base  = mix(base, vec3(0.5, 0.48, 0.44) * (0.45 + 0.6 * lip), crust * (0.4 + 0.6 * lip));
      pr    = mix(pr, 0.85, crust);
      lean += (cg - nL * dot(cg, nL)) * 2.5 * crust * fine;
    }

    // Rakes: old scars in sets of parallel lines, pale on the dark.
    float rs   = dot(bp.yz, vec2(0.8, 0.6)) + 1.6 * vnoise(bp.xz * 0.3 + gWseed);
    float rake = smoothstep(0.86, 0.97, sin(rs * 9.0)) * smoothstep(0.66, 0.8, vnoise3(bp * 0.28 + 7.7 + gWseed)) * (1.0 - ven);
    base = mix(base, vec3(0.24, 0.24, 0.26), 0.8 * rake * fine);

    // The line of the jaw, back from the nose.
    float mouth = 1.0 - smoothstep(0.0, 0.14, abs(pL.y + 0.55 + 0.12 * (11.0 - pL.z) - 0.25 * smoothstep(3.0, 0.0, abs(pL.x) - 1.6)));
    mouth *= step(2.0, pL.z) * smoothstep(0.0, 1.0, abs(pL.x) - 0.2);
    base *= 1.0 - 0.85 * mouth;

    vec3  hot  = vec3(0.0);
    float thin = 0.0;
    if (pt > 3.5) {
      // A fin or a fluke: pale under and mottled pale over the dark above, and thin enough to glow when a tear is behind it.
      base = mix(base, vec3(0.42, 0.42, 0.44) * (0.75 + 0.4 * mott), smoothstep(-0.2, 0.5, -nL.y + 0.8 * (spot - 0.5)) * (1.0 - 0.5 * crust));
      thin = 1.0;
    }
    else if (pt > 2.5) {
      // A fang: old ivory, browner toward its root, and wet.
      base = mix(vec3(0.3, 0.24, 0.16), vec3(0.72, 0.68, 0.58), spot) * (0.8 + 0.3 * mott);
      pr   = 0.25;
      thin = 0.4;
    }
    else if (pt > 1.5) {
      // The inside of the maw: dark flesh, wet, ridged across, and a light
      // from down the throat that is stronger the deeper.
      float deep = 1.0 - smoothstep(0.0, 8.5, pL.z - HINGE.x);
      base  = vec3(0.1, 0.02, 0.028) * (0.55 + 0.7 * mott);
      pr    = 0.2;
      lean += vec3(0.0, 0.0, 0.35 * cos(pL.z * 5.0 + 2.0 * mott) * fine);
      hot   = vec3(0.5, 0.03, 0.12) * (0.005 + 0.22 * deep * deep * deep) * (0.4 + 0.6 * gWeye) * (0.85 + 0.15 * sin(gT * 3.1));
    }
    else if (pt > 0.5) {
      // An arm: the hide gone dark and slick, and a faint violet in the last of it.
      float tip = smoothstep(-6.0, -12.0, pL.y);
      base = vec3(0.04, 0.042, 0.06) * (0.7 + 0.5 * mott);
      pr   = 0.22;
      hot  = vec3(0.5, 0.2, 1.0) * 0.1 * tip * gWeye;
    }
    // Its eyes, where the ray met the hide on them: glassy, and lit from within.
    for (int i = 0; i < 3; i++) {
      vec3  E  = whaleEye(i == 0 ? EYE0 : i == 1 ? EYE1 : EYE2, pL.x < 0.0 ? -1.0 : 1.0);
      float ed = length(pL - E);
      vec3  hu = i == 1 ? vec3(0.25, 0.9, 1.0) : vec3(0.85, 0.25, 1.0);
      float ir = 1.0 - smoothstep(0.28, 0.42, ed);
      base = mix(base, vec3(0.01), ir);
      pr   = mix(pr, 0.06, ir);
      hot += hu * ir * (0.4 + 1.6 * smoothstep(0.22, 0.0, ed)) * gWeye * 2.0;
    }

    // How much of the air reaches into its folds: one tap out along the normal.
    float ao = sat(0.3 + 0.7 * whaleMap(pL + nL * 1.4) / 1.4);
    nL = normalize(nL - lean);
    vec3  n   = gWr * nL.x + gWu * nL.y + gWf * nL.z;
    vec3  v   = -rd;
    vec3  pw3 = ro + rd * dist;
    float a   = pr * pr;
    float ndv = max(dot(n, v), 1e-3);
    float fe  = envBrdf(pr, ndv);
    float so  = specOcc(ndv, ao, pr);

    // Lit as the city is: by the air, more from above, and the veil's own
    // glow; by a tear only where its light comes down (leak), and then hard;
    // from below by the route's strips, as much as how near it is to them.
    float up  = 0.5 + 0.5 * n.y;
    vec3  sun = uSun * leak(pw3);
    vec3  amb = uAir.rgb * (0.3 + 1.6 * up) + uSun * 0.01 * up + vec3(0.3, 0.22, 0.55) * uPulse.y * up;
    amb += stripHue(chapterAt(gCamZ)) * 0.1 * sat(-n.y) / (1.0 + pw3.y * pw3.y * 0.01);
    vec3  col = base * (1.0 - fe) * (amb * ao + sun * sat(dot(n, SUN)));
    col += sun * PI * ggx(n, v, SUN, max(a, 0.05));
    // The sky over it in its sheen, along the lobe and blurred as the hide roughens.
    vec3  r   = reflect(rd, n);
    vec3  env = veilAt(pw3, normalize(mix(n, r, (1.0 - a) * (sqrt(1.0 - a) + a))));
    col += mix(env, uAir.rgb * (0.4 + 1.2 * up), smoothstep(0.35, 0.85, pr)) * fe * so;
    // What is thin glows red when a tear is behind it.
    col += vec3(0.8, 0.18, 0.12) * sun * thin * 0.06 * pow(max(dot(rd, SUN), 0.0), 3.0);
    col += hot;
    // The air between: as the march's own hits are seen through it, a little thinner.
    col = mix(airAt(rd), col, exp(-dist * uAir.a * 0.7));
    return vec4(col, 1.0);
  }

  // A block of the screen, a hash that moves: 1 where the whale is gone from it.
  // 'g' is how much of the glitch is on, 0..1.
  float whaleMissing (vec2 fc, float tq, float g, float salt) {
    vec2  id = floor(fc / (0.045 * iResolution.y) + vec2(0.0, salt));
    float hb = mix(hash21(id + gWseed), hash21(id + tq * 1.7 + salt * 5.0), 0.35);
    return step(hb, g);
  }

  // One whale of one track laid over the picture.
  vec3 whaleOne (vec3 col, vec3 ro, vec3 rd, inout float reach, float life) {
    float g = life - 1.0;
    float tq = floor(gT * 24.0);
    // A rare single stutter in the middle of a swim.
    if (g <= 0.0 && hash11(tq * 1.3 + gWseed) < 0.004) g = 0.4;
    float dist;
    vec3  glare;
    vec3  right = normalize(cross(gFwd, vec3(0.0, 1.0, 0.0)));
    float seen  = farVis(length(gWc - ro));

    if (g <= 0.0) {
      vec4 w = whaleLook(ro, rd, reach, dist, glare);
      col += glare * seen;
      if (w.a < 0.5) return col;
      if (dist < reach) reach = dist;
      return w.rgb + glare;
    }

    // The glitch. Slices: rows of the screen, each slid sideways by a hash that changes every frame.
    g = sat(g + 0.3 * (hash11(tq + gWseed * 3.1) - 0.5));
    vec2  fc   = gl_FragCoord.xy;
    float row  = floor(fc.y / (iResolution.y * (0.012 + 0.03 * hash11(tq + 7.0))));
    float hs   = hash21(vec2(row, tq + gWseed));
    float dx   = hs > 0.4 ? (hs - 0.7) * 0.3 * g : 0.0;
    float sp   = 0.004 + 0.012 * g;
    // The whole of it on and off with the 24 Hz clock.
    float live = step(0.3 * g, hash11(tq * 0.77 + gWseed));

    float dm, da, db;
    vec3  ga, gb;
    vec3  rm = normalize(rd + right * (dx / 0.9));
    vec4  wm = whaleLook(ro, rm, reach, dm, glare);
    float on = live * (1.0 - whaleMissing(fc, tq, g, 0.0));
    float am = wm.a * on;
    // The copies either side are only seen where it is not, so only there are they traced.
    float aa = 0.0, ab = 0.0;
    da = 1e5;
    db = 1e5;
    if (am < 0.5) {
      vec4 wa = whaleLook(ro, normalize(rd + right * ((dx + sp) / 0.9)), reach, da, ga);
      vec4 wb = whaleLook(ro, normalize(rd + right * ((dx - sp) / 0.9)), reach, db, gb);
      aa = wa.a * live * (1.0 - whaleMissing(fc, tq, g, 1.0));
      ab = wb.a * live * (1.0 - whaleMissing(fc, tq, g, 2.0));
    }

    // Colour crushed to a few steps, and swapped between channels in some blocks.
    vec3  c  = wm.rgb;
    float sw = hash21(floor(fc / (0.08 * iResolution.y)) + tq);
    if (sw > 0.82) c = c.gbr * 1.6;
    float lv = mix(48.0, 4.0, g);
    c = floor(sqrt(c) * lv + 0.5) / lv;
    c = c * c;
    c += TEAL * 0.02 * g * step(0.9, hash21(fc * 0.05 + tq));

    // The copies either side: only where the whale itself is not, bright against the air.
    vec3 fringe = (vec3(0.0, 0.5, 0.6) * aa + vec3(0.6, 0.05, 0.4) * ab) * (1.0 - am) * (0.05 + 0.08 * g) * (0.6 + 0.4 * hash11(tq + 3.0));
    col += fringe * farVis(min(da, db));
    col += glare * on * seen;

    if (am > 0.5 && dm < reach) reach = dm;
    return mix(col, c, am);
  }

  // The whales over what the march and the far field found. 'reach' is how
  // far that is: a whale goes over it only where it is nearer, and then the
  // air is seen only as far as the whale.
  vec3 whales (vec3 col, vec3 ro, vec3 rd, inout float reach) {
    if (covered(gCamZ) > 0.5) return col;
    for (int k = 0; k < 3; k++) {
      float life = whaleLife(float(k), ro);
      if (life > 0.0) col = whaleOne(col, ro, rd, reach, life);
    }
    return col;
  }
`

// perf: a pixel pays three slot hashes (twelve hashes and a few sin and cos
// each, only when a whale is in its slot), and where a whale is on at all one
// ray and sphere test against it, so most of the screen pays for no more. Inside
// the bounding sphere: at most 30 steps of its small field (a profile, a jaw, a
// fin, a dorsal and the flukes: five shapes, no noise; with the maw open the
// profile and jaw twice and four fangs near its faces; and five arms under the
// belly, behind a box), four taps for the normal, one for what was hit and
// one for its occlusion, and six eyes along the ray. Its hide where the ray
// meets it: fbm3, eight more noise taps (twelve on the crust), the veil once
// for its sheen and the tears once for its light. The glitch, about a second in a
// whale's life, pays that three times over where the whale is not (its copies
// either side) and once where it is, and some hashes. Nothing under a roof.
