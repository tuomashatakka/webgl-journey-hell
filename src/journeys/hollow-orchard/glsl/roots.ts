// THE ROOT LABYRINTH: a low passage dug through earth on the walked line, and
// everything that has grown through it since.
//
// The roots are authored on the surface they creep over, not in space: a run of
// u metres along the wall's section (or across the floor), h off it, z down the
// passage. So a root follows the wall down from the vault, half in the earth and
// half out of it, and goes under the floor, instead of hanging in the air.
//
// ROOTS is defined where the program's pair has the stage: the other programs
// carry only rootArch, which the lanterns hang from.

export const rootsGlsl = `
#if STAGE_HAS(4)
#define ROOTS
#endif

  // Half-width and height of the passage at z. The lanterns hang from it too.
  vec2 rootArch(float z) {
    return vec2(1.75 + 0.35 * sin(z * 0.19) + 0.22 * sin(z * 0.071 + 1.3),
                2.55 + 0.30 * sin(z * 0.13 + 0.4));
  }

#ifdef ROOTS
  const float ROOT_WATER = -0.075;  // where the seepage in the trodden line stands

  // The bark's own frame at the last root measured: metres along it, and how
  // far round it. Shading runs the grain down the root with it. gBarkHit is
  // the hit's, saved before the normal and the occlusion tap the map.
  vec2 gBark;
  vec2 gBarkHit;

  // Nearer of two roots, grafted where they touch. x: distance, yz: the bark.
  vec3 graft(vec3 a, vec3 b) {
    return vec3(smin(a.x, b.x, 0.06), a.x < b.x ? a.yz : b.yz);
  }

  // Roots across the passage, one to a cell of z, thick at the end they come
  // in by and forking toward the other. The cell and its nearer neighbour are
  // all a point evaluates.
  vec3 rootsAcross(float u, float h, float z, float cell, float gauge, float seed) {
    vec3  best = vec3(1e3, 0.0, 0.0);
    float k0   = floor(z / cell);
    float side = fract(z / cell) < 0.5 ? -1.0 : 1.0;
    for (int i = 0; i < 2; i++) {
      float k  = k0 + float(i) * side;
      float h1 = hash11(k * 3.71 + seed);
      float h2 = hash11(k * 7.13 + seed + 5.0);
      float v  = h2 < 0.5 ? -u : u;
      float s  = z - cell * (k + 0.5 + (h1 - 0.5) * 0.4
               + 0.17 * sin(u * 0.9 + h1 * 20.0) + 0.05 * sin(u * 2.7 + h2 * 20.0));
      float fk = 0.2 * cell * smoothstep(-0.6, 2.2, v + (h1 - 0.5) * 2.0);
      s        = sqrt((s - 0.35 * fk) * (s - 0.35 * fk) + 0.0006) - fk;
      float r  = gauge * mix(0.55, 1.3, fract(h1 * 17.0)) * mix(1.25, 0.4, smoothstep(-2.6, 2.8, v))
               * (1.0 + 0.10 * sin(u * 6.0 + h2 * 9.0));
      float y  = h - 0.3 * r - 0.55 * gauge * sin(u * 1.7 + h2 * 30.0);
      float d  = (length(vec2(s, y)) - r) / 1.3;
      if (d < best.x) best = vec3(d, u + k * 7.0, atan(y, s));
    }
    return best;
  }

  // Roots that run with the passage, one at each of four places round the wall.
  vec3 rootsAlong(float a, float h, float z) {
    vec3 best = vec3(1e3, 0.0, 0.0);
    for (int i = 0; i < 4; i++) {
      float f  = float(i);
      float at = (f - 1.5) * 1.1 + 0.26 * sin(z * (0.31 + 0.05 * f) + f * 2.1) + 0.09 * sin(z * 1.1 + f * 4.0);
      float r  = 0.062 + 0.022 * sin(z * 0.23 + f * 3.0) + 0.006 * sin(z * 5.0 + f);
      vec2  o  = vec2((a - at) * 1.35, h - 0.3 * r - 0.05 * sin(z * 0.8 + f * 5.0));
      float d  = (length(o) - r) / 1.15;
      if (d < best.x) best = vec3(d, z + f * 9.0, atan(o.y, o.x));
    }
    return best;
  }

  // Three strands twisting about one axis that runs down z: the braid that
  // roots make when they follow the same crack, close enough to touch. The 2D
  // distance to a strand is an overestimate on a helix, so it is divided by the
  // helix's slope; far from the bundle the bound alone is returned.
  vec3 rootBraid(vec2 o, float z, float rad, float k, float ph) {
    float r     = 1.12 * rad;
    float bound = length(o) - r - rad * 1.3;
    if (bound > 0.35) return vec3(bound, 0.0, 0.0);
    vec3 best = vec3(1e3, 0.0, 0.0);
    for (int i = 0; i < 3; i++) {
      float a = z * k + ph + float(i) * 2.0944;
      vec2  s = o - r * vec2(cos(a), sin(a));
      float d = length(s) - rad * (1.0 + 0.22 * sin(z * 0.7 + a) + 0.05 * sin(z * 6.0 + a * 2.0));
      if (d < best.x) best = vec3(d, z + float(i) * 5.0, atan(s.y, s.x) - a);
    }
    best.x /= sqrt(1.0 + r * r * k * k) * 1.05;
    return best;
  }

  // Rootlets out of the vault, thinner and more astray the further they hang.
  // They draw back into it with distance (grow) rather than shimmer.
  float rootlets(vec2 xz, float y, float top, float grow) {
    vec2  id  = floor(xz / vec2(0.34, 0.38));
    float rnd = hash21(id + 31.0);
    if (rnd < 0.3) return 1e3;
    vec2  o   = xz - (id + 0.5) * vec2(0.34, 0.38) - (vec2(fract(rnd * 17.0), fract(rnd * 31.0)) - 0.5) * 0.14;
    float len = mix(0.12, 1.0, rnd * rnd * rnd) * grow;
    float u   = clamp((top - y) / max(len, 0.01), 0.0, 1.0);
    o        -= 0.055 * u * vec2(sin(y * 7.0 + rnd * 40.0), cos(y * 5.3 + rnd * 23.0));
    return max(length(o) - mix(0.013, 0.003, u), top - len - y) * 0.85;
  }

#ifndef LITE
  // Stones in the earth, one to most cells of 0.8 on the surface, sunk to a
  // little over half, split along two faces and kept inside the cell.
  float stonesIn(vec2 at, float h, float seed) {
    vec2  id  = floor(at / 0.8);
    float rnd = hash21(id + seed);
    if (rnd > 0.42) return 1e3;
    float rn2 = fract(rnd * 53.0);
    vec2  o   = at - (id + 0.5 + (vec2(rn2, fract(rn2 * 11.0)) - 0.5) * 0.3) * 0.8;
    o        *= rot(rn2 * 6.0);
    float r   = mix(0.05, 0.2, rn2 * rn2);
    vec3  s   = vec3(o.x, h + 0.25 * r, o.y);
    float cut = max(dot(s, vec3(0.64, 0.62, 0.45)), dot(s, vec3(-0.50, 0.70, -0.51))) - 0.62 * r;
    return smax(sdEllipsoid(s, r * vec3(1.35, 0.95, 1.0)), cut, 0.12 * r);
  }
#endif

  float sdRootLabyrinth(vec3 p) {
    float lod = lodAt(p);
    vec3  q   = vec3(p.x - trackX(p.z), p.y, p.z);   // round the line actually walked

    // The dug section: a round-shouldered arch that pinches and swells. wall is
    // the way off it, a the angle round it from the crown.
    vec2  wh   = rootArch(p.z);
    vec2  e    = abs(vec2(q.x, q.y - 0.5 * wh.y + 0.4)) - vec2(wh.x, 0.5 * wh.y + 0.4) + 1.25;
    float wall = 1.25 - length(max(e, 0.0)) - min(max(e.x, e.y), 0.0);
    float a    = atan(q.x, q.y - 0.9);

    // The floor: trodden hollow down the middle, spoil heaped to the walls.
    float ground = q.y + 0.08 - 0.26 * smoothstep(0.35, 1.7, abs(q.x));

    // The earth, displaced only within reach of it: the middle of the passage is
    // where a ray spends its steps, and it can do with the bound.
    float arch   = wall;
    float floorD = ground;
    if (lod > 0.02) {
      float nw = smoothstep(1.0, 0.45, wall) * lod;
      if (nw > 0.0) arch   += ((fbm3(p * vec3(1.1, 1.9, 1.1)) - 0.45) * 0.42 - 0.12 * uWalk.w * vnoise3(p * 1.9)) * nw;
      float nf = smoothstep(0.8, 0.3, ground) * lod;
      if (nf > 0.0) floorD += (fbm3(vec3(p.x, 0.0, p.z) * 1.7) - 0.45) * 0.17 * nf;
    }
    float room = min(arch, floorD * 0.9);
    gMat = 2.0; gWet = 0.3; gGlow = 0.0;

#ifndef LITE
    if (room < 0.4 && lod > 0.02) {
      float st = min(stonesIn(vec2(a * 1.5, p.z), wall, 3.0), stonesIn(q.xz, ground, 47.0)) + 0.25 * (1.0 - lod);
      if (st < room) gMat = 1.3;
      room = smin(room, st, 0.03);
    }
#endif

    // The seepage: level, wherever the trodden line dips under it.
    float water = q.y - ROOT_WATER;
    if (water < room) { room = water; gMat = 2.0; gWet = 1.0; }

    // Roots down the walls from the vault, and over the floor.
    // None of those stands 0.4 off the wall, so the middle of the passage
    // takes that for a bound.
    vec3 roots = vec3(wall - 0.4, 0.0, 0.0);
    if (wall < 0.85) roots = graft(rootsAcross(a * 1.5, wall, p.z, 1.9, 0.115, 2.0), rootsAlong(a, wall, p.z));
    if (ground < 0.8) roots = graft(roots, rootsAcross(q.x * 1.3, ground, p.z + 0.35 * q.x, 1.7, 0.075, 61.0));

    // Braids along both shoulders and, slacker, under the crown.
    float sw = 0.12 * sin(p.z * 0.37);
    roots = graft(roots, rootBraid(q.xy - vec2(0.27 - wh.x, wh.y - 0.62 + sw), p.z, 0.092, 1.5, 0.0));
    roots = graft(roots, rootBraid(q.xy - vec2(wh.x - 0.25, wh.y - 0.72 - sw), p.z, 0.080, 1.8, 1.7));
    roots = graft(roots, rootBraid(q.xy - vec2(0.4 * sin(p.z * 0.21), wh.y - 0.14 + sw), p.z, 0.070, 1.3, 3.1));

    if (lod > 0.02 && q.y > wh.y - 1.2 && wall < 1.2) {
      float hair = rootlets(vec2(q.x, p.z), q.y, wh.y + 0.1, 1.0 - smoothstep(7.0, 15.0, length(p - gRo)));
      if (hair < roots.x) roots = vec3(hair, q.y * 3.0, 0.0);
    }

    if (roots.x < room) { gMat = 2.4; gWet = 0.5; gGlow = 0.0; gBark = roots.yz; }
    return smin(room, roots.x, 0.05);
  }

  // The earth: beds of humus, loam and clay that wander down the passage, crumbs,
  // grit, and the finest roots of all as pale threads through it.
  vec3 rootEarth(vec3 p) {
    float bed  = p.y * 1.5 + 1.1 * vnoise3(p * vec3(0.5, 0.8, 0.5)) + 0.25 * vnoise3(p * 3.1);
    vec3  c    = mix(vec3(0.30, 0.20, 0.115), vec3(0.17, 0.125, 0.09), smoothstep(0.9, 1.5, bed));
    c          = mix(c, vec3(0.095, 0.07, 0.055), smoothstep(2.6, 3.4, bed));
    c         *= 0.5 + 0.55 * vnoise3(p * 11.0) + 0.45 * vnoise3(p * 31.0);
    float grit = smoothstep(0.80, 0.88, vnoise3(p * 23.0 + 5.0));
    float th   = ridge(p * vec3(1.9, 1.5, 1.9) + 4.0);
    th *= th; th *= th; th *= th; th *= th;
    c          = mix(c, vec3(0.46, 0.40, 0.31), 0.35 * grit);
    c          = mix(c, vec3(0.52, 0.43, 0.30), 0.45 * th * smoothstep(0.1, 0.9, p.y));
    // Soaked dark round the standing water.
    return c * (1.0 - 0.55 * smoothstep(0.09, 0.0, p.y - ROOT_WATER));
  }

  // Bark: furrows down the root, wrinkles across it, rubbed pale on the ridges,
  // and the earth still on it.
  vec3 rootBark(vec3 p) {
    vec2  ring = vec2(cos(gBarkHit.y), sin(gBarkHit.y));
    float fur  = vnoise3(vec3(ring * 3.2, gBarkHit.x * 1.7) + 7.0);
    float wr   = vnoise3(vec3(ring * 1.4, gBarkHit.x * 21.0) + 19.0);
    vec3  c    = mix(vec3(0.13, 0.075, 0.045), vec3(0.47, 0.32, 0.20), smoothstep(0.25, 0.8, fur));
    c         *= 0.72 + 0.45 * wr;
    return mix(c, vec3(0.20, 0.14, 0.09), 0.6 * smoothstep(0.45, 0.75, vnoise3(p * 4.3)));
  }

  vec3 rootStone(vec3 p) {
    return mix(vec3(0.19, 0.175, 0.155), vec3(0.34, 0.30, 0.25), vnoise3(p * 3.0)) * (0.55 + 0.6 * vnoise3(p * 27.0));
  }

  // Crumbs too small for the map, as a tilt of the normal, gone by 9 metres.
  vec3 rootGrain(vec3 p, vec3 n, float t) {
    const vec2 E = vec2(0.012, 0.0);
    float k = 0.30 * (1.0 - smoothstep(3.0, 9.0, t));
    if (k < 0.01) return n;
    vec3  s = p * 17.0;
    float c = vnoise3(s);
    vec3  g = vec3(vnoise3(s + E.xyy * 17.0), vnoise3(s + E.yxy * 17.0), vnoise3(s + E.yyx * 17.0)) - c;
    g      /= E.x * 17.0;
    return normalize(n - k * (g - n * dot(g, n)));
  }
#endif

`
