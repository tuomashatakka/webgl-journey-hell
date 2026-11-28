// THE LOOP LINE — a city block's walls and roof, for the WINDOWS mode of the
// surface shader in world.ts. A block is one box scaled per instance; its
// size (vSize) lays the facade out in metres, so a window grid is centred on
// its wall with a plain pier at each corner instead of being cut by the edge.
//
// Every wall has a ground floor of shopfronts under fascias, storeys above
// it, and a parapet under a coping. A brick block has punched windows with a
// stone sill and lintel; a panel block has wide windows between slab edges.
// Lit rooms are brighter under their ceilings and some have a blind drawn,
// which glows dimmer and warmer. The roof is dark felt inside a coping.
// Past about a pixel a cell, the grid is shown as its mean.
//
// The machine hall's gable, which the viaduct runs into, is profiled sheet
// over a concrete plinth: a darker lower band, a joint every sheet length, a
// louvre band for the plant behind it with run-off under it, flashings at the
// corners and the eaves, and a red obstruction lamp at each top corner.

export const FACADE_GLSL = /* glsl */`
float box01 (vec2 q, vec2 lo, vec2 hi, vec2 aa) {
  vec2 a = smoothstep(lo - aa, lo + aa, q) * (1.0 - smoothstep(hi - aa, hi + aa, q));
  return a.x * a.y;
}

// p and n are the box's local position (metres, y up from the street) and
// normal; brick selects the punched facade. Returns the emitted light.
vec3 facade (inout Surface s, vec3 p, vec3 n, vec3 size, float seed, float brick, float litFrac) {
  vec3 an = abs(n);
  float xFace = step(an.z, an.x);
  float W = mix(size.x, size.z, xFace);
  float H = size.y;
  vec2 f = vec2(mix(p.x, p.z, xFace) + 0.5 * W, p.y);

  float h0 = hash11(seed * 71.3);
  float h1 = hash11(seed * 13.9 + 4.0);
  float storey = mix(3.2 + 0.5 * h0, 3.3 + 0.4 * h0, brick);
  float bayW = mix(1.6 + 1.7 * h1, 2.3 + 0.9 * h1, brick);
  float ground = H > 9.0 ? 4.4 : storey;
  float parapet = 0.9;
  float margin = mix(0.5, 0.9, brick);

  float cols = max(1.0, floor((W - 2.0 * margin) / bayW));
  float cw = (W - 2.0 * margin) / cols;
  float rows = max(0.0, floor((H - ground - parapet) / storey));
  vec2 g = vec2((f.x - margin) / cw, (f.y - ground) / storey);
  vec2 aa = max(fwidth(g), vec2(1e-4));
  float fw = max(aa.x, aa.y);
  float far = smoothstep(0.35, 0.9, fw);
  float px = max(fwidth(f.x), fwidth(f.y));

  vec3 glowC = vec3(0.0);
  if (an.y < 0.5) {
    float inX = step(0.0, g.x) * step(g.x, cols);
    float inY = step(0.0, g.y) * step(g.y, rows);
    vec2 id = floor(g);
    vec2 q = fract(g);

    // The window in its cell: punched and upright in brick, wide in panel.
    float hw = mix(0.4 + 0.08 * h1, 0.22 + 0.04 * h0, brick);
    vec2 lo = vec2(0.5 - hw, 0.24);
    vec2 hi = vec2(0.5 + hw, mix(0.84, 0.86, brick));
    float win = box01(q, lo, hi, aa * 0.5) * inX * inY;

    float face = xFace > 0.5 ? sign(n.x) : 2.0 * sign(n.z);
    float h = hash12(id + vec2(seed * 517.0, face * 31.0));
    float lit = step(h, litFrac);
    vec3 wc = mix(vec3(1.0, 0.66, 0.34), vec3(0.72, 0.84, 1.0), step(0.7, hash11(h * 91.0)));
    wc *= 0.5 + hash11(h * 37.0) * 1.1;
    // Up the pane: 0 at the sill, 1 under the head. The ceiling is lit
    // brightest; a blind drawn down from the head glows dim and warm.
    float wy = clamp((q.y - lo.y) / (hi.y - lo.y), 0.0, 1.0);
    float blindTo = 1.0 - step(0.55, hash11(h * 53.0)) * (0.25 + 0.7 * hash11(h * 17.0));
    vec3 room = wc * (0.7 + 0.45 * wy);
    room = mix(room, wc * vec3(1.0, 0.8, 0.6) * 0.35, step(blindTo, wy));
    // Glazing bars: a mullion in a wide window, a transom in a tall one.
    float bars = 0.0;
    if (far < 1.0) {
      vec2 m = abs(vec2((q.x - 0.5) * cw, (q.y - mix(0.68, 0.62, brick)) * storey));
      float bw = 0.03 + px * 0.5;
      bars = max(step(1.2, 2.0 * hw * cw) * (1.0 - smoothstep(bw - px, bw, m.x)),
                 1.0 - smoothstep(bw - px, bw, m.y));
      bars *= 1.0 - far;
    }
    float pane = win * (1.0 - bars);

    // Slab edges and sills, the ground floor, the parapet.
    float sy = fract(g.y);
    float slab = (1.0 - brick) * (1.0 - smoothstep(0.0, 0.07 + aa.y, min(sy, 1.0 - sy) * 2.0)) *
      step(0.0, g.y) * step(g.y, rows + 0.02);
    float stone = brick * inX * inY * (box01(q, vec2(lo.x - 0.04, lo.y - 0.05), vec2(hi.x + 0.04, lo.y), aa * 0.5) +
      box01(q, vec2(lo.x - 0.03, hi.y), vec2(hi.x + 0.03, hi.y + 0.06), aa * 0.5));
    float top = step(H - parapet, f.y);
    float coping = step(H - 0.14, f.y);

    vec3 wall = s.albedo * (1.0 - 0.3 * top);
    wall = mix(wall, vec3(0.42, 0.4, 0.36), max(slab * 0.7, max(stone, coping) * 0.8));

    // Shopfronts: two bays a shop, glazed over a stall riser, under a fascia.
    vec2 sg = vec2((f.x - margin) / (2.0 * cw), f.y);
    float sid = floor(sg.x);
    float sx = fract(sg.x);
    float inShop = step(0.0, sg.x) * step(sg.x, ceil(cols * 0.5)) * step(f.y, ground);
    float hs = hash11(sid * 7.13 + seed * 61.0);
    float glass = inShop * box01(vec2(sx, f.y), vec2(0.06, 0.55), vec2(0.94, ground - 1.15), vec2(aa.x * 0.25, px));
    float fascia = inShop * box01(vec2(sx, f.y), vec2(0.02, ground - 1.0), vec2(0.98, ground - 0.35), vec2(aa.x * 0.25, px));
    float open = step(hs, 0.62) * step(hs * 0.62, litFrac);
    vec3 shopC = mix(vec3(1.0, 0.78, 0.5), vec3(0.85, 0.95, 1.0), step(0.75, hash11(hs * 29.0))) * 2.4;
    float slats = 0.5 + 0.5 * step(0.5, fract(f.y * 9.0));
    vec3 shutter = vec3(0.09, 0.09, 0.095) * mix(slats, 0.75, step(0.05, px * 9.0));
    vec3 signC = paletteColour(hs * 8.0) * step(0.35, hash11(hs * 47.0));

    s.albedo = mix(wall, vec3(0.015), pane * (1.0 - lit));
    s.albedo = mix(s.albedo, vec3(0.02), win * bars);
    s.albedo = mix(s.albedo, mix(shutter, vec3(0.02), open), glass);
    s.albedo = mix(s.albedo, signC * 0.6 + 0.04, fascia);
    s.rough = mix(s.rough, 0.1, max(pane, glass * open));
    glowC = room * pane * lit * 1.9;
    glowC += shopC * glass * open * (0.6 + 0.4 * smoothstep(0.55, ground - 1.15, f.y));
    glowC += signC * fascia * 0.9 * step(hs * 0.62, litFrac);

    // Too small to resolve: the floor's mean light and darkness.
    float body = step(ground, f.y) * (1.0 - top);
    vec3 mean = vec3(1.0, 0.72, 0.42) * litFrac * 0.36 * 1.9 * body;
    s.albedo = mix(s.albedo, mix(wall, vec3(0.015), 0.38 * body), far);
    glowC = mix(glowC, mean, far);
  }
  else if (n.y > 0.5) {
    // The roof: felt inside a coping, the coping a lighter rim.
    float e = min(0.5 * size.x - abs(p.x), 0.5 * size.z - abs(p.z));
    float rim = 1.0 - smoothstep(0.32, 0.32 + px, e);
    s.albedo = mix(s.albedo * 0.38, vec3(0.4, 0.38, 0.35), rim);
    s.rough = mix(0.9, s.rough, rim);
  }
  return glowC;
}

// The gable in its own plane: p is (right, up) in metres, the deck at 0, the
// street at -18 and the eaves at 13, 26 m either side of the track.
vec3 cladding (inout Surface s, vec2 p, float alive) {
  float px = max(fwidth(p.x), fwidth(p.y));
  float aa = max(px, 1e-3);
  float ax = abs(p.x);
  vec3 sheet = s.albedo * mix(0.62, 1.0, smoothstep(3.9 - aa, 3.9 + aa, p.y));

  // A horizontal joint every sheet length, a lighter flashing over it.
  float jy = mod(p.y + 18.0, 3.1);
  float joint = 1.0 - smoothstep(0.0, 0.03 + aa, min(jy, 3.1 - jy));
  float lip = smoothstep(0.04, 0.04 + aa, jy) * (1.0 - smoothstep(0.1, 0.1 + aa, jy));
  sheet *= 1.0 - joint * 0.5 * (1.0 - smoothstep(0.05, 0.2, px));
  sheet = mix(sheet, sheet * 1.35, lip * (1.0 - smoothstep(0.05, 0.2, px)));

  // The louvre band: slats every 0.15 m, the plant dark behind them.
  float band = step(7.2, p.y) * step(p.y, 9.6) * step(ax, 23.5);
  float slat = smoothstep(0.35, 0.65, fract(p.y / 0.15));
  float louvre = mix(slat, 0.5, smoothstep(0.03, 0.1, px));
  vec3 lv = mix(vec3(0.02), s.albedo * 0.8, louvre);

  // Run-off from the louvres' sill, streaking the sheet below them.
  float streak = smoothstep(0.45, 0.8, stainNoise(vec2(p.x * 2.2, 0.0))) *
    (1.0 - smoothstep(0.0, 2.5 + 3.0 * stainNoise(vec2(p.x * 0.7, 3.0)), 7.2 - p.y)) * step(p.y, 7.2) * step(ax, 23.5);
  sheet *= 1.0 - streak * 0.45;

  // Corner and eaves flashings, the plinth from the street to above it.
  float trim = max(smoothstep(25.55 - aa, 25.55, ax), smoothstep(12.7 - aa, 12.7, p.y));
  float plinth = 1.0 - smoothstep(-16.6 - aa, -16.6 + aa, p.y);
  vec3 col = mix(sheet, lv, band);
  col = mix(col, vec3(0.36, 0.37, 0.38), trim);
  col = mix(col, vec3(0.3, 0.29, 0.27), plinth);
  s.albedo = col;
  s.rough = mix(s.rough, 0.45, trim);

  // Obstruction lamps, a slow blink, out with the rest once the lap kills them.
  vec2 q = vec2(ax - 25.0, p.y - 12.25);
  float rad = max(0.16, px);
  float lamp = (1.0 - smoothstep(rad * 0.5, rad, length(q))) * (0.16 * 0.16) / (rad * rad);
  float blink = 0.25 + 0.75 * step(0.45, fract(uTime * 0.5));
  return vec3(9.0, 0.5, 0.25) * lamp * blink * alive;
}
`
