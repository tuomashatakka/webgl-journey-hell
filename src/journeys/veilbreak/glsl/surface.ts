// How a surface gives light back, for light.ts's shade: one microfacet
// lobe for every dielectric the city is made of, what the surround gives back
// over the whole lobe, how much of it a crevice lets out, the relief of what
// is built, and the room behind a lit window. Shading only: nothing here asks
// the map.

export const surfaceGlsl = /* glsl */`
  // --- how a surface gives light back ------------------------------------------------------

  // Everything here is a dielectric (wet concrete, water, skin, the black:
  // F0 0.04) with microfacets: GGX, Smith's visibility as Hammon approximates
  // it, and Schlick's Fresnel. What a light from l gives toward v, times n.l,
  // for a roughness a (the perceptual one squared): a light that lights a
  // matte surface by E gives E * PI * ggx.
  float ggx (vec3 n, vec3 v, vec3 l, float a) {
    float nl = sat(dot(n, l));
    if (nl <= 0.0) return 0.0;
    vec3  h  = normalize(l + v);
    float nv = max(dot(n, v), 1e-3);
    float nh = sat(dot(n, h));
    float a2 = a * a;
    float dd = nh * nh * (a2 - 1.0) + 1.0;
    float vs = 0.5 / (nl * (nv * (1.0 - a) + a) + nv * (nl * (1.0 - a) + a));
    float x  = 1.0 - sat(dot(v, h));
    float x2 = x * x;
    return a2 / (PI * dd * dd) * vs * (0.04 + 0.96 * x2 * x2 * x) * nl;
  }

  // What the surround gives back over the whole lobe, for a perceptual
  // roughness pr at n.v: the split sum's second factor, in Karis's analytic
  // fit, for F0 0.04. Head on it is a twenty-fifth; grazing, nearly all of it.
  float envBrdf (float pr, float ndv) {
    vec4  c  = pr * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
    float a4 = min(c.x * c.x, exp2(-9.28 * ndv)) * c.x + c.y;
    vec2  ab = vec2(-1.04, 1.04) * a4 + c.zw;
    return 0.04 * ab.x + ab.y;
  }

  // How much of a reflection a crevice lets out (Lagarde): the occlusion
  // taken as a cone, tighter the smoother the surface.
  float specOcc (float ndv, float ao, float pr) {
    return sat(pow(max(ndv + ao, 0.0), exp2(-16.0 * pr - 1.0)) - 1.0 + ao);
  }

  // What is behind a lit window: a room the size of the window's cell (2.5 m
  // wide, 3.1 m high) and 3.4 m deep, its walls, floor and ceiling found along
  // the ray in closed form, so it has depth and turns as the walk goes by. f
  // is where in its cell the ray meets the glass, d the ray in the cell's own
  // frame (along, up, in), h the room's own number. How the lamp leaves what
  // is seen, about 0..1: a lamp under the ceiling, pale walls, a darker floor,
  // and something standing against the back wall.
  float roomBehind (vec2 f, vec3 d, float h) {
    vec3  s  = vec3(f.x * 2.5, f.y * 3.1, 0.0);
    vec3  bx = vec3(2.5, 3.1, 3.4);
    d        = vec3(d.x < 0.0 ? min(d.x, -1e-4) : max(d.x, 1e-4), d.y < 0.0 ? min(d.y, -1e-4) : max(d.y, 1e-4), max(d.z, 1e-4));
    vec3  tt = (step(0.0, d) * bx - s) / d;
    float tm = min(tt.x, min(tt.y, tt.z));
    vec3  q  = s + d * tm;
    vec3  lp = vec3(0.7 + 1.1 * hash11(h * 3.1), 2.75, 1.1 + 1.6 * hash11(h * 5.7));
    vec3  lv = lp - q;
    float li = 0.25 + 1.6 / (1.0 + 0.9 * dot(lv, lv));
    float al = 0.55 + 0.25 * hash11(h * 7.9);
    if (tm == tt.y) al = d.y < 0.0 ? 0.22 + 0.1 * hash11(h * 2.3) : 0.8;
    else if (tm == tt.z) {
      // Against the back wall: a cupboard, a shelf, a bed's end; dark against the paint.
      float cx = 0.4 + 1.7 * hash11(h * 4.3);
      float cw = 0.3 + 0.5 * hash11(h * 6.1);
      float ch = 0.5 + 1.3 * hash11(h * 8.7);
      al *= 1.0 - 0.75 * step(abs(q.x - cx), cw) * step(q.y, ch);
    }
    else li *= 0.8;
    // The corners are darker, and so is what is deep in the room.
    vec3  e  = min(q, bx - q);
    float cn = smoothstep(0.0, 0.35, min(min(e.x, e.y), e.z) + 0.1 * step(tm, tt.z - 1e-3));
    return al * li * (0.65 + 0.35 * cn) / (1.0 + 0.08 * tm);
  }

  // A facade's face: a ledge at every floor, the dirt run down from every
  // sill in streaks, the whole of it weathered in patches, and its windows:
  // two panes and a mullion, and behind each lit one a room. Which face it is
  // decides which way they run. 'hung' is 1 for one let down out of the veil,
  // most of whose rooms are lit. Darkens base, glazes gloss, says in sheer how
  // much of it is glass, and returns the windows' light.
  vec3 facade (vec3 p, vec3 n, vec3 rd, float t, float px, float tag, float hung, inout vec3 base, inout float gloss, out float sheer) {
    vec2  g    = (abs(n.x) > abs(n.z) ? vec2(p.z, p.y) : vec2(p.x, p.y)) / vec2(2.5, 3.1);
    vec2  id   = floor(g);
    vec2  f    = fract(g);
    float far  = smoothstep(50.0, 120.0, t);
    base *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.07, f.y)) * (1.0 - far);
    // What the rain has done to it: dirt run down from every sill in
    // streaks, and the whole face weathered in patches.
    float sill = smoothstep(0.36, 0.2, f.y) * smoothstep(0.1, 0.2, f.x) * smoothstep(0.9, 0.8, f.x);
    float run  = vnoise(vec2(g.x * 9.0, p.y * 0.35 + 3.0 * vnoise(vec2(g.x * 2.0, p.y * 0.05))));
    base *= (1.0 - 0.45 * sill * smoothstep(0.35, 0.8, run) * (1.0 - far)) * (0.78 + 0.44 * vnoise(vec2(g.x * 0.7, p.y * 0.08) + tag));
    float pane = smoothstep(0.12, 0.16, f.x) * (1.0 - smoothstep(0.84, 0.88, f.x)) * smoothstep(0.34, 0.38, f.y) * (1.0 - smoothstep(0.76, 0.8, f.y))
               * smoothstep(0.012, 0.03, abs(f.x - 0.5));
    float h    = hash21(id + tag * 53.0);
    // A floor is lit or it is not, most of it: then a window here and there. Fewer every lap, and the sheds have theirs high up only.
    float flr  = hash11(id.y * 7.0 + tag * 131.0);
    float on   = step(0.82 + 0.17 * uRot.x - 0.3 * step(0.72, flr) - 0.42 * hung, h) * (tag > 2.5 ? step(9.5, p.y) : 1.0);
    on *= 1.0 - 0.7 * step(0.965, h) * step(0.5, hash11(floor(gT * 4.0) + h * 91.0));
    // The lamp in the room: a tube's cold white, the teal the city is lit
    // in, or a bulb's amber, strong or not; now and then, red.
    float lamp = hash21(id + 9.0);
    float kind = hash21(id + 17.0);
    vec3  hueW = kind < 0.45 ? mix(TEAL, vec3(0.8, 0.95, 1.0), 0.55) : kind < 0.75 ? mix(TEAL, vec3(0.3, 0.9, 0.95), lamp) : vec3(1.0, 0.58, 0.28);
    hueW = mix(hueW, RED, step(0.985, h));
    // What is in the room, seen through the glass with its depth, and a
    // blind part way down that the lamp shows through.
    float lit = 0.0;
    if (on * pane * (1.0 - far) > 0.0) {
      vec3  ax  = abs(n.x) > abs(n.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
      vec3  inw = abs(n.x) > abs(n.z) ? vec3(-sign(n.x), 0.0, 0.0) : vec3(0.0, 0.0, -sign(n.z));
      float bl  = 0.78 - 0.4 * hash21(id + 5.0) * step(0.35, hash21(id + 23.0));
      float fab = 0.75 + 0.25 * sin(f.x * 90.0) * (1.0 - smoothstep(0.003, 0.01, px));
      lit = f.y > bl ? 0.55 * fab : roomBehind(f, vec3(dot(rd, ax), rd.y, dot(rd, inw)), h * 97.0 + id.x);
    }
    // A pane far off is less than a pixel: it goes to its mean before it can crawl.
    vec3 glow = hueW * mix(pane * on * lit * (0.2 + 0.8 * lamp * lamp) * 1.3, 0.018 * (1.0 - uRot.x), far);
    base  = mix(base, vec3(0.012), pane * (1.0 - far));
    gloss = mix(gloss, 0.9, pane * (1.0 - far));
    sheer = pane * (1.0 - far);
    return glow;
  }

  // The relief of what is built: lumps a hand across and pitting finer than a
  // fingertip, as the slope they give the normal along the surface (n is
  // taken off). Each goes to its mean before a pixel is wider than a fifth of
  // it: a slope finer than the picture crawls as the walk moves.
  vec3 reliefOf (vec3 p, vec3 n, float px) {
    float kc = 0.045 * (1.0 - smoothstep(0.035, 0.14, px));
    float kf = 0.016 * (1.0 - smoothstep(0.01, 0.035, px));
    vec3  g  = vec3(0.0);
    if (kc > 0.0) {
      vec3  q = p * 1.9;
      float h = vnoise3(q);
      g += kc * 12.7 * (vec3(vnoise3(q + vec3(0.15, 0.0, 0.0)), vnoise3(q + vec3(0.0, 0.15, 0.0)), vnoise3(q + vec3(0.0, 0.0, 0.15))) - h);
    }
    if (kf > 0.0) {
      vec3  q = p * 7.3 + 3.1;
      float h = vnoise3(q);
      g += kf * 48.7 * (vec3(vnoise3(q + vec3(0.15, 0.0, 0.0)), vnoise3(q + vec3(0.0, 0.15, 0.0)), vnoise3(q + vec3(0.0, 0.0, 0.15))) - h);
    }
    return g - n * dot(g, n);
  }
`

// perf: once a hit. ggx is a dozen multiplies a light (the tear, each clutch,
// the chute's lamps); envBrdf and specOcc a handful each; reliefOf up to eight
// vnoise3 (none past a fifth of a metre a pixel), and roomBehind a box
// intersection and a few hashes, only in a lit pane within 120 m.
