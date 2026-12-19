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
// It is built as a whale is, a humpback with a rorqual's length: a hull on
// its own lines (the girth a third of the way back, a stock that narrows to a
// blade, a flat rostrum set inside a deep bowed jaw, so the lip is a ledge),
// flukes a third of its length across with a notch between them, flippers as
// long, wings with a chord and a knobbed leading edge, a small hooked fin on
// a hump and knuckles down the stock behind it. It swims: a wave runs back
// down it, the stock heaves and the flukes pitch by the wave's slope.
//
// Its hide is a whale's, and lit as the city is (surface.ts): near black on
// the back and pale under, the line between them ragged, blotched, wrinkled,
// raked and ringed with old scars, grooved in broad pleats along the throat,
// knobbed over the rostrum and crusted on the head, the chin and the edges
// of its fins; the flippers white under and each fluke with its own white;
// the sky in its sheen, a tear's light on it only where one comes down, the
// strips' and the ground's from below, and the air between it and the eye.
//
// And it is not a whale. It has six eyes, three a side in a row over the line
// of its mouth, lit violet and the middle one of each three cyan, and seen
// from a long way off; its maw opens on a hinge under them, and there are
// fangs in it; arms hang from its belly and stream back under it, longer
// every lap. Most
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
      float ahead = 42.0 + 53.0 * whaleHash(e, k, 3.0);
      float high  = clamp(ahead * (0.24 + 0.36 * whaleHash(e, k, 4.0)), 24.0, 66.0) + 3.0 * sin(tl * 0.35 + 6.0 * whaleHash(e, k, 11.0));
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
    gWs    = mix(30.0 + 18.0 * whaleHash(e, k, 12.0), 24.0 + 12.0 * whaleHash(e, k, 12.0), come) / 30.0;
    gWt    = tl + 40.0 * whaleHash(e, k, 13.0);
    gWseed = e + 97.0 * k;
    gWarm  = mix(3.0, 11.0, uRot.x) * (0.85 + 0.3 * whaleHash(e, k, 16.0));
    gWeye  = (0.3 + 0.7 * come) * (0.5 + 0.8 * uRot.x);

    // How much of the glitch is on: in over the first half second, out over the last.
    return 1.0 + max(1.0 - tl * 2.0, 0.0) + max(tl - (tot - 0.5), 0.0) * 2.0;
  }

  // --- the body ------------------------------------------------------------------

  // The line of its mouth, in its own frame: a hinge under the eyes, and the
  // way to its lip from there (rising 0.11 to the metre, to the point of the
  // snout), and the way up off it.
  const vec2 HINGE   = vec2(6.4, -1.05);
  const vec2 MOUTH   = vec2(0.99388, 0.11043);
  const vec2 MOUTH_N = vec2(-0.11043, 0.99388);

  // Its eyes, balls set in the hide over the line of the mouth: one side of
  // them (x mirrors), the hindmost first; each stands a fifth of a unit proud.
  const vec3  EYE0  = vec3(2.56, -0.45, 7.3);
  const vec3  EYE1  = vec3(2.35, -0.3, 8.7);
  const vec3  EYE2  = vec3(2.19, -0.15, 10.1);
  const float EYE_R = 0.3;

  // The swim: a wave that runs back down the body, next to none of it in the
  // head and a long heave in the stock, one stroke in five seconds. How far
  // it lifts the body at z (x), and its slope there (y): the flukes pitch by it.
  vec2 whaleWave (float z) {
    float kz    = sat((3.0 - z) / 18.0);
    float amp   = 0.12 + 2.1 * kz * kz;
    float phase = z * 0.19 - gWt * 1.25;
    return vec2(amp * sin(phase), amp * 0.19 * cos(phase) - 0.233 * kz * sin(phase));
  }

  // A rorqual's lines, thirty units from the notch of the flukes to the point
  // of the snout: at z, half its width, how far its back stands over its axis
  // and how far its belly hangs under it. The girth is a third of the way
  // back from the snout; from there the stock narrows to a blade, deeper than
  // it is wide, and the head flattens to a broad rostrum over a deep bowed
  // jaw and a throat that hangs. On the back: the hump the fin stands on,
  // knuckles down the stock behind it, and the guard before the blowholes.
  vec3 whaleGirth (float z) {
    z = clamp(z, -14.8, 14.9);
    float w = z < 4.5 ? 0.2 + 2.8 * pow(max(1.0 - pow(max((4.5 - z) / 19.5, 0.0), 1.5), 1e-4), 1.7)
                      : 3.0 * sqrt(max(1.0 - pow(max((z - 4.5) / 10.5, 0.0), 2.2), 1e-4));
    float t = z < 3.0 ? 0.25 + 2.45 * (1.0 - pow(max((3.0 - z) / 18.0, 0.0), 1.6))
                      : 0.15 + 2.55 * (1.0 - pow(max((z - 3.0) / 12.0, 0.0), 1.6));
    float b = z < 6.0 ? 0.25 + 2.9 * (1.0 - pow(max((6.0 - z) / 21.0, 0.0), 1.5))
                      : 0.5 + 2.65 * pow(max(1.0 - (z - 6.0) * (z - 6.0) / 81.0, 1e-4), 0.7);
    float hz = z + 4.4, bz = z - 8.7;
    t += 0.3 * exp(-hz * hz * 0.34) + 0.2 * exp(-bz * bz * 1.3)
       + 0.07 * sin(z * 2.7) * (1.0 - smoothstep(-8.0, -6.0, z)) * smoothstep(-14.5, -12.5, z);
    // The point of the snout is round, seen from the side as from above.
    float tip = sat((z - 13.4) / 1.6);
    float rnd = sqrt(1.0 - tip * tip);
    return vec3(w, t * rnd, b * rnd);
  }

  // The hull: its section is two half ellipses on the lines above, the upper
  // jaw set in from the lower along the line of the mouth (a rorqual's
  // rostrum lies inside its jaws, and the lip is a ledge), and the snout hangs
  // a little. A distance scaled by what its lines and its swim slope at.
  float whaleHull (vec3 p) {
    vec2  hz = vec2(p.z, p.y) - HINGE;
    float up = dot(hz, MOUTH_N);
    p.y += 0.15 * smoothstep(9.0, 15.0, p.z);
    vec3  g  = whaleGirth(p.z);
    float w  = g.x * (1.0 - 0.12 * smoothstep(-0.05, 0.45, up) * smoothstep(0.0, 1.5, hz.x));
    float h  = p.y > 0.0 ? g.y : g.z;
    vec2  e  = vec2(p.x / w, p.y / h);
    float k0 = length(e);
    float d  = k0 * (k0 - 1.0) / max(length(vec2(e.x / w, e.y / h)), 1e-3);
    float dz = max(p.z - 14.9, -14.8 - p.z);
    return (dz > 0.0 && d > 0.0 ? length(vec2(d, dz)) : max(d, dz)) * 0.7;
  }

  // The fangs along a jaw, in the frame of its face: x across, s from the
  // hinge along the mouth's line, dn off the face into the mouth. They stand
  // a fifth of the way in from the jaw's own rim (2.35 across at the hinge,
  // closing to the point of the snout 8.1 along), twelve a side, evenly by
  // the rim's own angle, 0.2 through at the root and 'len' long. The nearest
  // two are asked.
  float whaleFangs (float x, float s, float dn, float len) {
    float th = atan(pow(max((s + 2.0) / 10.1, 0.0), 1.1), max(abs(x), 1e-4) / 2.35);
    float w  = (1.5708 - 0.2) / 12.0;
    float i  = clamp(floor((th - 0.2) / w), 0.0, 11.0);
    float j  = clamp(i + (th - 0.2 > (i + 0.5) * w ? 1.0 : -1.0), 0.0, 11.0);
    float d  = 1e5;
    for (int n = 0; n < 2; n++) {
      float m  = n == 0 ? i : j;
      float a  = 0.2 + (m + 0.5) * w;
      vec2  c  = vec2(2.35 * cos(a), 10.1 * pow(max(sin(a), 0.0), 0.909) - 2.0);
      float q  = length(vec2(abs(x) - c.x, s - c.y));
      // No two the same: some broken short, the long ones toward the front.
      float l  = len * (0.45 + 0.35 * sat(m / 6.0) + 0.5 * hash11(m * 7.3 + step(0.0, x) * 31.0 + len * 5.0 + gWseed));
      d = min(d, max((q + 0.2 / l * dn - 0.2) * l / length(vec2(l, 0.2)), -dn));
    }
    return d;
  }

  // What hangs from its belly: five arms, gWarm long or near it, from three
  // places down the belly, streaming back under it from where it is going as
  // a line towed through the air does, sinking the further back, a wave
  // running down each to its point. A point is on one by how far it is behind
  // the arm's root: an arm reaches 0.8 of its length back and half of it
  // down. The slope of the sink (to 0.9) and of the wave (half a unit at the
  // point, a turn in seven) is under 1.5, so 0.55 of the distance is short of true.
  float whaleArms (vec3 p) {
    if (p.y > -1.2) return p.y + 1.3;
    // A box round all they can reach stands in for them from outside it.
    float lm  = 1.28 * gWarm;
    float box = sdBox(p - vec3(0.0, -0.5 * (4.1 + 0.56 * lm), 1.0 - 0.4 * lm), vec3(1.9 + 0.12 * lm, 0.5 * (1.5 + 0.56 * lm), 3.3 + 0.4 * lm));
    if (box > 0.3) return box;
    float d = 1e5;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      vec3  R  = i < 2 ? vec3(i == 0 ? 1.3 : -1.3, -2.5, 4.0)
               : i < 4 ? vec3(i == 2 ? 1.5 : -1.5, -1.6, -2.0)
               :         vec3(0.0, -2.5, 0.8);
      float L  = gWarm * (0.8 + 0.12 * fi);
      float s  = clamp(R.z - p.z, 0.0, 0.8 * L);
      float h  = s / (0.8 * L);
      float wv = min(0.1 * L, 0.55) * h;
      vec2  c  = R.xy + vec2(wv * sin(gWt * 1.6 + fi * 1.7 - s * 0.9),
                             -0.3 * s - 0.3 * s * h + 0.6 * wv * cos(gWt * 1.3 + fi * 2.3 - s * 0.7));
      float dz = p.z - clamp(p.z, R.z - 0.8 * L, R.z);
      d = min(d, (length(vec2(length(p.xy - c), dz)) - mix(0.26, 0.03, sqrt(h))) * 0.55);
    }
    return d;
  }

  // Where on the nearest fin the point last asked is: x from its root to its
  // tip, y across its chord, 1 at the leading edge and -1 at the trailing.
  vec2 gWfin;

  // A flipper, the one on +x: a third of the whale long, as a humpback's is,
  // held out, down and swept back from the shoulder, and curving back toward
  // its tip. A wing: its section is an ellipse, its chord narrow at the
  // shoulder, broadest a third of the way out and drawn to a blunt point,
  // knobbed along the leading edge. It is asked through a box.
  float whaleFlipper (vec3 p) {
    vec3 q = p - vec3(2.3, -1.55, 6.3);
    q.xy = rot(-0.42 - 0.1 * sin(gWt * 0.5 + 1.0)) * q.xy;
    q.xz = rot(-0.5 - 0.06 * sin(gWt * 0.37)) * q.xz;
    float bb = sdBox(q - vec3(4.7, 0.0, -1.0), vec3(5.2, 0.6, 2.7));
    if (bb > 0.5) return bb;
    float s  = clamp(q.x, 0.0, 9.6);
    float u  = s / 9.6;
    float u2 = u * u;
    float tp = sqrt(max(1.0 - u2 * u2, 0.0));
    float cz = q.z + 0.03 * s * s;
    float hc = 1.12 * mix(0.68, 1.0, smoothstep(0.0, 0.3, u)) * tp;
    if (cz > 0.0) hc += 0.1 * sin(s * 3.3) * smoothstep(0.1, 0.35, u) * tp;
    hc = max(hc, 0.05);
    float th = 0.34 * (1.0 - 0.5 * u) * tp + 0.03;
    vec2  e  = vec2(cz / hc, q.y / th);
    float k0 = length(e);
    float d  = k0 * (k0 - 1.0) / max(length(vec2(e.x / hc, e.y / th)), 1e-3);
    float dx = q.x - 9.6;
    gWfin    = vec2(u, e.x);
    return (dx > 0.0 && d > 0.0 ? length(vec2(d, dx)) : max(d, dx)) * 0.75;
  }

  // The flukes: one plate either side of the stock, hinged where the stock
  // ends and pitched by the swim. Seen from above or below: a leading edge
  // that sweeps back in a curve to a point, a trailing edge that swells
  // behind each lobe and comes in to a notch at the middle; 11 units from
  // point to point, a third of the whale, 3 through the chord at the root.
  // Thick at the root and at the leading edge, thin to nothing behind. Asked
  // through a box.
  float whaleFlukes (vec3 p, float pitch) {
    vec3 f = p - vec3(0.0, 0.0, -12.4);
    f.yz = rot(pitch) * f.yz;
    float ax = abs(f.x);
    float bb = sdBox(vec3(ax, f.y, f.z + 1.5), vec3(5.9, 0.5, 2.3));
    if (bb > 0.5) return bb;
    float u  = min(ax / 5.6, 1.0);
    float v  = 1.0 - u;
    float le = 0.5 - 3.5 * pow(max(u, 0.0), 1.4);
    float te = -3.1 - 0.25 * sin(PI * u) + 0.75 * v * v * v * v;
    float hc = max(0.5 * (le - te), 0.05);
    float cz = f.z - 0.5 * (le + te);
    float th = 0.33 * (1.0 - 0.8 * u) + 0.03;
    vec2  e  = vec2(cz / hc, f.y / th);
    float k0 = length(e);
    float d  = k0 * (k0 - 1.0) / max(length(vec2(e.x / hc, e.y / th)), 1e-3);
    float dx = ax - 5.6;
    gWfin    = vec2(u, e.x);
    return (dx > 0.0 && d > 0.0 ? length(vec2(d, dx)) : max(d, dx)) * 0.7;
  }

  // The whale in its own frame, thirty units long: nose at +z, back up, the
  // swim along the body and tail. A distance, a little short of true. The
  // maw: in front of the hinge, what is under the mouth's line is the lower
  // jaw, and it is turned down about the hinge by gWgape (both halves are
  // asked only while it is open), with the fangs of each jaw on its face.
  float whaleMap (vec3 p) {
    vec2 wave = whaleWave(p.z);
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
      if (hz.x > -0.3 && hz.x < 8.8 && abs(p.x) < 3.0 && (abs(up) < 1.4 || abs(ur) < 1.4)) {
        float len = 0.5 + 0.45 * smoothstep(0.1, 0.5, g);
        float fu  = whaleFangs(p.x, dot(hz, MOUTH), -up, len);
        float fl  = whaleFangs(p.x, dot(hr, MOUTH), ur, 0.8 * len);
        float fg  = min(fu, fl);
        if (fg < d) { d = fg; gWpart = 3.0; }
      }
    }

    // Its eyes: balls in the hide, lidded by it.
    if (p.z > 6.0 && p.z < 11.4 && p.y > -1.8 && p.y < 1.1) {
      vec3 a = vec3(abs(p.x), p.y, p.z);
      d = smin(d, min(min(length(a - EYE0), length(a - EYE1)), length(a - EYE2)) - EYE_R, 0.1);
    }

    // What hangs from its belly.
    if (gWarm > 0.5) {
      float arms = whaleArms(p);
      if (arms < d) gWpart = 1.0;
      d = smin(d, arms, 0.4);
    }

    // The flippers, and the fin: a small hooked one, leaning back, on its hump.
    float fins = whaleFlipper(vec3(abs(p.x), p.y, p.z));
    float part = 4.0;
    vec2  fin  = gWfin;
    vec3  s    = p - vec3(0.0, 1.95, -4.7);
    s.z += 0.7 * s.y;
    float dors = sdEllipsoid(s, vec3(0.2, 1.45, 1.5)) * 0.8;
    if (dors < fins) { fins = dors; part = 6.0; }
    float fluke = whaleFlukes(p, -0.8 * atan(wave.y));
    if (fluke < fins) { fins = fluke; part = 5.0; fin = gWfin; }
    gWfin = fin;
    if (fins < d) gWpart = part;
    return smin(d, fins, 0.4);
  }

  vec3 whaleNormal (vec3 p, float t) {
    vec2 e = vec2(0.04 + 0.002 * t, -0.04 - 0.002 * t);
    vec3 n = e.xyy * whaleMap(p + e.xyy) + e.yyx * whaleMap(p + e.yyx) + e.yxy * whaleMap(p + e.yxy) + e.xxx * whaleMap(p + e.xxx);
    return n / max(length(n), 1e-5);
  }

  // --- what it looks like ----------------------------------------------------------

  // One eye, mirrored to the side x is on: where it is as the body swims.
  vec3 whaleEye (vec3 e, float side) {
    return vec3(side * e.x, e.y + whaleWave(e.z).x, e.z);
  }

  // The light of the eyes along a ray in the whale's frame, before what it
  // hits at tHit: a small hot core and a wide halo round each, for the eyes
  // on the side of it that faces the ray, so they are seen from a long way
  // off ('far' is 1 from seventy metres, and nought within twenty, where an
  // eye is an eye and not a lamp). Violet, and the middle one of each three
  // cyan; they swell and ebb.
  vec3 whaleGlare (vec3 oL, vec3 dL, float tHit, float far) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float side = i < 3 ? 1.0 : -1.0;
      int   m    = i < 3 ? i : i - 3;
      vec3  E    = whaleEye(m == 0 ? EYE0 : m == 1 ? EYE1 : EYE2, side);
      float tc   = dot(E - oL, dL);
      if (tc < 0.0 || tc > tHit + 0.4) continue;
      float face = sat(dot(normalize(vec3(side * 0.95, 0.2, 0.25)), -dL) * 3.0 + 0.2);
      float dd   = length(oL + dL * tc - E);
      vec3  hue  = m == 1 ? vec3(0.25, 0.9, 1.0) : vec3(0.85, 0.25, 1.0);
      float beat = 0.75 + 0.25 * sin(gT * 2.3 + float(i) * 1.9);
      sum += hue * face * beat * (exp(-dd * dd * mix(34.0, 14.0, far)) * mix(0.45, 1.5, far) + exp(-dd * dd * 0.6) * mix(0.012, 0.07, far));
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
    float h = b * b - dot(oL, oL) + 20.5 * 20.5;
    if (h < 0.0) return vec4(0.0);
    float sh = sqrt(h);
    float t  = max(-b - sh, 0.0);
    if (-b + sh < 0.0 || t * gWs > lim) return vec4(0.0);

    float tEnd = -b + sh;
    float d    = 1.0;
    bool  hit  = false;
    for (int i = 0; i < 40; i++) {
      d = whaleMap(oL + dL * t);
      if (d < 0.02 + 0.0006 * t) { hit = true; break; }
      t += d;
      if (t > tEnd) break;
    }
    // Out of steps and close: it was sliding along the hide, and that is what is seen.
    if (!hit && t < tEnd && d < 0.08 + 0.002 * t) hit = true;
    glare = whaleGlare(oL, dL, hit ? t : min(tEnd, lim / gWs), smoothstep(20.0, 70.0, length(o)));
    if (!hit || t * gWs > lim) return vec4(0.0);

    vec3  pL = oL + dL * t;
    vec3  nL = whaleNormal(pL, t);
    // What of it was hit: the normal's taps have asked round it, so it is asked once more.
    whaleMap(pL);
    float pt  = gWpart;
    vec2  fin = vec2(gWfin.x, clamp(gWfin.y, -1.0, 1.0));
    dist = t * gWs;
    // A pixel, in its own units, here: what is finer than that is let go.
    float px   = dist * gPx / gWs;
    float fine = 1.0 - smoothstep(0.1, 0.4, px);
    float body = step(pt, 0.5);

    // Its hide, in the frame the swim is undone in, so what is on it rides
    // with it. Round the body by 'ang', nought under the belly and pi along
    // the back: near black over the back and pale under the throat and
    // belly, the line between them a ragged one of its own; blotched where
    // old skin has come away, wrinkled, scarred in rakes and in rings, and
    // grooved in broad pleats from the chin to the navel. 'lean' is what all
    // that does to the normal.
    vec3  bp   = vec3(pL.x, pL.y - whaleWave(pL.z).x, pL.z);
    vec3  gg   = whaleGirth(bp.z);
    float ang  = atan(bp.x / gg.x, -(bp.y + 0.15 * smoothstep(9.0, 15.0, bp.z)) / (bp.y > 0.0 ? gg.y : gg.z));
    float aa   = abs(ang);
    vec3  tang = vec3(cos(ang), sin(ang), 0.0);
    float mott = fbm3(bp * 0.3 + gWseed);
    float spot = vnoise3(bp * 1.7 + 4.0);
    float ven  = (1.0 - smoothstep(0.7, 1.45, aa + 1.2 * (mott - 0.5) + 0.5 * (spot - 0.5))) * (0.35 + 0.65 * smoothstep(-12.0, -6.0, bp.z));
    vec3  dark = vec3(0.036, 0.04, 0.05);
    vec3  pale = vec3(0.46, 0.46, 0.47);
    vec3  base = mix(dark, pale, ven) * (0.7 + 0.6 * mott);
    base = mix(base, base * 1.9 + 0.012, smoothstep(0.62, 0.74, vnoise3(bp * 0.55 + 9.0 + gWseed)) * (1.0 - ven) * 0.6);
    float pr   = 0.32 + 0.2 * spot;
    // Wrinkled, as old skin is, and finer than anything else on it.
    vec3  wq   = bp * vec3(2.6, 2.6, 0.9);
    float w0   = vnoise3(wq);
    vec3  lean = (vec3(vnoise3(wq + vec3(0.15, 0.0, 0.0)), vnoise3(wq + vec3(0.0, 0.15, 0.0)), w0) - w0) * vec3(1.2, 1.2, 0.0) * fine;

    // The pleats: a humpback's, broad, a couple of dozen of them round the throat.
    float zone = smoothstep(-4.0, 0.0, bp.z) * (1.0 - smoothstep(12.6, 14.2, bp.z)) * (1.0 - smoothstep(0.95, 1.35, aa)) * body;
    float pw   = ang * 24.0 + 0.5 * sin(bp.z * 0.31);
    base *= 1.0 - 0.72 * zone * smoothstep(0.5, 1.0, cos(pw)) * (0.35 + 0.65 * fine);
    lean += tang * (0.6 * zone * fine * sin(pw));

    // Rings: the bites of small sharks, healed pale, here and there.
    vec2  sc   = vec2(ang * 2.4, bp.z) / 1.9 + gWseed * 0.37;
    vec2  si   = floor(sc);
    float sh0  = hash21(si);
    vec2  sf   = fract(sc) - 0.5 - 0.5 * (vec2(fract(sh0 * 7.3), fract(sh0 * 13.7)) - 0.5);
    float ring = (1.0 - smoothstep(0.0, 0.04, abs(length(sf) - 0.06 - 0.1 * fract(sh0 * 29.1)))) * step(0.5, sh0) * body * fine;
    base = mix(base, vec3(0.3, 0.3, 0.31), 0.65 * ring);

    // Rakes: old scars in sets of parallel lines, pale on the dark.
    float rs   = dot(bp.yz, vec2(0.8, 0.6)) + 1.6 * vnoise(bp.xz * 0.3 + gWseed);
    float rake = smoothstep(0.86, 0.97, sin(rs * 9.0)) * smoothstep(0.64, 0.8, vnoise3(bp * 0.28 + 7.7 + gWseed)) * (1.0 - ven);
    base = mix(base, vec3(0.24, 0.24, 0.26), 0.8 * rake * fine);

    // The knobs on its head: a humpback's, in rows over the rostrum, each a
    // fist of pale gristle; and behind them the two slits it breathes through.
    float crown = smoothstep(8.6, 9.6, bp.z) * smoothstep(1.9, 2.5, aa) * body;
    vec2  tc    = bp.xz / 0.85;
    vec2  ti    = floor(tc);
    vec2  tf    = fract(tc) - 0.5 - 0.3 * (vec2(hash21(ti + 3.0), hash21(ti + 17.0)) - 0.5);
    float tl    = length(tf);
    float knob  = (1.0 - smoothstep(0.1, 0.3, tl)) * crown;
    base  = mix(base, vec3(0.2, 0.2, 0.2), 0.6 * knob * fine);
    lean -= vec3(tf.x, 0.0, tf.y) / max(tl, 1e-3) * (2.2 * knob * (1.0 - knob) * fine);
    float blow  = (1.0 - smoothstep(0.03, 0.09, abs(abs(bp.x) - 0.16 - 0.12 * (8.95 - bp.z)))) * (1.0 - smoothstep(0.35, 0.5, abs(bp.z - 8.45))) * step(0.0, bp.y) * body;
    base *= 1.0 - 0.9 * blow;

    // The crust: barnacles in clusters, pale and rough, knuckled at their own
    // small scale: on the chin and the head, down the leading edges of the
    // flippers and at the points of the flukes.
    float edge  = pt > 5.5 ? 0.0 : pt > 4.5 ? smoothstep(0.55, 0.95, fin.x) : smoothstep(0.35, 0.9, fin.y);
    float where = pt > 3.5 ? edge : body * smoothstep(8.0, 12.0, bp.z) * (0.25 + 0.75 * smoothstep(-0.5, 0.6, aa - 1.9) + ven);
    float crust = smoothstep(0.52, 0.7, vnoise3(bp * 0.75 + 3.1 + gWseed)) * where;
    if (crust > 0.01) {
      vec3  cq  = bp * 5.0;
      float c0  = vnoise3(cq);
      vec3  cg  = vec3(vnoise3(cq + vec3(0.2, 0.0, 0.0)), vnoise3(cq + vec3(0.0, 0.2, 0.0)), vnoise3(cq + vec3(0.0, 0.0, 0.2))) - c0;
      float lip = smoothstep(0.35, 0.6, c0);
      base  = mix(base, vec3(0.5, 0.48, 0.44) * (0.45 + 0.6 * lip), crust * (0.4 + 0.6 * lip));
      pr    = mix(pr, 0.85, crust);
      lean += (cg - nL * dot(cg, nL)) * 2.5 * crust * fine;
    }

    // The line of the mouth, where the lip closes on the rostrum.
    vec2  mz    = vec2(bp.z, bp.y) - HINGE;
    float mouth = (1.0 - smoothstep(0.03, 0.16, abs(dot(mz, MOUTH_N) - 0.15))) * smoothstep(-0.6, 0.4, mz.x) * smoothstep(0.0, 0.8, abs(bp.x) - 0.1) * body;
    base *= 1.0 - 0.8 * mouth * step(gWgape, 0.01);

    vec3  hot  = vec3(0.0);
    float thin = 0.0;
    if (pt > 3.5) {
      // A fin. Seen from under, a flipper is white, as a humpback's is, and
      // each fluke has its own white, in from a black edge, no two whales'
      // the same; over, they are the back's dark, blotched pale. And thin
      // enough at their edges to glow when a tear is behind them.
      float under = smoothstep(-0.25, 0.3, -nL.y + 0.7 * (spot - 0.5));
      float blaze = pt > 5.5 ? 0.0
                  : pt > 4.5 ? under * smoothstep(0.38, 0.56, vnoise(vec2(fin.x * 3.1, fin.y * 1.6) + gWseed)) * (1.0 - smoothstep(0.45, 0.85, abs(fin.y))) * (1.0 - smoothstep(0.6, 0.95, fin.x))
                  :            mix(0.25 * smoothstep(0.55, 0.75, mott), 1.0 - 0.5 * smoothstep(0.6, 0.8, mott), under) * (1.0 - 0.6 * smoothstep(0.55, 0.9, fin.y));
      base = mix(dark * (0.7 + 0.6 * mott), vec3(0.46, 0.46, 0.47) * (0.8 + 0.3 * spot), blaze);
      // Nicked along the trailing edge, and scored.
      base = mix(base, vec3(0.22, 0.22, 0.24), 0.5 * fine * smoothstep(0.82, 0.96, sin(fin.x * 31.0 + 5.0 * spot)) * (1.0 - smoothstep(-0.9, -0.3, fin.y)));
      base = mix(base, vec3(0.5, 0.48, 0.44) * (0.5 + 0.5 * spot), 0.7 * crust);
      thin = pt > 5.5 ? 0.4 : 0.35 + 0.65 * fin.y * fin.y;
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
      lean  = vec3(0.0, 0.0, 0.35 * cos(pL.z * 5.0 + 2.0 * mott) * fine);
      hot   = vec3(0.5, 0.03, 0.12) * (0.005 + 0.22 * deep * deep * deep) * (0.4 + 0.6 * gWeye) * (0.85 + 0.15 * sin(gT * 3.1));
    }
    else if (pt > 0.5) {
      // An arm: the hide gone dark and slick, and a faint violet in the last of it.
      float tip = 1.0 - smoothstep(-9.0, -4.0, pL.y);
      base = vec3(0.04, 0.042, 0.06) * (0.7 + 0.5 * mott);
      pr   = 0.22;
      hot  = vec3(0.5, 0.2, 1.0) * 0.1 * tip * gWeye;
    }
    else {
      // Its eyes, where the ray met one: a wet black ball, lidded by the hide
      // round it, the iris a lit ring and the middle of it hot.
      vec3 aL = vec3(abs(bp.x), bp.y, bp.z);
      for (int i = 0; i < 3; i++) {
        vec3  E  = i == 0 ? EYE0 : i == 1 ? EYE1 : EYE2;
        vec3  ev = aL - E;
        float ed = length(ev);
        if (ed > EYE_R + 0.2) continue;
        vec3  hu   = i == 1 ? vec3(0.25, 0.9, 1.0) : vec3(0.85, 0.25, 1.0);
        float ball = 1.0 - smoothstep(EYE_R - 0.02, EYE_R + 0.05, ed);
        float look = dot(ev / max(ed, 1e-3), vec3(0.921, 0.115, 0.372));
        float iris = smoothstep(0.5, 0.62, look) * (0.6 + 0.4 * sin(atan(ev.y, ev.z) * 14.0));
        // The lid: the hide round it is thick, dark and creased.
        base  = mix(base * (1.0 - 0.6 * (1.0 - smoothstep(EYE_R + 0.04, EYE_R + 0.2, ed))), vec3(0.008, 0.007, 0.012), ball);
        pr    = mix(pr, 0.05, ball);
        lean *= 1.0 - ball;
        hot  += hu * ball * (0.35 * iris + 2.2 * smoothstep(0.86, 0.98, look)) * gWeye * 2.0;
      }
    }

    // How much of the air reaches into its folds: one tap out along the normal.
    float ao = sat(0.3 + 0.7 * whaleMap(pL + nL * 1.2) / 0.84);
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
    vec3  amb = uAir.rgb * (0.75 + 1.15 * up) + uSun * 0.01 * up + vec3(0.3, 0.22, 0.55) * uPulse.y * up;
    amb += stripHue(chapterAt(gCamZ)) * 0.1 * sat(-n.y) / (1.0 + pw3.y * pw3.y * 0.01);
    // And what the tears land on gives some of it back up: more of it as more of them open.
    amb += uSun * 0.011 * (0.5 - 0.5 * n.y) * (0.5 + 0.5 * uRot.x);
    vec3  col = base * (1.0 - fe) * (amb * ao + sun * sat(dot(n, SUN)));
    col += sun * PI * ggx(n, v, SUN, max(a, 0.05)) + uSun * 0.012 * so * PI * ggx(n, v, SUN, a + 0.2);
    // The sky over it in its sheen, along the lobe and blurred as the hide roughens.
    vec3  r   = reflect(rd, n);
    vec3  env = veilAt(pw3, normalize(mix(n, r, (1.0 - a) * (sqrt(1.0 - a) + a))));
    col += mix(env, uAir.rgb * (0.4 + 1.2 * up), smoothstep(0.35, 0.85, pr)) * fe * so;
    // What is thin glows red when a tear is behind it.
    col += vec3(0.8, 0.18, 0.12) * sun * thin * 0.06 * pow(max(dot(rd, SUN), 0.0), 3.0);
    col += hot;
    // The air between: as the march's own hits are seen through it, a little thinner.
    col = mix(airAt(rd), col, exp(-dist * uAir.a * 0.6));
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
// the bounding sphere: at most 40 steps of its small field (the hull on its
// lines: six powers, two exponentials and the swim's sine and cosine; three
// balls for its eyes, only round the head; a flipper and the flukes, each a
// wing behind a box; the fin, an ellipsoid; no noise; with the maw open the
// hull twice and four fangs near its faces; and five arms under the belly,
// behind a box), four taps for the normal, one for what was hit and one for
// its occlusion, and six eyes along the ray. Its hide where the ray meets it:
// the hull's lines once more, fbm3, ten more noise taps (fourteen on the
// crust) and six hashes, the veil once for its sheen and the tears once for
// its light. The glitch, about a second in a
// whale's life, pays that three times over where the whale is not (its copies
// either side) and once where it is, and some hashes. Nothing under a roof.
