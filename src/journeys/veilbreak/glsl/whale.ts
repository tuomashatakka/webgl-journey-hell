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

  // A track's whale at this instant: 0 when there is none, else how far
  // through the glitch it is, 1 at the very start of its arrival and the very
  // end of its leaving, 0 through the swim, with 1 added so that 0 is none:
  // the caller subtracts it. Sets the globals above.
  float whaleLife (float k, vec3 ro) {
    float P   = whalePeriod(k);
    float e   = floor(gT / P);
    if (whaleHash(e, k, 0.0) > whaleChance(k)) return 0.0;

    float swim = 6.0 + 6.0 * whaleHash(e, k, 2.0);
    float tot  = swim + 1.0;
    float tl   = gT - e * P - (0.5 + whaleHash(e, k, 1.0) * (P - tot - 1.0));
    if (tl < 0.0 || tl > tot) return 0.0;

    // Where it hangs: ahead of the eye, under the veil and over the roofs, and
    // across the route or along beside it.
    float ahead = 55.0 + 75.0 * whaleHash(e, k, 3.0);
    float high  = clamp(ahead * (0.2 + 0.32 * whaleHash(e, k, 4.0)), 28.0, 76.0) + 3.0 * sin(tl * 0.35 + 6.0 * whaleHash(e, k, 11.0));
    float side  = whaleHash(e, k, 7.0) < 0.5 ? -1.0 : 1.0;
    float along = step(whaleHash(e, k, 6.0), 0.3);
    float x0    = mix((whaleHash(e, k, 5.0) - 0.5) * 70.0, side * (16.0 + 22.0 * whaleHash(e, k, 5.0)), along);
    float yaw   = mix(side * (1.57 + 0.9 * (whaleHash(e, k, 8.0) - 0.5)), (side < 0.0 ? 0.0 : PI) + 0.3 * (whaleHash(e, k, 8.0) - 0.5), along);
    float speed = 2.5 + 2.5 * whaleHash(e, k, 9.0);
    vec3  hd    = vec3(sin(yaw), 0.0, cos(yaw));
    gWc = vec3(x0, high, ro.z + ahead) + hd * speed * (tl - 0.5 * tot);

    // Turned: its heading, a slow pitch and a roll that leans into the way it goes.
    float ph   = whaleHash(e, k, 10.0) * 6.0;
    float pit  = 0.14 * sin(tl * 0.45 + ph) + 0.05;
    float roll = 0.2 * sin(tl * 0.33 + ph * 1.7);
    vec3  f    = vec3(sin(yaw) * cos(pit), sin(pit), cos(yaw) * cos(pit));
    vec3  r0   = normalize(cross(vec3(0.0, 1.0, 0.0), f));
    vec3  u0   = cross(f, r0);
    gWf = f;
    gWr = r0 * cos(roll) + u0 * sin(roll);
    gWu = cross(f, gWr);
    gWs = (22.0 + 18.0 * whaleHash(e, k, 12.0)) / 30.0;
    gWt = tl + 40.0 * whaleHash(e, k, 13.0);
    gWseed = e + 97.0 * k;

    // How much of the glitch is on: in over the first half second, out over the last.
    return 1.0 + max(1.0 - tl * 2.0, 0.0) + max(tl - (tot - 0.5), 0.0) * 2.0;
  }

  // --- the body ------------------------------------------------------------------

  // The whale in its own frame, thirty units long: nose at +z, back up, the
  // swim along the body and tail. A distance, a little short of true.
  float whaleMap (vec3 p) {
    // The swim: a slow wave down the body, none in the head and a long swing in the tail.
    float kz    = sat((2.0 - p.z) / 17.0);
    float amp   = 0.15 + 2.2 * kz * kz;
    float phase = p.z * 0.2 - gWt * 1.6;
    float slope = amp * 0.2 * cos(phase);
    p.y -= amp * sin(phase);

    // Fusiform: a radius along the length, the stock thin, the girth a third of
    // the way back, the head blunt.
    float t  = clamp((p.z + 15.0) / 30.0, 0.0, 1.0);
    float r  = 0.45;
    r = mix(r, 1.0, smoothstep(0.0, 0.22, t));
    r = mix(r, 2.7, smoothstep(0.22, 0.46, t));
    r = mix(r, 3.7, smoothstep(0.46, 0.62, t));
    r = mix(r, 3.3, smoothstep(0.72, 0.86, t));
    r = mix(r, 2.5, smoothstep(0.86, 0.95, t));
    float nz = sat((t - 0.93) / 0.07);
    r *= sqrt(1.0 - nz * nz);
    float body = (length(vec2(p.x, (p.y + 0.15) * 1.12)) - r) * 0.7;

    // The lower jaw, heavy and a little forward of the upper.
    float jaw = sdEllipsoid(p - vec3(0.0, -1.35, 10.2), vec3(2.6, 1.5, 4.8));
    float d   = smin(body, jaw, 0.6);

    // The long pectoral fins, swept back and down, stroking.
    vec3 q = vec3(abs(p.x), p.y, p.z) - vec3(2.9, -2.2, 6.0);
    q.xy = rot(-0.5 - 0.3 * sin(gWt * 1.6 + 1.0)) * q.xy;
    q.xz = rot(0.6) * q.xz;
    float fin = sdEllipsoid(q - vec3(5.0, 0.0, 0.0), vec3(5.2, 0.28, 1.6));
    d = smin(d, fin, 0.5);

    // The small dorsal fin, leaning back.
    vec3 s = p - vec3(0.0, 3.3, -5.0);
    s.yz = rot(0.55) * s.yz;
    d = smin(d, sdEllipsoid(s, vec3(0.22, 1.25, 1.3)), 0.7);

    // The flukes: two broad plates off the stock, horizontal, tipped by the swing of the tail.
    vec3 f = p - vec3(0.0, 0.0, -15.6);
    f.yz = rot(slope) * f.yz;
    f.x  = abs(f.x);
    f.xz = rot(-0.6) * (f.xz - vec2(3.2, 0.0));
    d = smin(d, sdEllipsoid(f, vec3(3.8, 0.24, 1.5)), 0.5);
    return d;
  }

  vec3 whaleNormal (vec3 p, float t) {
    vec2 e = vec2(0.05 + 0.002 * t, -0.05 - 0.002 * t);
    return normalize(e.xyy * whaleMap(p + e.xyy) + e.yyx * whaleMap(p + e.yyx) + e.yxy * whaleMap(p + e.yxy) + e.xxx * whaleMap(p + e.xxx));
  }

  // --- what it looks like ----------------------------------------------------------

  // The whale along a ray, solid: its colour and whether it is there (a), and
  // how far off in metres. 'lim' is how far the nearest thing already seen is.
  vec4 whaleLook (vec3 ro, vec3 rd, float lim, out float dist) {
    dist = 1e5;
    vec3  o  = ro - gWc;
    vec3  oL = vec3(dot(o, gWr), dot(o, gWu), dot(o, gWf)) / gWs;
    vec3  dL = vec3(dot(rd, gWr), dot(rd, gWu), dot(rd, gWf));

    // The bounding sphere first: most of the screen pays for this and no more.
    float b = dot(oL, dL);
    float h = b * b - dot(oL, oL) + 17.0 * 17.0;
    if (h < 0.0) return vec4(0.0);
    float sh = sqrt(h);
    float t  = max(-b - sh, 0.0);
    if (-b + sh < 0.0 || t * gWs > lim) return vec4(0.0);

    float tEnd = -b + sh;
    bool  hit  = false;
    for (int i = 0; i < 28; i++) {
      float d = whaleMap(oL + dL * t);
      if (d < 0.025 + 0.0007 * t) { hit = true; break; }
      t += d;
      if (t > tEnd) break;
    }
    if (!hit || t * gWs > lim) return vec4(0.0);

    vec3  pL = oL + dL * t;
    vec3  nL = whaleNormal(pL, t);
    vec3  n  = gWr * nL.x + gWu * nL.y + gWf * nL.z;
    dist = t * gWs;

    // Slate on the back, paler under the throat and belly; the throat is
    // grooved lengthwise, the fins are the pale of a flipper, and the jaw's
    // line runs back from the nose.
    float belly  = smoothstep(0.0, -0.55, nL.y);
    float throat = smoothstep(-0.5, 2.0, pL.z) * smoothstep(-0.2, -0.6, nL.y);
    float groove = 0.5 + 0.5 * sin(pL.x * 3.1 + 0.15 * pL.z);
    float flip   = smoothstep(3.3, 3.9, abs(pL.x)) * step(-4.0, pL.z) * step(pL.z, 9.0);
    float mouth  = 1.0 - smoothstep(0.0, 0.14, abs(pL.y + 0.55 + 0.12 * (11.0 - pL.z) - 0.25 * smoothstep(3.0, 0.0, abs(pL.x) - 1.6)));
    mouth *= step(2.0, pL.z) * smoothstep(0.0, 1.0, abs(pL.x) - 0.2);
    float mott   = vnoise(pL.xz * 0.45 + pL.y * 0.3);
    vec3  base   = vec3(0.3, 0.4, 0.6);
    base = mix(base, vec3(0.5, 0.58, 0.78) * (0.8 + 0.5 * groove), max(belly, throat) * 0.8);
    base = mix(base, vec3(0.55, 0.62, 0.78), 0.8 * flip);
    base *= 0.8 + 0.4 * mott;
    base *= 1.0 - 0.8 * mouth;

    // The air lights it from every side, the tears from above; a rim against the sky.
    float up   = 0.5 + 0.5 * n.y;
    float dif  = max(dot(n, SUN), 0.0);
    float rim  = sat(1.0 - dot(n, -rd));
    rim = rim * rim * rim;
    vec3  col  = base * (uAir.rgb * (0.9 + 1.6 * up) * 0.55 + uSun * 0.045 * dif);
    col += (uAir.rgb * 1.6 + uSun * 0.03) * rim * (0.35 + 0.65 * up);
    col += vec3(0.3, 0.22, 0.55) * uPulse.y * (0.06 + 0.2 * up) * (0.4 + base * 4.0);
    col += TEAL * 0.004 * sat(-n.y);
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
    vec3  right = normalize(cross(gFwd, vec3(0.0, 1.0, 0.0)));

    if (g <= 0.0) {
      vec4 w = whaleLook(ro, rd, reach, dist);
      if (w.a < 0.5) return col;
      if (dist < reach) reach = dist;
      return mix(col, w.rgb, farVis(dist));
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
    vec3  rm = normalize(rd + right * (dx / 0.9));
    vec3  ra = normalize(rd + right * ((dx + sp) / 0.9));
    vec3  rb = normalize(rd + right * ((dx - sp) / 0.9));
    vec4  wm = whaleLook(ro, rm, reach, dm);
    vec4  wa = whaleLook(ro, ra, reach, da);
    vec4  wb = whaleLook(ro, rb, reach, db);
    float am = wm.a * live * (1.0 - whaleMissing(fc, tq, g, 0.0));
    float aa = wa.a * live * (1.0 - whaleMissing(fc, tq, g, 1.0));
    float ab = wb.a * live * (1.0 - whaleMissing(fc, tq, g, 2.0));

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

    if (am > 0.5 && dm < reach) reach = dm;
    return mix(col, c, am * farVis(dm));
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
// the bounding sphere: at most 28 steps of its small field (a profile, a jaw, a
// fin, a dorsal and the flukes: five shapes, no noise), four taps for the
// normal, one noise tap. The glitch, about a second in a whale's life, pays
// that three times over and some hashes. Nothing under a roof.
