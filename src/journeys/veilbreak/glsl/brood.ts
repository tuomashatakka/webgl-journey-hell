// The brood: what has come through the veil and into the city.
//
// Each chapter has its own, joined to what the chapter is built of by the same
// rule the city keeps: what repeats is asked of one cell, and the distance to
// the cell's end, plus what the thing keeps clear of it, stands in for its
// neighbours. A thing that is one of a kind is asked through a sphere round it.
//
// What each is made of is in creature.ts (a stalk, a limb, a coil, a slug,
// a watcher, one of the standing); a growth is in threads.ts.
//
// Everything comes on with the rot (uRot.x), and little of it is there to be
// seen as what it is in the first lap. What stands in the city then is posts,
// pipes, cables, markers: each of them wakes on its own eased threshold
// (wakeOf, foundation.ts), and as it wakes it leans, wanders, tapers and ribs,
// until it is what it was all along. While it still hides (gShy) it moves only
// at the edge of what the camera sees (unseen): what is looked at stands still.

export const broodGlsl = /* glsl */`
  // --- I: THE RED CONCOURSE --------------------------------------------------------

  // What hangs through the skylights, one to a skylight and a second with the
  // rot, none of them over the way through; who stands by a column; and who
  // waits at the head of the red stair.
  float broodConcourse (vec3 p, float z, float d) {
    float ci = floor(z / CELL);
    float cz = z - (ci + 0.5) * CELL;
    if (p.y > 0.8 && abs(p.x) < 10.0) {
      for (int i = 0; i < 2; i++) {
        float h    = hash11(ci * 3.0 + float(i) * 7.0 + 21.0);
        float grow = i == 0 ? step(0.5, ci) * (0.75 + 0.25 * uRot.x) : smoothstep(0.08 + 0.6 * h, 0.22 + 0.6 * h, uRot.x);
        if (grow <= 0.0) continue;
        vec2  base = vec2((h < 0.5 ? -1.0 : 1.0) * (3.3 + 2.5 * fract(h * 7.3)), (fract(h * 13.7) - 0.5) * 2.4);
        float tip  = mix(4.8, 1.2, sat(0.2 + 0.5 * fract(h * 5.1) + 0.6 * uRot.x));
        float st   = sdStalk(vec3(p.x, p.y, cz), base, 12.6, mix(12.4, tip, grow), (0.5 + 0.45 * uRot.x) * grow, 1.5, h, vec3(base.x, 3.0, p.z - cz + base.y), 2.0);
        pickT(d, st, M_COIL, gCoil);
        pickL(d, gDrip, M_GOO, vec2(0.5, 0.0), 1.0);
      }
    }
    d = min(d, 0.5 * CELL - abs(cz) + 5.0);

    // The beams drip.
    pickL(d, sdDrips(vec3(p.x, p.y - 8.8, abs(cz) - 8.0), 26.0, 1.1, 4.5, ci * 31.0 + (cz < 0.0 ? 0.0 : 13.0)), M_GOO, vec2(0.5, 0.0), 1.0);

    // By a column: nobody in the first lap, then in one cell, then in most of them.
    float hw   = hash11(ci + 47.0);
    float grow = smoothstep(hw - 0.12, hw - 0.06, 1.15 * uRot.x - 0.22);
    float sx   = fract(hw * 5.7) < 0.5 ? -1.0 : 1.0;
    vec3  q    = vec3(p.x - sx * 8.7, p.y, cz + 6.3);
    float bound = length(q - vec3(0.0, 1.4, 0.0)) - 1.7;
    if (grow > 0.02) {
      if (bound < 0.4) addWatcher(d, q, watching(p.xz - q.xz, 16.0).xy, (2.3 + 0.6 * fract(hw * 3.3)) * grow, hw);
      else d = min(d, bound);
    }

    // At the head of the stair, once the rot is half way.
    grow = smoothstep(0.46, 0.54, uRot.x);
    if (grow > 0.02) {
      q     = vec3(p.x - 19.7, p.y - 5.5, z - 113.6);
      bound = length(q - vec3(0.0, 1.4, 0.0)) - 1.7;
      if (bound < 0.4)
        addWatcher(d, q, watching(p.xz - q.xz, 46.0).xy, 2.7 * grow, 0.37);
      else
        d = min(d, bound);
    }
    return d;
  }

  // --- II: THE RING ROAD -----------------------------------------------------------

  // The coil: a pipe round the road, over it and under, until it wakes. Then
  // it is one worm, thicker every lap, and it is going somewhere (uCrawl). The
  // thing on the roofs, which is bigger every lap and is going nowhere: asked
  // through a box round its body and a ball round all its eyes can reach. And
  // what is let down from the veil over the road, a cell at a time: nothing in
  // the first lap but one or two a long way up, and lower every time round.
  float broodRingRoad (vec3 p, float z, float d) {
    float life  = smoothstep(0.3, 0.6, uRot.x);
    float taper = smoothstep(2.0, 30.0, z) * smoothstep(2.0, 30.0, Z2 - Z1 - z);
    // Where the shelf came down through the road it took the coil with it: its two ends taper off into the gap.
    if (uFall >= FALL_LANDS) taper *= 1.0 - smoothstep(14.0, 34.0, z) * (1.0 - smoothstep(80.0, 100.0, z)) * smoothstep(FALL_LANDS, FALL_LANDS + 2.2, uFall);
    float c     = sdCoil(vec2(p.x, p.y + 1.0), z, 10.4, 48.0, 0.75 + 1.55 * uRot.x, taper, 0.6 + uCrawl, 1.0 - smoothstep(0.0, 0.5, fleshOf(life)));
    pickL(d, c, M_COIL, gCoil, life);

    float ci   = floor(z / CELL);
    float cz   = z - (ci + 0.5) * CELL;
    float hh   = hash11(ci + 131.0);
    float down = smoothstep(0.0, 0.34, 1.3 * uRot.x - 0.1 - 0.8 * hh);
    if (down > 0.0) {
      vec2  base = vec2((fract(hh * 7.3) - 0.5) * 22.0, (fract(hh * 13.7) - 0.5) * 2.0);
      float tip  = mix(VEIL_Y - 8.0, mix(26.0, 4.2, fract(hh * 5.1)) - 1.2 * uRot.x, down);
      float st   = sdStalk(vec3(p.x, p.y, cz), base, VEIL_Y + 4.0, tip, 1.5 + 1.3 * hh, min(5.0, 0.16 * (VEIL_Y + 4.0 - tip)), hh + 0.5, vec3(base.x, tip, p.z - cz + base.y), 2.0);
      pickL(d, st, M_COIL, gCoil, 1.0);
      pickL(d, gDrip, M_GOO, vec2(0.5, 0.0), 1.0);
      // The sway, the leans, the twitch and the drop take it up to 9.9 m out of its cell's middle at most.
      d = min(d, 14.0 - abs(cz));
    }

    float L    = 18.0 + 13.0 * uRot.x;
    float wake = smoothstep(0.36, 0.62, uRot.x);
    vec3  q    = vec3(p.x - COLOSSUS_X, p.y - COLOSSUS_Y, COLOSSUS_Z - z);
    float bb   = min(sdBox(q - vec3(0.0, 5.3, 1.6), vec3(15.0, 14.7, 35.2)), length(q - vec3(0.0, 0.36 * L, 0.98 * L)) - 1.4 * L - 1.5);
    if (bb > 1.5) return min(d, bb);
    float sl = sdColossus(q, L, wake);
    pickL(d, sl, M_SLUG, vec2(0.61, 1.0), wake);
    pickT(d, gBulb, M_EYE, vec2(0.5, 7.0));
    return d;
  }

  // --- III: BLACKWATER QUAY --------------------------------------------------------

  // What stands in the sea: a mooring post to a cell, in a line, as tall as
  // the quay. Each wakes: it is out of line, it is taller, it tapers, and it
  // is a stalk as tall as the sheds. The hoist that hangs from every gantry,
  // which is a cable until it is not. And the arch, a pipe out of the sea, over
  // the way and down through the sheds, which wakes with the coil.
  float broodQuay (vec3 p, float z, float d) {
    float ci   = floor(z / CELL);
    float cz   = z - (ci + 0.5) * CELL;
    float h    = hash11(ci + 61.0);
    float live = wakeOf(fract(h * 3.7));
    float fl   = fleshOf(live);
    vec2  base = mix(vec2(-16.0, 0.0), vec2(-15.0 - 15.0 * h, (fract(h * 9.1) - 0.5) * 3.0), live);
    float root = uRot.y - 8.0;
    float top  = mix(2.4, uRot.y + 10.0 + 24.0 * fract(h * 5.3), 0.12 * live + 0.88 * fl);
    float st   = sdLimb(vec3(p.x, p.y, cz), base, root, top, mix(0.7, 1.0 + 1.2 * h, fl), min(0.16 * (top - root), 4.5), h, live, 0.0, vec3(base.x, 1.7, p.z - cz + base.y), 5.0);
    pickL(d, st, M_COIL, gCoil, live);

    if (mod(ci, 2.0) > 0.5) {
      float hl = wakeOf(fract(h * 7.9));
      vec2  hb = vec2(-3.0 + 9.0 * (fract(h * 4.3) - 0.5), 0.0);
      st = sdLimb(vec3(p.x, p.y, cz), hb, 14.6, mix(5.4, 2.3, hl), mix(0.14, 0.75, fleshOf(hl)), 2.3, h + 0.3, hl, 0.0, vec3(hb.x, 4.0, p.z - cz), 2.0);
      pickL(d, st, M_COIL, gCoil, hl);
      pickL(d, gDrip, M_GOO, vec2(0.5, 0.0), 1.0);
      // And the gantry drips.
      pickL(d, sdDrips(vec3(p.x + 3.0, p.y - 14.4, cz), 17.0, 1.3, 7.0, ci * 31.0 + 5.0), M_GOO, vec2(0.5, 0.0), 1.0);

      // From the second lap, a growth (threads.ts) in a top corner of the frame, then in the
      // other: its hub in the corner, made fast down the leg and along the
      // haunch over it (slope 0.45, the 24 degrees its last spoke runs at),
      // and its free edge out over the way, 6.6 m up at the lowest. It grows
      // as it comes, and as the walk comes it fills toward it like a sail
      // (0.6 m at most, over 3 m from what it is made fast to). The slope of
      // the bend (1.14) and of the filling (0.34) is what 0.78 allows.
      float sx  = p.x < 2.0 ? -1.0 : 1.0;
      float wh  = hash21(vec2(ci, sx + 4.0));
      float won = smoothstep(0.0, 0.1, uRot.x - 0.36 - 0.45 * wh);
      if (won > 0.0) {
        vec2  wq   = vec2(8.9 - abs(p.x - 2.0), p.y - 12.6);
        float r1   = mix(1.5, 5.4 + 0.6 * fract(wh * 7.0), won);
        float gz   = p.z - cz;
        float bow  = (0.2 + 0.32 * (1.0 - smoothstep(6.0, 30.0, abs(gRo.z - gz))) + 0.08 * sin(gT * 0.8 + wh * 20.0))
                   * clamp(0.2 * (gRo.z - gz), -1.0, 1.0) * sat(wq.x / 3.0) * sat((0.445 * wq.x - wq.y) / 3.3);
        // Its slime hangs under its free edge, 1.2 m of thread at the most and a drop that falls 2 m: a box under the fan holds all of it.
        float web  = max(min(length(wq) - r1 - 0.35, sdBox2(wq - vec2(0.5 * r1, -0.5 * (r1 + 3.5)), vec2(0.5 * r1, 0.5 * (r1 + 3.5)))), abs(cz) - 0.8);
        if (web < 0.4) {
          float px = 0.7 * gPx * length(p - gRo);
          vec2  wb = webBend(wq, 0.14, 0.0, 0.0, wh * 9.0);
          web = sdWeb(wb, cz - bow, -0.5 * PI, 1.994, 5.0 + floor(3.0 * fract(wh * 3.7)), 0.25, r1, 0.46,
                      vec2(0.06, 0.72), wh * 40.0, vec4(0.17, 0.055, 0.045, 0.1), px, 0.0);
          float oz = sdOoze(wb, cz - bow, r1, -1.0, vec2(0.6, 0.96 * r1), 1.2, 2.0, wh * 70.0);
          if (oz < web) { web = oz; gWeb = vec2(wb.x, 3.0); }
          pickT(d, web * 0.78, M_BONE, vec2(gWeb.x, 2.0 + gWeb.y));
        }
        else d = min(d, web);
      }
    }
    d = min(d, 0.5 * CELL - abs(cz) + 2.0);

    vec2  o    = vec2(p.x + 6.0, p.y + 5.0);
    float rad  = length(o);
    float tube = 2.3 + 1.3 * uRot.x;
    vec2  tag  = vec2((atan(o.y, o.x) * 26.0 + uCrawl * 6.0) * 2.6 / tube, (rad - 26.0) / tube);
    float life = smoothstep(0.3, 0.6, uRot.x);
    // The arch over the way: until it wakes, a rib of dressed stone as the ring road's are (sdCoil).
    vec2  sec  = vec2(rad - 26.0, z - 146.0);
    vec2  bq   = abs(sec) - tube * (0.78 + 0.04 * step(0.0, sin(0.5 * tag.x)));
    float arch = mix(length(sec) - tube * (1.0 + 0.05 * life * sin(tag.x)), length(max(bq, 0.0)) + min(max(bq.x, bq.y), 0.0) - 0.06 * tube, 1.0 - smoothstep(0.0, 0.5, fleshOf(life)));
    pickL(d, arch * 0.9, M_COIL, tag, life);
    return d;
  }

  // --- IV: THE BROOD HALL ----------------------------------------------------------

  // A bay's clutch: where it lies in the hall's own frame, and in w its size (none: the bay is empty).
  vec4 clutchAt (float bi) {
    float h    = hash11(bi + 17.0);
    float side = fract(h * 5.3) < 0.5 ? -1.0 : 1.0;
    float here = step(0.42 - 0.4 * uRot.x, h) * step(0.5, bi) * step(bi, 22.5);
    return vec4(side * 5.2, 0.0, (bi + 0.5) * 6.0 + (fract(h * 9.7) - 0.5), here * (0.55 + 0.3 * fract(h * 3.1)) * (0.85 + 0.4 * uRot.x));
  }

  // A clutch in a bay, at the foot of the wall, and a slug to a cell, coming the other way.
  float broodHall (vec3 p, float z, float d) {
    float ax = abs(p.x);

    // The clutches keep to the walls' feet: from the middle of the bore they are this far at least.
    float reach = length(max(vec2(3.0 - ax, p.y - 2.8), 0.0));
    float bi    = floor(z / 6.0);
    vec4  c     = clutchAt(bi);
    float eggs  = 3.0 - abs(z - (bi + 0.5) * 6.0) + 1.0;
    if (c.w > 0.0 && reach >= 0.5) d = min(d, reach);
    if (c.w > 0.0 && reach < 0.5) {
      float s  = c.w;
      float sd = sign(c.x);
      vec3  q  = vec3(p.x - c.x, p.y, z - c.z);
      float e  = length(q - vec3(0.0, 0.8 * s, 0.0)) - s;
      // Laid together: the eggs are webbed where they touch.
      e = smin(e, length(q - vec3(sd * 0.75 * s, 1.75 * s, 0.55 * s)) - 0.68 * s, 0.18 * s);
      e = smin(e, length(q - vec3(-sd * 1.25 * s, 0.45 * s, -0.6 * s)) - 0.56 * s, 0.18 * s);
      pickT(d, e, M_GEL, vec2(fract(c.z * 0.37), s));
    }
    d = min(d, max(eggs, reach));

    // The slugs keep to one side of the way or the other.
    float crawl = z + gT * 0.12;
    float si    = floor(crawl / CELL);
    float sz    = crawl - (si + 0.5) * CELL;
    float h     = hash11(si + 83.0);
    float side  = h < 0.5 ? -1.0 : 1.0;
    // None in the first lap.
    float grow  = smoothstep(0.0, 0.2, 1.5 * uRot.x - 0.38 - 0.6 * fract(h * 4.1));
    float lane  = length(max(vec2(abs(p.x - side * 3.5) - 1.3, p.y - 2.2), 0.0));
    if (grow > 0.0 && lane >= 0.5) d = min(d, lane);
    if (grow > 0.0 && lane < 0.5) {
      float L = (1.4 + 0.8 * fract(h * 7.7)) * grow;
      // It is coming toward the walk: its head is at -z.
      float sl = sdSlug(vec3(p.x - side * 3.5, p.y, -sz), L, h);
      pickT(d, sl, M_SLUG, vec2(h, 0.0));
      pickT(d, gBulb, M_EYE, vec2(0.07, h));
    }
    d = min(d, 0.5 * CELL - abs(sz) + 8.0);

    // What has been spun across the bore, from the second lap, here and there:
    // a growth (threads.ts) over the crown midway between two ribs, made fast to the shell,
    // its hub where the walk goes and torn out of it: the inner metres are
    // gone, and what is left of the inner edge hangs 0.35 m lower than it was
    // spun, 2.4 m up at the lowest, over the slugs' lanes. One may be in every
    // other bay, 18 m to 126 m in, which keeps them 6 m from the tears in the
    // crown and 18 m from the ends: one or two in the second lap, five or so
    // in the third. It grows in from the shell as it comes, and fills toward
    // the walk (0.6 m at most, over 2.2 m from the shell). The slope of the
    // bend (1.42) and of the filling (0.27) is what 0.68 allows.
    float wi  = floor(z / 6.0 + 0.5);
    float ws  = z - 6.0 * wi;
    float wh  = hash11(wi + 211.0);
    float won = step(0.5, mod(wi, 2.0)) * step(1.5, wi) * step(wi, 22.5) * smoothstep(0.0, 0.08, uRot.x - 0.4 - 0.75 * wh);
    if (won > 0.0) {
      vec2  wq  = vec2(p.x, p.y - 1.6);
      float rq  = length(wq);
      float r0  = mix(6.3, 3.9 + 0.5 * fract(wh * 3.3), won);
      float gz  = p.z - ws;
      float bow = (0.15 + 0.37 * (1.0 - smoothstep(6.0, 30.0, abs(gRo.z - gz))) + 0.08 * sin(gT * 0.7 + wh * 30.0))
                * clamp(0.2 * (gRo.z - gz), -1.0, 1.0) * sat((7.0 - rq) / 2.2);
      // Its slime hangs from its inner edge over the middle of the bore, 0.9 m of thread and a metre's fall, which is all 2.6 m inside the edge.
      float web = max(max(r0 - 2.6 - rq, (1.5 - wq.y - 0.3 * abs(wq.x)) * 0.95), abs(ws) - 0.8);
      if (web < 0.4) {
        float px = 0.7 * gPx * length(p - gRo);
        vec2  wb = webBend(wq, 0.16, 0.35, sat((7.0 - rq) / 2.8), wh * 11.0);
        web = sdWeb(wb, ws - bow, 0.35, PI - 0.7, 7.0 + floor(3.0 * fract(wh * 5.9)), r0, 7.1, 0.44,
                    vec2(0.75, 0.12), wh * 50.0, vec4(0.05, 0.17, 0.045, 0.1), px, 1.0);
        float oz = sdOoze(wb, ws - bow, r0, 1.0, vec2(-0.6 * r0, 0.6 * r0), 0.9, 1.0, wh * 90.0);
        if (oz < web) { web = oz; gWeb = vec2(wb.x, 3.0); }
        pickT(d, web * 0.68, M_BONE, vec2(gWeb.x, 2.0 + gWeb.y));
      }
      else d = min(d, web);
    }
    // The next web is a bay away, and fills toward the walk by 0.71 m at most.
    d = min(d, 6.0 - abs(ws) - 0.8);

    // And everything else that crawls it: the floor, the walls, the crown (vermin.ts).
    return sdVermin(p, z, d);
  }

  // --- V: THE LONG SPAN ------------------------------------------------------------

  // One of the span's hangers, the one on 'side' of cell ci: how far off, and
  // in 'live' how far it has woken.
  float sdHanger (vec3 p, float cz, float ci, float side, out float live) {
    float hh = hash21(vec2(ci, side + 9.0));
    live     = wakeOf(fract(hh * 6.7));
    float fl = fleshOf(live);
    vec2  base = vec2(side * 8.1, 0.0);
    float tip  = mix(-1.6, 2.5 + 11.0 * fract(hh * 3.1), fl);
    return sdLimb(vec3(p.x, p.y, cz), base, VEIL_Y + 4.0, tip, mix(0.2, 1.1 + 0.7 * hh, fl), 5.5, hh, live, 1.0 - smoothstep(0.0, 0.5, fl), vec3(base.x, 6.0, p.z - cz), 3.0);
  }

  // The span's hangers: a cable from the deck's edge up into the veil, one to
  // a cell on each side. Each wakes: it lets go of the deck, it thickens from
  // the veil down, and it hangs there and looks for the road. What stands up
  // from under the span either side of it, from the second lap. And what has
  // got a hold of each pylon, and climbs it.
  float broodSpan (vec3 p, float z, float d) {
    float ci   = floor(z / CELL);
    float cz   = z - (ci + 0.5) * CELL;
    float ax = abs(p.x);
    if (uRot.x < 0.3) {
      // Nothing on the span has stirred yet: a cable a side, and the two are one shape.
      float cab = length(vec2(length(vec2(ax - 8.1, cz)), max(-1.6 - p.y, 0.0))) - 0.2;
      pickL(d, cab, M_COIL, vec2(p.y * 25.0, -2.0), 0.0);
    }
    else {
      // The sample's own side's is asked. The other side's is asked only where
      // it can have strayed to within a metre of here; otherwise how far it
      // can have strayed stands in for it.
      float side = p.x < 0.0 ? -1.0 : 1.0;
      float live;
      pickL(d, sdHanger(p, cz, ci, side, live), M_COIL, gCoil, live);
      pickL(d, gDrip, M_GOO, vec2(0.5, 0.0), 1.0);
      float lo  = wakeOf(fract(hash21(vec2(ci, 9.0 - side)) * 6.7));
      float far = ax + 8.1 - mix(13.0, 7.2, 1.0 - smoothstep(0.0, 0.5, fleshOf(lo))) * smoothstep(0.0, 0.6, lo) - mix(0.2, 1.8, fleshOf(lo));
      if (far < 1.0) {
        pickL(d, sdHanger(p, cz, ci, -side, live), M_COIL, gCoil, live);
        pickL(d, gDrip, M_GOO, vec2(0.5, 0.0), 1.0);
      }
      else d = min(d, far);
    }

    float sx   = p.x < 0.0 ? -1.0 : 1.0;
    float h    = hash21(vec2(ci, sx + 3.0));
    float grow = smoothstep(0.0, 0.3, 1.4 * uRot.x - 0.36 - 0.6 * fract(h * 3.7));
    if (grow > 0.0) {
      vec2  base = vec2(sx * (13.5 + 8.0 * h), (fract(h * 9.1) - 0.5) * 4.0);
      float root = uRot.y - 8.0;
      float top  = (4.0 + 30.0 * fract(h * 5.3)) * grow;
      float st   = sdStalk(vec3(p.x, p.y, cz), base, root, top, (0.9 + 1.0 * h) * (0.5 + 0.5 * grow), min(0.16 * (top - root), 4.0), h + sx, vec3(base.x, 6.0, p.z - cz + base.y), 8.5);
      pickL(d, st, M_COIL, gCoil, 1.0);
    }
    if (abs(ci - 1.0) < 0.5 || abs(ci - 6.0) < 0.5) {
      float climb = smoothstep(0.12, 0.7, uRot.x);
      float taper = smoothstep(-26.0, -6.0, p.y) * (1.0 - smoothstep(mix(-20.0, 16.0, climb), mix(-4.0, 40.0, climb), p.y));
      float c     = sdCoil(vec2(p.x - (ci < 3.0 ? -9.0 : 9.0), cz), p.y, 2.2, 9.0, 0.55 + 0.6 * uRot.x, taper, uCrawl * 1.4 + ci, 0.0);
      pickL(d, c, M_COIL, gCoil, 1.0);
    }
    // What stands on the other side of the span keeps to its side: only the hangers are asked from both.
    return min(d, min(0.5 * CELL - abs(cz) + 2.0, abs(p.x) + 6.0));
  }

  // --- VI: THE MOURNING ------------------------------------------------------------

  // The standing: four files a side between the stelae, a marker in nearly
  // every place, in rows. They are stone, and a head shorter than the walk.
  // Each wakes. In a slip, one of them is not where it was (it is asked alone,
  // through a ball, wherever it has got to), or all of them are turned to the
  // lens.
  float broodMourning (vec3 p, float z, float d) {
    float turn = slip(5.0);
    vec3  gone = vec3(-9.0);
    if (slip(2.0) > 0.5 && uSpot.z > Z5 + 6.0 && uSpot.z < Z5 + 162.0) {
      float tsx = uSpot.x < 0.0 ? -1.0 : 1.0;
      gone      = vec3(floor((uSpot.z - Z5) / 2.8), clamp(floor((abs(uSpot.x) - 3.5) / 2.6), 0.0, 4.0), tsx);
      float th  = hash21(vec2(gone.x, (gone.y + 2.0) * tsx));
      vec2  jit = (vec2(fract(th * 7.1), fract(th * 13.3)) - 0.5) * 0.5;
      vec3  q   = vec3(p.x - tsx * (3.5 + 2.6 * (gone.y + 0.5) - uSpot.w) - jit.x, p.y, z - (gone.x + 0.5) * 2.8 - jit.y);
      float bb  = length(q - vec3(0.0, 1.7, 0.0)) - 2.3;
      if (bb < 0.4) addStanding(d, q, p.xz - q.xz, 1e4, th, max(wakeOf(fract(th * 13.7)), 0.25), vec3(p.x - q.x, 1.7, p.z - q.z));
      else d = min(d, bb);
    }

    if (p.y > 4.0) return min(d, p.y - 3.6);

    // The wanderers. To every 11.2 m of the avenue one of the standing, once
    // it is flesh, does not keep to its file. On a clock of its own (8 to 14
    // s) it is in its place for the first two fifths; then it is not: it is
    // in the way, between the files, standing a little off the middle or
    // (half of them) walking across it from one side to the other, the whole
    // width in five to seven seconds; and then it is back in its place. It
    // goes and comes back in no time at all, as a picture glitches: for a
    // tenth of a second it is in both places by turns, 24 times a second.
    // And only far off: one that is in the way when the walk comes within 24
    // to 27 m of it is back at the edge, by the same glitch. It moves only
    // across the way, in one of its block's two middle rows, so it keeps
    // 2.7 m inside its own 11.2, and that stands in for the next block's.
    float bi    = floor(z / 11.2);
    float hb    = hash11(bi * 5.3 + 77.0);
    float wsx   = hb < 0.5 ? -1.0 : 1.0;
    float wrow  = 4.0 * bi + 1.0 + step(0.5, fract(hb * 7.7));
    float wcol  = step(0.5, fract(hb * 3.1));
    float wh    = hash21(vec2(wrow, (wcol + 2.0) * wsx));
    float wlive = wakeOf(fract(wh * 13.7));
    vec3  wcell = vec3(-9.0);
    if (bi > 0.5 && bi < 13.5 && fract(wh * 19.3) > 0.125 && fleshOf(wlive) > 0.3) {
      wcell = vec3(wrow, wcol, wsx);
      vec2  jit   = (vec2(fract(wh * 7.1), fract(wh * 13.3)) - 0.5) * 0.5;
      float zrow  = (wrow + 0.5) * 2.8 + jit.y;
      float ahead = lapDz(Z5 + zrow, gCamZ);
      float tick  = hash11(floor(gT * 24.0) * 1.7 + wh * 31.0);
      float ph    = fract(gT / (8.0 + 6.0 * fract(wh * 5.9)) + fract(wh * 23.3) + 0.024 * (tick - 0.5));
      float wx    = wsx * (3.5 + 2.6 * (wcol + 0.5)) + jit.x;
      if (ph > 0.42 && ph < 0.94 && ahead > 24.0 + 3.0 * tick && ahead < 130.0)
        wx = fract(wh * 41.3) < 0.5 ? wsx * (0.3 + 1.5 * fract(wh * 9.1)) : wsx * mix(2.7, -2.7, (ph - 0.42) / 0.52);
      vec3  q  = vec3(p.x - wx, p.y, z - zrow);
      float bb = length(q - vec3(0.0, 1.7, 0.0)) - 2.3;
      if (bb < 0.4) addStanding(d, q, p.xz - q.xz, mix(6.0 + 12.0 * uRot.x, 1e4, turn), wh, wlive, vec3(p.x - q.x, 1.7, p.z - q.z));
      else d = min(d, bb);
    }
    d = min(d, 5.6 - abs(z - (bi + 0.5) * 11.2) + 2.7);

    float ax  = abs(p.x);
    float sx  = p.x < 0.0 ? -1.0 : 1.0;
    float col = clamp(floor((ax - 3.5) / 2.6), 0.0, 4.0);
    float lx  = ax - (3.5 + 2.6 * (col + 0.5));
    float wi  = floor(z / 2.8);
    float wz  = z - (wi + 0.5) * 2.8;
    float off = max(max(abs(lx) - 1.3, 6.0 - z), z - 162.0);
    if (off > 0.0) return min(d, off + 0.35);

    float h    = hash21(vec2(wi, (col + 2.0) * sx));
    // The middle file is where the stelae stand, and a place in eight is empty.
    bool  plot = abs(col - 2.0) > 0.5 && fract(h * 19.3) > 0.125;
    bool  here = plot && (abs(wi - gone.x) + abs(col - gone.y) + abs(sx - gone.z)) > 0.5
              && (abs(wi - wcell.x) + abs(col - wcell.y) + abs(sx - wcell.z)) > 0.5;
    if (plot) {
      vec2  jit = (vec2(fract(h * 7.1), fract(h * 13.3)) - 0.5) * 0.5;
      vec3  q   = vec3(lx * sx - jit.x, p.y, wz - jit.y);
      // What it is set in stays, whatever has become of it.
      float set = sdPlot(q, wz, h);
      if (set < d) { d = set; gMat = M_STONE; gTag = vec2(CARVED, h); gCut = vec4(q.x, p.y, 0.0, -1.0); gLive = 1.0; }
      if (here) addStanding(d, q, p.xz - q.xz, mix(6.0 + 12.0 * uRot.x, 1e4, turn), h, wakeOf(fract(h * 13.7)), vec3(p.x - q.x, 1.7, p.z - q.z));
    }
    return min(d, min(1.3 - abs(lx), 1.4 - abs(wz)) + 0.35);
  }

  // The chapter's creatures, joined to what the chapter is built of. z is metres into its band.
  float sdBrood (vec3 p, float ch, float z, float d) {
    if (ch < 0.5)      return broodConcourse(p, z, d);
    else if (ch < 1.5) return broodRingRoad(p, z, d);
    else if (ch < 2.5) return broodQuay(p, z, d);
    else if (ch < 3.5) return broodHall(p, z, d);
    else if (ch < 4.5) return broodSpan(p, z, d);
    return broodMourning(p, z, d);
  }
`

// perf: map-side. A sample pays for its own cell's creatures: one to three
// limbs (the long span asks a hanger on each side, and from the second lap a
// stalk as well), a coil, one of the standing. A stalk or a limb is a centre
// line (six sines, two cosines and two smoothsteps, and one normalise for what
// the camera sees of it) and two lengths; a hanging one that is awake asks the
// centre line once more at its tip, but only inside a cylinder about where its
// tip can be, and then a thread, a ball and a smooth minimum for the drop. A
// coil is one atan, one of the standing a capsule asleep, or, awake, a capsule
// round it until the march is near and then about ten capsules, tapers and an
// ellipsoid, and one more of them in a block of the avenue (the wanderer); the thing on the roofs is two
// ellipsoids, a ball and four capsules behind one box and one ball, on one
// chapter; a sample asks one growth and its slime at most (threads.ts). No loop runs past two
// turns.
