// The saplings: what the orchard starts in THE NURSERY, and what is left of
// them, dead, in TRANSITION. One model and one planting for both stages, so the
// ground that comes apart at the end of the walk is the ground it began on.
//
// SAPLINGS is defined where the program's pair has either stage: the other
// programs carry none of this, nor its shading (shader.ts).

export const saplingsGlsl = `
#if STAGE_HAS(1) || STAGE_HAS(6)
#define SAPLINGS
#endif

#ifdef SAPLINGS
  // Rows either side of the walked line and following it, so the route runs
  // between two of them: a row on the axis was bored by the aisle into stubs
  // hanging in the air.
  const float SAP_ROW   = 3.0;    // metres between rows, and along one
  const float SAP_LANE  = 0.45;   // the first cell starts this far off the line
  const float SAP_NEAR  = 0.55;   // the least a neighbour's stem is inside its cell

  // The beds they are planted in: a ridge under every row, a furrow between.
  float sapBed(vec3 p) {
    float ax = max(abs(p.x - trackX(p.z)) - SAP_LANE, 0.0);
    return -0.1 * cos(ax * TAU / SAP_ROW);
  }

  // An open cap of radius R and height H, its margin at y = 0, hollowed gd deep
  // with the gills standing in the hollow as plates. x: distance, y: gMat, 0 in
  // the trough between two gills, 0.2 on the skin, 0.4 at a gill's free edge.
  vec2 sapCap(vec3 q, float R, float H, float gd, float ph) {
    float r    = length(q.xz);
    float dome = sdEllipsoid(q, vec3(R, H, R));
    if (dome > 0.25) return vec2(dome, 0.2);
    float a    = atan(q.z, q.x);
    dome      += 0.03 * R * sin(a * 5.0 + ph) * smoothstep(0.4 * R, R, r);
    float yu   = gd * (1.0 - smoothstep(0.35 * R, 0.96 * R, r));
    float skin = smax(dome, (yu - q.y) * 0.8, 0.02);
    float g    = max(max(gillFamily(a, r, 30.0, 0.0) - 0.007 - 0.012 * r, dome + 0.012), -q.y);
    if (gd > 0.02 && g < skin) return vec2(g, 0.4 * clamp(1.0 - q.y / gd, 0.0, 1.0));
    return vec2(skin, q.y < yu + 0.02 ? 0.05 : 0.2);
  }

  // The saplings at p, h above the ground. dead (0 or 1) shrivels them
  // and cull is the share that has gone back into the ground. x: distance,
  // y: gMat (1 stem, 0 to 0.4 cap).
  //
  // A third have opened: a ring, and a gilled cap. A third are buttons, the cap
  // still an egg shut on its stem. The rest are pins, bowed over at the tip.
  // Nothing of one leaves its cell, so one cell is all a point evaluates.
  vec2 sdSaplings(vec3 p, float h, float dead, float cull) {
    float qx   = p.x - trackX(p.z);
    float sd   = qx < 0.0 ? -1.0 : 1.0;
    float ax   = abs(qx) - SAP_LANE;
    float row  = max(floor(ax / SAP_ROW), 0.0);
    float off  = 0.5 * mod(row, 2.0);                 // every other row staggered
    float k    = floor(p.z / SAP_ROW + off);
    vec2  q    = vec2(ax - (row + 0.5) * SAP_ROW, p.z - (k + 0.5 - off) * SAP_ROW);
    // The nearest a neighbour can be. In the lane that is the row across it.
    // Past the detail range it is let go: a small bound far off is a surface.
    float side = row < 0.5 && q.x < 0.0 ? abs(qx) + SAP_LANE : SAP_ROW * 0.5 - abs(q.x);
    float next = min(side, SAP_ROW * 0.5 - abs(q.y)) + SAP_NEAR
               + 0.7 * smoothstep(24.0, 34.0, length(p - gRo));

    vec2  id   = vec2(sd * (row + 1.0), k);
    float rnd  = hash21(id + 3.7);
    float rn2  = hash21(id + 23.9);
    float rn3  = fract(rnd * 57.3 + rn2 * 9.1);
    float gone = smoothstep(0.0, 0.15, cull - rn2);
    if (gone > 0.99) return vec2(next, 1.0);
    h         += gone * 4.6;

    float open = step(0.66, rnd);
    float pin  = 1.0 - step(0.33, rnd);
    float hgt  = mix(mix(1.7, 3.0, rn2), mix(2.7, 4.3, rn2), open);
    hgt        = mix(hgt, mix(1.1, 2.3, rn2), pin) * (1.0 - 0.25 * dead);

    // Grown on a curve, each its own way, but the first row never into the lane.
    q         -= (vec2(rn3, fract(rn3 * 7.7)) - 0.5) * vec2(0.3, 0.6);
    float ang  = rn3 * TAU * 5.0;
    vec2  dir  = vec2(cos(ang), sin(ang));
    if (row < 0.5) dir.x = abs(dir.x);
    float u    = clamp(h / hgt, 0.0, 1.0);
    float bow  = mix(0.15, 0.5, rn2) + 0.12 * dead;
    vec2  o    = q - dir * bow * u * u - 0.03 * sin(h * vec2(2.1, 1.7) + rnd * 40.0);
    float r    = length(o);

    float rb   = mix(0.075, 0.115, rn3) * (0.7 + 0.1 * hgt) * (1.0 - 0.35 * dead);
    float rs   = rb * (1.0 - 0.35 * u) + rb * 0.9 * exp(-max(h, 0.0) * 5.0);
    float stem = max((r - rs) * 0.94, h - hgt);
    vec2  res  = vec2(stem, 1.0);
    vec3  tip  = vec3(o.x, h - hgt, o.y);

    if (pin > 0.5) {
      // The tip arcs over and hangs its shut head beside the stem.
      float rc  = 0.13 + 0.06 * rn3;
      vec2  w   = vec2(dot(tip.xz, dir), tip.y);
      float v   = dot(tip.xz, vec2(-dir.y, dir.x));
      float arc = max(length(vec2(length(w - vec2(rc, 0.0)) - rc, v)) - rs * 0.95, -w.y);
      float head = sdEllipsoid(vec3(w.x - 2.0 * rc, w.y + 0.07, v), vec3(0.1, 0.17, 0.1) * (1.0 - 0.3 * dead));
      res.x     = min(res.x, arc);
      if (head < res.x) res.y = 0.2;
      res.x     = smin(res.x, head, 0.05);
    } else if (open < 0.5) {
      float w   = mix(0.17, 0.25, rn3) * (1.0 - 0.35 * dead);
      float egg = sdEllipsoid(tip, vec3(w * (1.0 - 0.2 * clamp(tip.y / w, -1.0, 1.0)), w * 1.35, w).xyx);
      if (egg < res.x) res.y = 0.2;
      res.x     = smin(res.x, egg, 0.06);
    } else {
      // The gills shrink away with distance instead of shimmering, and a dead
      // cap has none: it has shut on itself again, a bell.
      float near = (1.0 - smoothstep(14.0, 22.0, length(p - gRo))) * (1.0 - dead);
      float R    = mix(0.36, 0.56, rn3) * (1.0 - 0.45 * dead);
      vec2  cap  = sapCap(tip, R, R * mix(0.5, 0.8, rn2) * (1.0 + dead), 0.3 * R * near, rnd * 30.0);
      if (cap.x < res.x) res.y = cap.y;
      res.x      = smin(res.x, cap.x, 0.03);
      // The ring the veil left, a short skirt.
      vec2  sv   = vec2(r - rs, h - hgt * 0.76);
      vec2  se   = vec2(0.09, -0.11);
      float ring = length(sv - se * clamp(dot(sv, se) / dot(se, se), 0.0, 1.0)) - 0.01;
      res.x      = smin(res.x, ring, 0.025);
    }

#ifndef LITE
    // The torn cup it came up out of, round the foot.
    if (h < 0.5 && r < 0.6) {
      float a   = atan(o.y, o.x);
      float cup = max(abs(r - rs - 0.03 - 0.25 * max(h, 0.0)) - 0.012, h - 0.17 - 0.05 * sin(a * 5.0 + rnd * 20.0));
      res.x     = smin(res.x, cup * 0.8, 0.03);
    }
#endif
    res.x = min(res.x, next);
    return res;
  }

#ifndef LITE
  // This year's: pins a hand high come up through the beds, in patches
  // on a 0.7 lattice, shrinking away before their detail is a pixel.
  float sdSeedlings(vec3 p, float h) {
    float grow = 1.0 - smoothstep(9.0, 15.0, length(p - gRo));
    if (grow < 0.02 || abs(p.x - trackX(p.z)) < 1.2) return 1e3;
    vec2  id  = floor(p.xz / 0.7);
    float rnd = hash21(id + 51.0);
    if (rnd > 0.55 * smoothstep(-0.3, 0.7, sin(id.x * 0.9 + 1.3 * sin(id.y * 0.37)))) return 1e3;
    float rn2 = fract(rnd * 71.7);
    vec2  o   = p.xz - (id + 0.5 + (vec2(rn2, fract(rn2 * 13.0)) - 0.5) * 0.5) * 0.7;
    float hg  = mix(0.07, 0.3, rn2 * rn2) * grow;
    float cap = sdEllipsoid(vec3(o.x, h - hg, o.y), vec3(0.055, 0.045, 0.055) * (0.5 + rn2) * grow);
    return smin(max(length(o) - 0.014, h - hg), cap, 0.02);
  }
#endif

  // Fungal skin, for shading. A stem is fibrous along its length and stained
  // by the soil it came up through; a cap is paler, scaled with what is left
  // of the veil on top, shadowed between the gills.
  vec3 saplingSkin(vec3 p, vec3 n, float mat) {
    if (mat > 0.5) {
      float fib = vnoise3(p * vec3(34.0, 2.2, 34.0));
      vec3  c   = vec3(0.84, 0.78, 0.66) * (0.70 + 0.45 * fib);
      return mix(c, vec3(0.27, 0.19, 0.12) * (0.6 + 0.6 * fib), smoothstep(0.9, 0.0, p.y + 0.5 * vnoise3(p * 5.0)));
    }
    float u     = mat / 0.4;
    float scale = smoothstep(0.55, 0.72, vnoise3(p * 17.0)) * smoothstep(0.1, 0.7, n.y);
    vec3  c     = mix(vec3(0.70, 0.54, 0.36), vec3(0.86, 0.74, 0.54), vnoise3(p * 4.0));
    c           = mix(c, vec3(0.95, 0.90, 0.78), scale * 0.7);
    return c * (0.35 + 0.65 * smoothstep(0.0, 0.4, u));
  }

  // Loam: crumbs, and the threads the saplings share running white through it,
  // thickest in the roof.
  vec3 saplingSoil(vec3 p) {
    float th = ridge(p * vec3(1.1, 0.8, 1.1) + 11.0);
    th *= th; th *= th; th *= th; th *= th;
    vec3  c  = vec3(0.21, 0.155, 0.11) * (0.55 + 0.9 * vnoise3(p * 13.0));
    return mix(c, vec3(0.56, 0.50, 0.38), th * mix(0.3, 0.6, smoothstep(2.0, 5.0, p.y)));
  }
#endif

`
