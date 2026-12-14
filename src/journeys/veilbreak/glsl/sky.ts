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

  // The veil from below: a skin, veined, and torn. The tear a shaft comes down
  // from is where its light would land, moved up the light's own slope.
  vec3 veilAt (vec3 ro, vec3 rd) {
    vec3 col = airAt(rd);
    if (rd.y < 0.015) return col;
    float s    = (VEIL_Y - ro.y) / rd.y;
    vec2  v    = ro.xz + rd.xz * s;
    // A tear is not a clean cut: its edge is pulled about.
    vec2  w    = v + 7.0 * (vec2(vnoise(v * 0.028), vnoise(v * 0.028 + 31.0)) - 0.5);
    float m    = tears(w - SUN.xz * (VEIL_Y / SUN.y));
    float halo = gHalo;
    float skin = fbm2(v * 0.011 + vec2(0.0, gT * 0.006));
    float vein = 1.0 - abs(2.0 * fbm2(v * 0.027 + 11.0) - 1.0);
    vein *= vein; vein *= vein; vein *= vein;
    vec3 under = uAir.rgb * (0.25 + 0.75 * skin);
    under += vec3(0.22, 0.09, 0.42) * vein * (0.04 + 0.4 * uRot.x + 2.0 * uPulse.y);
    // The skin round a tear is lit through, and its lips by what is behind it.
    under += uSun * (0.08 + 0.45 * skin) * halo;
    under += uSun * 0.35 * smoothstep(0.0, 0.4, m);
    under  = mix(under, uSun * 3.6, smoothstep(0.3, 0.95, m));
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

// perf: closed forms, once a pixel and only where the march found nothing: the
// veil is one tear's cell and eight noise taps (two for its warp, two fbm2; six
// on the light build), the tide six for its normal and then a veil of its own,
// mirrored. No march.
