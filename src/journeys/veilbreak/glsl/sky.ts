// What is past the march: the air, the veil and its tears, the black tide.
// Closed forms along the ray, none of it in the map.

/**
 * The water's swell, for the tide, the pools on the floor (light.ts) and the
 * wet pass (wet.ts), which must see the same ripples in the same place.
 * Needs vnoise and gT.
 */
export const tideGlsl = /* glsl */`
  // Slow, heavy water: a normal from two crossing swells and a finer chop.
  vec3 tideNormal (vec2 x, float t) {
    float e  = 0.35;
    vec2  w  = x * 0.11 + vec2(gT * 0.05, gT * 0.03);
    vec2  c  = x * 0.6 + vec2(-gT * 0.11, gT * 0.07);
    float h  = vnoise(w) + 0.22 * vnoise(c);
    float hx = vnoise(w + vec2(e * 0.11, 0.0)) + 0.22 * vnoise(c + vec2(e * 0.6, 0.0));
    float hz = vnoise(w + vec2(0.0, e * 0.11)) + 0.22 * vnoise(c + vec2(0.0, e * 0.6));
    // Flatter with distance: a far swell is below a pixel.
    float k = 0.55 / (1.0 + 0.012 * t);
    return normalize(vec3((h - hx) * k / e * 2.0, 1.0, (h - hz) * k / e * 2.0));
  }
`

export const skyGlsl = /* glsl */`
  // The air's own colour along a direction: what distance turns everything
  // into. Paler at the horizon, and it glows round where the light comes from.
  vec3 airAt (vec3 rd) {
    vec3  col = uAir.rgb * (1.2 - 0.55 * sat(rd.y * 1.5));
    float g   = max(dot(rd, SUN), 0.0);
    col += uSun * 0.004 * g * g;
    // Lightning lifts all of it for an instant.
    col += vec3(0.3, 0.22, 0.55) * uPulse.y * (0.05 + 0.08 * sat(rd.y));
    return col;
  }

  // The veil from below, as something wet gives it back: a skin, veined, and
  // lit where a tear has opened. The tear a shaft comes down from is where
  // its light would land, moved up the light's own slope. What is seen of the
  // veil itself is veilSeen, which draws the fractures; a reflection is
  // rippled or blurred, and takes them as their light.
  vec3 veilAt (vec3 ro, vec3 rd) {
    vec3 col = airAt(rd);
    if (rd.y < 0.015) return col;
    float s    = (VEIL_Y - ro.y) / rd.y;
    vec2  v    = ro.xz + rd.xz * s;
    float m    = tears(v - SUN.xz * (VEIL_Y / SUN.y));
    float halo = gHalo;
    float skin = fbm2(v * 0.011 + vec2(0.0, gT * 0.006));
    float vein = 1.0 - abs(2.0 * fbm2(v * 0.027 + 11.0) - 1.0);
    vein *= vein; vein *= vein; vein *= vein;
    vec3 under = uAir.rgb * (0.25 + 0.75 * skin);
    under += vec3(0.22, 0.09, 0.42) * vein * (0.04 + 0.4 * uRot.x + 2.0 * uPulse.y);
    under += uSun * (0.08 + 0.45 * skin) * halo;
    under += uSun * 0.35 * smoothstep(0.0, 0.4, m);
    under  = mix(under, uSun * 3.6, smoothstep(0.3, 0.95, m));
    return mix(col, under, exp(-s * 0.0055) * smoothstep(0.015, 0.11, rd.y));
  }

  // --- the fractures -----------------------------------------------------------------

  // A triangle wave between -1 and 1, of period 1: what a torn edge is kinked to.
  float zag (float u) { return abs(fract(u) - 0.5) * 4.0 - 1.0; }

  // How much of a pixel a line of half-width w covers at d from its middle.
  // One finer than a pixel is drawn a pixel wide and as much fainter, so a
  // hairline far off does not break up as the walk moves.
  float hairOf (float d, float w, float px) {
    float hw = max(w, 0.5 * px);
    return sat(0.5 + (hw - d) / px) * min(w / hw, 1.0);
  }

  // The line a fracture runs along, in its own frame: how far off the straight
  // it is at x. Kinked at three sizes, as anything is that tore and was not cut.
  float crackLine (float x, float seed) {
    return 2.4 * zag(x / 23.0 + seed) + 0.9 * zag(x / 7.3 + seed * 3.1) + 0.3 * zag(x / 2.6 + seed * 7.7);
  }

  // What the fractures are at a place, gathered over the cells asked (crack):
  //   gCrack    x metres to the nearest opening's edge, less than nought inside it
  //             (the nearest of all their edges, so two that cross are one hole);
  //             y how much of the pixel a hairline covers; z how lit that hairline
  //             is; w the flare at a tip that is tearing on
  //   gCrackAt  the nearest fracture's own frame: x along it, y off its line, z
  //             how far open it is, w its number
  //   gCrackSun how squarely the +y side of that fracture faces where the light
  //             comes from, -1..1: one lip of a tear is lit and the other is not
  vec4  gCrack;
  vec4  gCrackAt;
  float gCrackOff;
  float gCrackSun;

  // One cell's fracture at q (the floor's frame, as tears takes it), px how
  // wide a pixel is there. The opening is tearOf's slash, drawn as what it is:
  // about a kinked line, widest in the middle and pointed at its ends, each
  // lip ragged in its own way. The hairline runs on from both ends of it, up
  // to 85 m from the middle, and is there before the veil opens along it;
  // three forks leave it, each once the tip has passed where it leaves, 8 to
  // 30 m long and kinked. All of it stays within 92 m of the middle of the
  // tear along either axis, which is why the four cells about a place are all
  // that need asking.
  void crack (vec2 id, vec2 q, float px) {
    vec2 c, dir, size;
    float a    = min(tearOf(id, c, dir, size), 1.0);
    vec3  life = gTear;
    if (life.x <= 0.0) return;
    vec2  d    = q - id * TEAR - c;
    d          = vec2(dot(d, dir), dir.x * d.y - dir.y * d.x);
    float seed = life.z * 57.0;
    float run  = 85.0 * life.x * sqrt(life.x);
    float Lp   = max(run * (0.75 + 0.25 * fract(seed * 1.7)), a > 0.0 ? size.x * 1.08 : 0.0);
    float Ln   = max(run * (0.75 + 0.25 * fract(seed * 2.9)), a > 0.0 ? size.x * 1.08 : 0.0);
    if (abs(d.y) > 34.0 || d.x > Lp + 6.0 || d.x < -Ln - 6.0) return;

    float y    = d.y - crackLine(d.x, seed);
    float tipD = d.x > 0.0 ? Lp - d.x : Ln + d.x;

    // The opening.
    float u    = d.x / size.x;
    float gap  = 1e5;
    if (a > 0.0) {
      float uc   = min(abs(u), 1.0);
      float rag  = y > 0.0 ? 0.3 * zag(d.x / 3.7 + seed * 11.0) + 0.13 * zag(d.x / 1.1 + seed * 5.0)
                           : 0.3 * zag(d.x / 4.3 + seed * 17.0) + 0.13 * zag(d.x / 0.9 + seed * 2.0);
      float prof = 1.0 - uc * uc;
      float w    = 1.15 * size.y * (0.2 + 0.8 * sqrt(a)) * prof * sqrt(sqrt(prof)) * (1.0 + rag);
      gap = abs(u) < 1.0 ? (abs(y) - w) / 1.3 : length(vec2(abs(d.x) - size.x, y));
    }

    // The hairline, and the light that leaks along it: most beside the opening, none at its tip.
    float hc   = hairOf(abs(y) / 1.3, 0.1 + 0.3 * sat(tipD / 30.0), px) * smoothstep(0.0, 3.0, tipD);
    float off  = abs(y);
    for (int i = 0; i < 3; i++) {
      float hb = hash11(seed * 91.0 + float(i) * 13.7);
      float xb = mix(-Ln, Lp, 0.1 + 0.8 * fract(hb * 7.3));
      float lb = (8.0 + 22.0 * fract(hb * 3.9)) * sat((xb > 0.0 ? Lp - xb : Ln + xb) / 12.0);
      if (lb < 0.5) continue;
      float an = (hb < 0.5 ? -1.0 : 1.0) * (0.5 + 0.55 * fract(hb * 11.3));
      vec2  bd = vec2((xb < 0.0 ? -1.0 : 1.0) * cos(an), sin(an));
      vec2  o  = vec2(d.x - xb, d.y - crackLine(xb, seed));
      float bu = dot(o, bd);
      if (bu < 0.0 || bu > lb) continue;
      float bv = bd.x * o.y - bd.y * o.x - (1.1 * zag(bu / 9.0 + hb * 5.0) + 0.35 * zag(bu / 2.9 + hb * 9.0) - 1.1 * zag(hb * 5.0) - 0.35 * zag(hb * 9.0));
      hc  = max(hc, hairOf(abs(bv) / 1.2, 0.06 + 0.16 * sat((lb - bu) / 15.0), px) * smoothstep(0.0, 2.5, lb - bu));
      off = min(off, abs(bv) + 2.0);
    }
    // What leaks along it is white only beside the opening; further out it is the veil's own violet, and faint.
    float lit   = a * exp(-max(abs(d.x) - size.x, 0.0) / 9.0) + 2.0 * life.y * exp(-tipD / 25.0);
    float flare = life.y * exp(-(tipD * tipD + y * y) / 30.0);

    if (gap < gCrack.x) gCrack.x = gap;
    if (hc > gCrack.y) { gCrack.y = hc; gCrack.z = lit; }
    gCrack.w = max(gCrack.w, flare);
    float near = min(max(gap, 0.0), off);
    if (near < gCrackOff) { gCrackOff = near; gCrackAt = vec4(d.x, y, a, seed); gCrackSun = dot(vec2(-dir.y, dir.x), normalize(SUN.xz)); }
  }

  // The veil from below, seen: a skin, veined, and fractured. The skin round
  // an opening is pulled toward it, streaked across the lip and bruised, and
  // lit through; the lip is its own thickness turned to the light, a thin pale
  // edge, frayed into the opening; and through the opening is the light, with
  // something large moving behind it. A hairline is a dark crease with light
  // leaking along it, and where a fracture is tearing on, its tip flares.
  vec3 veilSeen (vec3 ro, vec3 rd) {
    vec3 col = airAt(rd);
    if (rd.y < 0.015) return col;
    float s    = (VEIL_Y - ro.y) / rd.y;
    vec2  v    = ro.xz + rd.xz * s;
    vec2  q    = v - SUN.xz * (VEIL_Y / SUN.y);
    // A pixel on the veil, which lies away from the eye: wider the lower it is seen.
    float px   = s * gPx * inversesqrt(max(rd.y, 0.05));
    gCrack     = vec4(1e5, 0.0, 0.0, 0.0);
    gCrackAt   = vec4(0.0);
    gCrackOff  = 1e5;
    gCrackSun  = 0.0;
    vec2  b    = floor(q / TEAR - 0.5);
    crack(b, q, px);
    crack(b + vec2(1.0, 0.0), q, px);
    crack(b + vec2(0.0, 1.0), q, px);
    crack(b + vec2(1.0, 1.0), q, px);

    float gap  = gCrack.x;
    float open = gCrackAt.z;
    float skin = fbm2(v * 0.011 + vec2(0.0, gT * 0.006));
    float vein = 1.0 - abs(2.0 * fbm2(v * 0.027 + 11.0) - 1.0);
    vein *= vein; vein *= vein; vein *= vein;
    vec3 under = uAir.rgb * (0.25 + 0.75 * skin);
    under += vec3(0.22, 0.09, 0.42) * vein * (0.04 + 0.4 * uRot.x + 2.0 * uPulse.y);

    // The skin round a wound: pulled, bruised, lit through.
    float near = exp(-max(gap, 0.0) * 0.14);
    float pull = vnoise(vec2(gCrackAt.x * 0.9 + gCrackAt.w, gCrackAt.y * 0.07));
    under *= 1.0 - near * (0.3 + 0.4 * pull) * step(gap, 1e4);
    under += uSun * (0.05 + 0.4 * skin * (0.4 + 0.6 * pull)) * near * near * open;
    under += VIOLET * 0.25 * near * near * near * (0.2 + 0.8 * uRot.x) * smoothstep(0.55, 0.8, vnoise(vec2(gCrackAt.x * 0.21, gCrackAt.w)));

    // Its lips. The skin has a thickness and has curled back from the cut: the
    // lip that faces the light shows its pale underside, the other is in its
    // own shadow, and behind both the swollen edge is dark against the glow.
    float face = 0.5 + 0.5 * (gCrackAt.y < 0.0 ? -1.0 : 1.0) * gCrackSun;
    float lw   = max(0.45, 1.2 * px);
    float band = smoothstep(0.0, 0.5 * lw, gap) * (1.0 - smoothstep(1.0, 2.2 + 3.0 * (1.0 - face), gap));
    under *= 1.0 - (0.4 + 0.5 * (1.0 - face)) * band * (0.3 + 0.7 * open);
    float lip  = (1.0 - smoothstep(0.35 * lw, lw, gap)) * step(0.0, gap);
    under = mix(under, uSun * vec3(1.0, 0.9, 0.86) * (0.5 + 0.7 * skin), 0.85 * lip * (0.3 + 0.7 * open) * (0.15 + 0.85 * face));
    float fray = 1.0 - smoothstep(0.05, 0.13 + 0.25 * px, abs(fract(gCrackAt.x * 0.6 + 2.0 * vnoise(vec2(gCrackAt.x * 0.23, gCrackAt.w + 3.0 * step(0.0, gCrackAt.y)))) - 0.5));
    fray *= smoothstep(1.7, 0.1, -gap) * (1.0 - smoothstep(0.25, 0.7, px));

    // The light through it, and what moves behind: slow, and large.
    float back  = smoothstep(0.4, 0.8, vnoise(v * 0.03 + vec2(gT * 0.07, -gT * 0.05)));
    vec3  light = uSun * 3.6 * (1.0 - 0.7 * back) * (0.6 + 0.4 * sat(-gap / 2.0));
    light = mix(light, under * 0.6 + uSun * 0.4, 0.85 * fray);
    float in_   = smoothstep(0.5 * px, -0.5 * px, gap);
    under = mix(under, light, in_);

    // A hairline: a crease in the skin, and what leaks along it, which is
    // the veil's own violet until it is beside an opening; and a tip that is
    // tearing on flares.
    float hot = sat(gCrack.z);
    under *= 1.0 - 0.7 * gCrack.y * (1.0 - in_);
    under += mix(vec3(0.3, 0.13, 0.6) * (0.5 + 1.5 * uRot.x + 3.0 * uPulse.y), uSun * 2.6, hot) * gCrack.y * (1.0 - in_);
    under += (uSun * 2.5 + VIOLET * 1.5) * gCrack.w;
    return mix(col, under, exp(-s * 0.0055) * smoothstep(0.015, 0.11, rd.y));
  }

  // --- the black tide ----------------------------------------------------------------

  ${tideGlsl}
  // The tide where the ray meets it, t metres out: black, and a mirror for the
  // veil, or for the whole city where the wet pass may find it in the picture
  // (wet.ts). It takes the light of a tear as a path of broken glints.
  vec3 tideAt (vec3 ro, vec3 rd, float t) {
    vec3  p   = ro + rd * t;
    vec3  n   = tideNormal(p.xz, t);
    vec3  r   = reflect(rd, n);
    r.y       = abs(r.y);
    float fre = 0.04 + 0.96 * pow(clamp(1.0 - dot(n, -rd), 0.0, 1.0), 5.0);
    vec3  col = vec3(0.004, 0.005, 0.007);
    if (gSsr < 0.5) col += veilAt(p, r) * fre;
    gWet   = fre * gSsr;
    gPlane = 1.0;
    float lit  = leak(p);
    float spec = pow(max(dot(r, SUN), 0.0), 90.0);
    col += uSun * spec * lit * 6.0;
    return col;
  }
`

// perf: closed forms, once a pixel and only where the march found nothing. The
// veil seen is the four cells about the place (four hashes and an exponential
// each; a cell whose fracture reaches the place adds its kinked line, two
// ragged lips and three forks, a hash and five triangle waves apiece) and nine
// noise taps (two fbm2, the pull, the fray, what moves behind; seven on the
// light build). A reflection takes one cell and two fbm2. The tide is six
// taps for its normal and then a veil of its own, mirrored. No march.
