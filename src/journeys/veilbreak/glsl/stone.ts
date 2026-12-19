// Stone, for the shade (light.ts): what a thing that has cracked through is
// cracked into, and stone that is dressed and laid.

export const stoneGlsl = /* glsl */`
  // How near u is to the edge of its cell in a field of scattered points, 0
  // on the edge: what a thing that has cracked through is cracked into.
  float crackle (vec2 u) {
    vec2  i  = floor(u);
    vec2  f  = fract(u);
    float f1 = 8.0, f2 = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2  g = vec2(float(x), float(y));
        vec2  o = g + vec2(hash21(i + g), hash21(i + g + 37.0)) - f;
        float d = dot(o, o);
        if (d < f1) { f2 = f1; f1 = d; }
        else if (d < f2) f2 = d;
      }
    }
    return sqrt(f2) - sqrt(f1);
  }

  // Stone that is dressed and laid, block by block: what the portals, the
  // concourse's mouths and its arcade, and the long span's pylons are built
  // of (tag x MASON). In the ring of an arch the joints are the voussoirs',
  // toward the ring's own centre; everywhere else it is coursed, 0.62 m to a
  // course and 1.24 m to a block, the joints of one course broken over the
  // next. No two blocks are a tone, a joint is dark and at least a pixel
  // wide, and the arris beside it is worn a little pale. Gone to its mean by
  // 90 m.
  vec3 ashlar (vec3 p, vec3 n, float zw, float ch, float t, float grime, float fine) {
    // The ring the point may be in: o from the ring's centre (o.y over o.x is
    // the angle the voussoirs divide), its inner radius, its depth, and the
    // angle of one voussoir.
    vec2  o  = vec2(1.0, 0.0);
    float ri = -1.0, th = 0.0, da = 1.0;
    float gate = min(abs(zw - Z2), abs(zw - Z5));
    float cz   = mod(zw, CELL) - 0.5 * CELL;
    if (gate < 1.8) {
      if (p.y > 7.5) { o = vec2(abs(p.x) + 1.2, p.y - 7.5); ri = 8.1; th = 2.6; da = 0.158; }
    }
    else if (min(zw, LAP - zw) < 1.8) { o = vec2(p.y + 12.11, p.x); ri = 19.51; th = 0.9; da = 0.041; }
    else if (abs(zw - Z1) < 1.8)      { o = vec2(p.y + 2.32, p.x); ri = 10.12; th = 0.9; da = 0.079; }
    else if (ch > 3.5 && ch < 4.5) {
      float yr = p.y - 38.5 * step(33.0, p.y);
      if (yr > 13.5) { o = vec2(abs(p.x) + 0.62, yr - 13.5); ri = 8.52; th = 1.4; da = 0.16; }
    }
    else if (ch < 0.5 && abs(abs(cz) - 8.0) < 0.6) {
      if (abs(p.x) < 10.5) { o = vec2(p.y + 22.73, p.x); ri = 31.53; th = 0.7; da = 0.0222; }
      else                 { o = vec2(p.y + 6.7, abs(p.x) - 17.75); ri = 15.5; th = 0.7; da = 0.0452; }
    }
    float rr = length(o);
    float dj, id;
    if (ri > 0.0 && rr > ri - 0.1 && rr < ri + th + 0.03) {
      float fa = atan(o.y, o.x) / da;
      id = floor(fa) + 91.0;
      dj = min(rr * da * (0.5 - abs(fract(fa) - 0.5)), ri + th - rr);
    }
    else {
      float row = floor(p.y / 0.62);
      float u   = (abs(n.x) > abs(n.z) ? zw : p.x) / 1.24 + 0.5 * mod(row, 2.0) + 0.21 * hash11(row + 7.0);
      id = floor(u) * 7.0 + row * 13.0;
      dj = abs(n.y) > 0.7 ? 1.0 : min(0.62 * (0.5 - abs(fract(p.y / 0.62) - 0.5)), 1.24 * (0.5 - abs(fract(u) - 0.5)));
    }
    float w    = 0.011 + 0.0012 * t;
    float far  = 1.0 - smoothstep(45.0, 90.0, t);
    float tone = mix(0.5, hash11(id * 1.37 + 5.0), far);
    vec3  col  = vec3(0.31, 0.29, 0.26) * (0.5 + 0.7 * grime) * (0.78 + 0.44 * tone) * (0.85 + 0.3 * fine);
    col *= 1.0 + 0.14 * far * smoothstep(2.0 * w, 4.0 * w, dj) * (1.0 - smoothstep(4.0 * w, 9.0 * w, dj));
    return col * (1.0 - 0.62 * far * (1.0 - smoothstep(w, 2.0 * w, dj)));
  }
`

// perf: shade-side, once a pixel at the most: crackle is nine hashes of a
// cell's neighbours, ashlar one atan or one course and a hash.
