// Curtain walls: the rooms behind the glass, how a pane takes the light and
// breaks, and the canyon's fins and its mirror of the tower across the slot.
// Spliced into materials.ts where it stands, after the frost and before the rest.

export const facadesGlsl = /* glsl */`  // --- curtain walls -------------------------------------------------------------
  const vec2 ROOM = vec2(4.5, 3.6);   // three panes by a floor

  /** A room's own numbers from its cell: h its hash, lamp the colour of its light, wall its paint. Returns 1 with the lights on. */
  float roomKind(vec2 cell, float lit, float seed, out float h, out vec3 lamp, out vec3 wall) {
    h = hash21(cell + seed);
    lamp = mix(vec3(1.0, 0.82, 0.6), vec3(0.85, 0.92, 1.0), fract(h * 3.3));
    wall = mix(vec3(0.55, 0.52, 0.48), vec3(0.35, 0.38, 0.42), fract(h * 5.9));
    return step(1.0 - lit, fract(h * 13.7)) * mix(1.0, 0.3, gNight);   // night exposure is high: a lit office must not burn out
  }

  /** How much of a pixel w wide is on a bar of half width a, x from its middle; its mean once w is past the period of 1. */
  float bar(float x, float a, float w) {
    return mix(clamp((a - abs(x)) / max(w, 1e-4) + 0.5, 0.0, 1.0), 2.0 * a, smoothstep(0.5, 1.2, w));
  }

  /**
   * The roller blind at the glass, one to a pane: f in the room, y from the
   * floor. Two rooms in five have them, drawn to about the same height. x is
   * the cloth, y the bar along its hem.
   */
  vec2 blind(vec2 f, float h, float px) {
    if (fract(h * 23.1) > 0.4) return vec2(0.0);
    float drop = 0.35 + 1.5 * fract(h * 41.3) + 0.5 * step(0.7, fract(h * 57.0 + floor(f.x / 1.5) * 0.37));
    float y = f.y - (ROOM.y - drop);
    return vec2(smoothstep(-px, px, y), 1.0 - smoothstep(0.02, 0.02 + px, abs(y)));
  }

  #ifndef LITE
  /**
   * A row of desks across the room, z0 behind the glass: the panel towards the
   * window, the top, and a screen to each place, some left on. f and dir as in
   * interior; tm is how far the ray gets, shortened to what it meets. a is the
   * light on it, fp the pixel's footprint there. Alpha 0 where it misses.
   */
  vec4 desks(vec2 f, vec3 dir, float h, vec3 a, float ang, float px, inout float tm) {
    float z0 = 1.1 + 0.9 * fract(h * 19.7);
    float t = z0 / max(dir.z, 1e-3);
    if (t > tm) return vec4(0.0);
    vec2 q = f + dir.xy * t;
    float fp = px + t * ang;
    float place = floor(q.x / 1.5);
    float x = q.x - (place + 0.5) * 1.5;
    float hp = fract(h * 71.0 + place * 0.391);
    vec4 r = vec4(0.0);
    float top = 1.0 - smoothstep(0.76 - fp, 0.76 + fp, q.y);
    if (top > 0.0) {
      // the panel, a hand off the floor, a gap at each place's end
      float gap = max(bar(x / 1.5 - 0.5, 0.02, fp / 1.5), bar(x / 1.5 + 0.5, 0.02, fp / 1.5));
      vec3 c = mix(vec3(0.32, 0.30, 0.27), vec3(0.15, 0.13, 0.12), step(0.5, fract(h * 9.1)));
      r = vec4(c * a * (0.45 + 0.4 * step(0.70, q.y)) * (1.0 - 0.6 * gap) * smoothstep(0.02, 0.14, q.y), top);
    }
    // a screen on its foot, and the chair behind it
    float scr = (1.0 - smoothstep(0.29 - fp, 0.29 + fp, abs(x))) * (1.0 - smoothstep(0.17 - fp, 0.17 + fp, abs(q.y - 1.08)));
    float foot = (1.0 - smoothstep(0.03, 0.03 + fp, abs(x))) * step(q.y, 0.95);
    vec3 glow = mix(vec3(0.35, 0.55, 0.9), vec3(0.8, 0.85, 0.9), fract(hp * 5.0)) * step(0.62, hp) * mix(0.22, 0.14, gNight);
    float lines = 0.55 + 0.45 * bar(fract(q.y * 16.0) - 0.5, 0.25, fp * 16.0);
    if (scr + foot > 0.0 && q.y > 0.76) r = vec4(vec3(0.05) * a + glow * lines * scr, max(scr, foot));
    if (r.a <= 0.0 && dir.y < 0.0) {
      // from above, the desk's top runs back from its panel
      float tt = (0.76 - f.y) / dir.y;
      float z = dir.z * tt;
      if (tt > 0.0 && z > z0 && z < z0 + 0.8 && tt < tm) {
        t = tt;
        r = vec4(vec3(0.42, 0.38, 0.33) * a, 1.0);
      }
    }
    if (r.a > 0.0) tm = t;
    return r;
  }
  #endif

  /**
   * Rooms behind the glass: one per three panes, lit or dark, with a ceiling of
   * light panels, a door and shelves at the back, desks, blinds. dir is the ray
   * in face space (x along, y up, z in), px the pixel's footprint at the glass:
   * what is finer than a pixel goes to its mean.
   */
  vec3 interior(vec2 uv, vec3 dir, float lit, float seed, float px) {
    vec2 cell = floor(uv / ROOM);
    vec2 f = uv - cell * ROOM;
    float h;
    vec3 lightC, wallC;
    float on = roomKind(cell, lit, seed, h, lightC, wallC);
    float amb = 0.1 * (1.0 - gNight) + 0.01;

    float ang = 1.0 / (iResolution.y * 1.25);
    float deep = 4.0 + 3.0 * fract(h * 7.1);
    float tx = dir.x > 0.0 ? (ROOM.x - f.x) / dir.x : f.x / max(-dir.x, 1e-4);
    float ty = dir.y > 0.0 ? (ROOM.y - f.y) / dir.y : f.y / max(-dir.y, 1e-4);
    float tz = deep / max(dir.z, 1e-3);
    float tm = min(tx, min(ty, tz));
    vec3 hp = vec3(f, 0.0) + dir * tm;
    float fp = px + tm * ang;
    // Lamps overhead: walls are brightest under the ceiling, and the daylight dies away from the window.
    float fall = 0.62 + 0.38 * smoothstep(0.0, ROOM.y, hp.y);
    float day = amb * (1.6 - 1.1 * hp.z / deep);
    vec3 col;
    if (tm == ty && dir.y > 0.0) {
      vec2 g = fract(vec2(hp.x / 1.5, hp.z / 1.2)) - 0.5;
      float panel = bar(g.x, 0.3, fp / 1.5) * bar(g.y, 0.2, fp / (1.2 * max(dir.y, 0.05)));
      col = mix(wallC * (day + 0.35 * on), lightC * 2.5, panel * step(0.01, on) * mix(1.0, 0.45, gNight));
    } else if (tm == ty) {
      col = mix(vec3(0.13, 0.11, 0.09), vec3(0.08, 0.10, 0.13), step(0.5, fract(h * 29.0))) * (day + 0.7 * on);
    } else if (tm == tz) {
      col = wallC * (day + 0.75 * on * fall) * lightC;
      #ifndef LITE
      // The back wall: a door at one end, and shelves of files or a pinboard along the rest.
      float dx = hp.x - (h < 0.5 ? 0.8 : ROOM.x - 0.8);
      float door = (1.0 - smoothstep(0.45, 0.45 + fp, abs(dx))) * (1.0 - smoothstep(2.1, 2.1 + fp, hp.y));
      float sx = abs(hp.x - (h < 0.5 ? 2.95 : ROOM.x - 2.95));
      float shelf = (1.0 - smoothstep(1.1, 1.1 + fp, sx)) * (1.0 - smoothstep(1.9, 1.9 + fp, hp.y));
      vec2 sg = vec2(hp.x / 0.09, hp.y / 0.38);
      float book = mix(0.35 + 0.9 * hash21(floor(sg) + h), 0.8, smoothstep(0.3, 1.0, fp / 0.09));
      vec3 files = mix(vec3(0.5, 0.32, 0.22), vec3(0.25, 0.32, 0.4), step(0.5, fract(h * 37.0))) * book;
      files *= 1.0 - 0.75 * bar(fract(sg.y) - 0.5, 0.12, fp / 0.38);
      col *= mix(vec3(1.0), files * 1.1, shelf * step(0.35, fract(h * 17.0)));
      col *= 1.0 - 0.6 * door;
      #endif
    } else {
      col = wallC * (day + 0.55 * on * fall) * mix(vec3(1.0), lightC, 0.5);
    }

    #ifndef LITE
    // Furniture, until it is lost in a pixel; a room in six is to let.
    float seen = 1.0 - smoothstep(0.12, 0.3, px);
    if (seen > 0.0 && fract(h * 61.0) > 0.16) {
      vec4 d = desks(f, dir, h, vec3(amb * 1.3) + 0.6 * on * lightC, ang, px, tm);
      col = mix(col, d.rgb, d.a * seen);
    }
    #endif

    // The cloth glows with the room behind it and takes a little of the day.
    vec2 b = blind(f, h, px);
    col = mix(col, vec3(0.62, 0.58, 0.50) * (amb * 1.8 + 0.42 * on * lightC * (0.6 + 0.4 * f.y / ROOM.y)), b.x * 0.92);
    return col * (1.0 - 0.6 * b.y);
  }

  /** What a curtain wall is made of, by its style (structures.ts): the glass's tint, how many rooms are lit, its reflectance square on. Returns its seed. */
  float facadeKind(vec4 info, out vec3 tint, out float lit, out float f0) {
    float style = info.x;
    float seed = style < 0.5 ? hash21(info.yz) : style * 0.173;
    float tsel = fract(seed * 4.7);
    tint = tsel < 0.25 ? vec3(0.55, 0.70, 0.74) : tsel < 0.5 ? vec3(0.50, 0.54, 0.58) : tsel < 0.75 ? vec3(0.66, 0.55, 0.42) : vec3(0.42, 0.56, 0.72);
    lit = mix(0.3, 0.6, gNight);
    f0 = 0.08;
    if (style > 0.5 && style < 1.5) { f0 = 0.16; tint = vec3(0.55, 0.66, 0.72); }
    if (style > 1.5 && style < 2.5) lit = 0.85;
    if (style > 2.5 && style < 3.5) tint = vec3(0.70, 0.60, 0.45);
    if (style > 3.5) { lit = 0.75; tint = vec3(0.60, 0.68, 0.74); }
    return seed;
  }

  /**
   * A ray along rd as canonical space has it at w: straight outside
   * a bend, and in one what goes into a face as the march did, where the
   * turned direction alone can miss the face it has hit.
   */
  vec3 rayImage(vec3 w, vec3 rd) { return normalize(canonDir(alongRay(w, rd), w.z)); }

  /**
   * Which face of the scene globals' box pc is on, canonical and outward. Read
   * off the box: a bend leans the normal the map gives until it points nearer
   * another axis, and on a chamfer it is a tie each pixel settles its own way.
   */
  vec3 boxFace(vec3 pc) {
    vec3 r = pc - gBoxC;
    vec3 q = abs(r) - gBoxH;
    if (q.y > max(q.x, q.z)) return vec3(0.0, 1.0, 0.0);
    return q.x > q.z ? vec3(sign(r.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(r.z));
  }

  /** The render-space normal of a canonical face N at w: unbend's transpose, so a bend leans it as the wall leans. */
  vec3 faceNormal(vec3 w, vec3 N) {
    vec3 n = renderDir(N, w.z);
    n.z -= turnRate(w.z) * ((w.z - gZ) * n.x - w.x * n.z);
    return normalize(n);
  }

  /**
   * The march stops a hair short of a face, and a ray along it is then metres
   * from where it meets the glass: its rooms came out torn. Carry pc (w in
   * canonical space) on to the plane of the box's face, or of a setback's,
   * 1.8 m in; along v, the ray's image there.
   */
  vec3 ontoFace(vec3 pc, vec3 v, vec3 N) {
    float off = dot(pc - gBoxC, N) - dot(gBoxH, abs(N));
    if (off < -0.9) off += 1.8;
    float into = -dot(v, N);
    return abs(off) > 0.2 || into < 0.01 ? pc : pc + v * off / into;
  }

  /** Mullions and slab edges over col: f the place in the pane, light what falls on them. Under a pixel they go to their mean. */
  vec3 mullions(vec3 col, vec2 f, vec3 light, float px) {
    float fade = clamp(0.05 / max(px, 1e-4), 0.0, 1.0);
    float mull = max(1.0 - smoothstep(0.026, 0.026 + px / 1.5, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.012, 0.012 + px / 3.6, abs(f.y - 0.24)));
    vec3 alu = vec3(0.2, 0.21, 0.22) * light;
    col = mix(col, alu, mull * fade * 0.9);
    return mix(col, mix(col, alu, 0.15), 1.0 - fade);
  }

  /** A curtain wall at second hand, in another's glass or through a pane: the room, the spandrel, what it mirrors (refl, by F), the mullions; no cracks. */
  vec3 plainFacade(vec3 room, vec2 uv, vec3 refl, float F, vec3 tint, vec3 light, float px) {
    vec2 f = fract(uv / vec2(1.5, 3.6));
    vec3 col = f.y < 0.24 ? tint * 0.06 * light : room * tint;
    return mullions(mix(col, refl, F), f, light, px);
  }

  /**
   * A tower seen through a pane (render-space w, the scene globals its own).
   * Its face is read off its box, so it pays for no normal. The phone builds
   * take a room as one flat colour, to keep a third copy of the rooms out.
   */
  vec3 facadeBehind(vec3 w, vec3 rd) {
    vec3 pc = unbend(w);
    vec3 v = rayImage(w, rd);
    vec3 N = boxFace(pc);
    float acrossX = abs(N.x);
    vec3 n = faceNormal(w, N);
    vec3 light = ambient(n) + direct(n, 0.6);
    if (N.y > 0.5) return vec3(0.16, 0.16, 0.17) * light;
    if (hallCover(pc) > 0.0) return vec3(0.2) * hallAmbient(n, pc);

    vec3 tint;
    float lit, f0;
    float seed = facadeKind(gInfo, tint, lit, f0);
    pc = ontoFace(pc, v, N);
    vec2 uv = vec2(mix(pc.x, pc.z, acrossX), pc.y);
    vec3 dirF = vec3(mix(v.x, v.z, acrossX), v.y, max(-dot(v, N), 0.02));
    float px = length(w - vec3(0.0, pathY(gZ), gZ)) / (iResolution.y * 1.25);
    #ifdef LITE
    float h;
    vec3 lamp, wall;
    float on = roomKind(floor(uv / ROOM), lit, seed * 31.0, h, lamp, wall);
    vec3 room = wall * (0.1 * (1.0 - gNight) + 0.01 + 0.6 * on) * lamp;
    #else
    vec3 room = interior(uv, dirF, lit, seed * 31.0, px);
    #endif
    return plainFacade(room, uv, skyBase(toWorld(reflect(rd, n))), fresnel(clamp(-dot(n, rd), 0.0, 1.0), f0), tint, light, px);
  }

  /**
   * The canyon's glass sits 0.35 m behind champagne fins at every mullion. A ray
   * reaching the fins' plane at a along the bay (0 to 1.5 m) and drifting sh along
   * the face before it sinks to the glass meets a fin's side instead where it
   * crosses a mullion; once that is finer than a pixel the bay is averaged.
   * x is how much of the bay is fin, y how deep into the recess the side is met.
   */
  vec2 canyonFins(float a, float sh, float pxF) {
    float x = a + clamp(sh, -1.6, 1.6);
    float over = max(-x, x - 1.5);
    float edge = smoothstep(-pxF, pxF, over);
    float deep = clamp(1.0 - over / max(abs(sh), 1e-3), 0.0, 1.0);
    float avg = smoothstep(0.2, 0.75, pxF);
    return vec2(mix(edge, clamp(abs(sh) / 1.5, 0.0, 1.0), avg), mix(deep, 0.5, avg));
  }

  /**
   * At a grazing angle the canyon's glass is a mirror, and across a 14 m slot
   * what it mirrors is the other tower, not the sky: its panes and rooms, its
   * fins and spandrels, the low sun on whichever face it reaches. Pc and Rc are
   * canonical, N the face's outward normal; the other face is 14 m along it.
   * Past the other tower's top or its ends the sky is what it was.
   */
  vec3 canyonMirror(vec3 pc, vec3 Rc, vec3 N, vec3 skyR, vec3 tint, float lit, float seed, float pxQ) {
    if (Rc.x * N.x < 0.02) return skyR;
    float tA = (7.0 * N.x - pc.x) / Rc.x;
    vec3 q = pc + Rc * tA;
    float zl = mod(q.z, LOOP_Z);
    float on = step(q.y, 45.0) * step(282.0, zl) * step(zl, 340.0);
    if (on < 0.5) return skyR;
    pxQ *= 1.0 + tA;

    // The other face in its own frame: x along +z, y up, z into it.
    vec3 dirF = vec3(Rc.z, Rc.y, abs(Rc.x));
    float sh = dirF.x / max(dirF.z, 0.1) * 0.35;
    vec2 fin = canyonFins(fract(q.z / 1.5) * 1.5, sh, pxQ * 0.5 / max(dirF.z, 0.05));
    vec2 uv = vec2(q.z, q.y) + dirF.xy * 0.35 / max(dirF.z, 0.1);

    vec2 sxz = turnXZ(gSunW.xz, -turnHeading(q.z));
    vec3 sd = normalize(vec3(sxz.x, gSunW.y, sxz.y)) + vec3(1e-5);
    vec3 qo = q - N * 0.05;
    float base = q.z - zl;
    float qs = gSunW.y < 0.02 ? 0.0 : boxClear(qo, sd, vec3(-22.0, -97.5, base + 311.0), vec3(15.0, 142.5, 29.0))
      * boxClear(qo, sd, vec3(22.0, -97.5, base + 311.0), vec3(15.0, 142.5, 29.0));
    vec3 amb = ambient(vec3(0.0));
    vec3 key = gSunCol * 0.1 * qs;

    vec3 R2 = vec3(-Rc.x, Rc.y, Rc.z);
    float F2 = fresnel(abs(Rc.x), 0.08);
    vec3 room = interior(uv, dirF, lit, seed + 17.0, pxQ);
    vec3 col = plainFacade(room, uv, skyBase(toWorld(renderDir(R2, q.z))), F2, tint, amb + key * max(-dot(N, sd), 0.0), pxQ);
    vec3 finC = vec3(0.24, 0.2, 0.15) * (amb * (1.0 - 0.6 * fin.y) + key * max(-sign(dirF.x) * sd.z, 0.0));
    col = mix(col, finC, fin.x);
    return mix(col, gHorizon * 0.5, 1.0 - exp(-gHaze * tA));
  }

  vec3 shadeFacade(vec3 w, vec3 n, vec3 rd, float t, float px) {
    float sun = sunlight(w + n * 0.1);
    vec3 pc = unbend(w);
    vec3 nc = canonDir(n, w.z);
    vec3 rdc = canonDir(rd, w.z);
    vec3 an = abs(nc);
    // The station's hall: its walls are inside, so they take the hall's light and mirror the hall.
    float inHall = step(abs(gInfo.x - 2.0), 0.5) * hallCover(pc);
    vec3 amb = inHall > 0.5 ? hallAmbient(n, pc) : ambient(n);
    if (an.y > an.x && an.y > an.z) {
      if (inHall > 0.5) {
        vec2 cf = abs(fract(vec2(pc.x / 3.0, pc.z / 3.0)) - 0.5) * 3.0;
        if (nc.y < 0.0) {
          // the hall's ceiling: deep coffers, a lamp in each
          float rib = step(1.3, max(cf.x, cf.y));
          float lamp = step(max(cf.x, cf.y), 0.5);
          return vec3(0.5, 0.48, 0.45) * amb * (1.0 - 0.45 * rib) + vec3(1.0, 0.86, 0.66) * 2.6 * lamp;
        }
        return vec3(0.2, 0.19, 0.18) * amb * (0.85 + 0.15 * step(1.45, max(cf.x, cf.y)));
      }
      // a roof: gravel and plant, nobody looks
      return vec3(0.16, 0.16, 0.17) * (ambient(n) + direct(n, sun));
    }
    vec3 N = boxFace(pc);
    if (inHall > 0.5) N = an.x > an.z ? vec3(sign(nc.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(nc.z));   // cut into the box, not on it
    an = abs(N);
    vec3 T = an.x > an.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    vec3 v = rayImage(w, rd);
    pc = ontoFace(pc, v, N);
    vec2 uv = vec2(dot(pc, T), pc.y);
    float style = gInfo.x;

    // The canyon's inner faces: the box is the fins' plane, the glass behind it.
    float canyon = step(abs(style - 3.0), 0.5) * step(an.z, an.x) * step(pc.x * N.x, 0.0);
    vec2 finSide = vec2(0.0);
    vec3 finN = vec3(0.0);
    if (canyon > 0.5) {
      vec3 dirC = vec3(dot(rdc, T), rdc.y, -dot(rdc, N));
      float sh = dirC.x / max(dirC.z, 0.1) * 0.35;
      finSide = canyonFins(fract(uv.x / 1.5) * 1.5, sh, px * 0.5 / max(dirC.z, 0.05));
      finN = renderDir(-sign(dirC.x) * T, w.z);
      uv += dirC.xy * 0.35 / max(dirC.z, 0.1);
    }
    vec2 g = uv / vec2(1.5, 3.6);
    vec2 id = floor(g);
    vec2 f = g - id;

    vec3 tint;
    float lit, f0;
    float seed = facadeKind(gInfo, tint, lit, f0);

    // The pane's fate: a crack front from near bridge height as the runner comes past.
    vec3 face = gBoxC + N * gBoxH;
    vec3 origin = vec3(an.x > an.z ? face.x : gBoxC.x, 0.0, an.x > an.z ? gBoxC.z + (seed - 0.5) * gBoxH.z : face.z);
    vec3 paneC = T * (id.x + 0.5) * 1.5 + vec3(0.0, (id.y + 0.5) * 3.6, 0.0) + N * dot(face, N);
    float eHit = gArrive + 1.5 * (seed - 0.5);
    vec2 fate = facadeFate(id + style * 101.0, seed, paneC, origin, gBoxC.z / SPEED, eHit);

    float h1 = hash21(id + seed), h2 = hash21(id.yx + seed * 3.0);
    float spandrel = step(f.y, 0.24);
    float near = 1.0 - smoothstep(120.0, 220.0, t);
    vec4 cr = vec4(0.0);
    if (fate.x > 0.0 && near > 0.0) cr = spiderweb((f - vec2(0.3 + 0.4 * h2, 0.45 + 0.4 * h1)) * vec2(1.5, 3.6), fate.x, h1, px, 1.4) * near;
    // The shockfront: every pane crazed at once, no star at all.
    #ifdef PLAIN_GLASS
    float crazed = 0.0;
    #else
    float hitAge = gE - eHit;
    float crazed = hitAge > 0.0 ? smoothstep(0.0, 0.06, hitAge) : 0.0;
    if (crazed > 0.0) {
      #ifdef LITE
      vec2 cz = vec2(0.45, h1);
      #else
      vec2 cz = crazing(uv + id * 0.37, px);
      #endif
      cr = vec4(max(cr.x * 0.4, cz.x * crazed), cr.y, cz.y, 1.0);
    }
    #endif

    // Oil-canning: every pane a fraction of a degree off true, and the shards more.
    vec3 Tr = renderDir(T, w.z);
    vec3 nn = normalize(n + (Tr * (h1 - 0.5) + vec3(0.0, 1.0, 0.0) * (h2 - 0.5)) * 0.02);
    nn = shardNormal(nn, cr);
    float F = fresnel(clamp(dot(nn, -rd), 0.0, 1.0), f0);
    vec3 R = reflect(rd, nn);
    vec3 refl = sky(R, w.y, 0.0) + glint(R, sun, 0.04);
    if (canyon > 0.5) refl = canyonMirror(pc, canonDir(R, w.z), N, refl, tint, lit, seed * 31.0, px / max(t, 1e-3));
    if (inHall > 0.5) {
      // across the hall is the other wall, lamps under its balconies; only along it the daylight
      vec3 Rc = canonDir(R, w.z);
      vec3 across = vec3(0.09, 0.075, 0.06) + vec3(1.0, 0.82, 0.6) * 0.5 * smoothstep(0.92, 1.0, cos((Rc.y / max(abs(Rc.x), 0.05) * 18.0 + pc.y + 2.68) * 1.496));
      refl = mix(across, refl, smoothstep(0.6, 0.92, abs(Rc.z)));
    }
    vec3 dirF = vec3(dot(v, T), v.y, max(-dot(v, N), 0.02));
    vec3 room = interior(uv, dirF, lit, seed * 31.0, px) * near + vec3(0.04, 0.045, 0.05) * (1.0 - near) * (0.4 + lit);

    // The heat pulse sets the rooms facing it alight: curtains and desks first,
    // whole floors a few seconds later, smoke banking under the ceilings.
    #ifndef PLAIN_GLASS
    if (gE > 0.6) {
      vec2 rm = floor(uv / vec2(4.5, 3.6));
      float hr = hash21(rm + seed * 7.0);
      float facing = smoothstep(0.05, 0.4, dot(n, gBlastDir));
      float burn = facing * smoothstep(0.6 + hr * 6.0, 3.0 + hr * 9.0, gE) * step(0.35, hr);
      if (burn > 0.0) {
        float lick = vnoise(vec2(uv.x * 1.3, uv.y * 0.9 - gTm * 2.2)) * 0.7 + vnoise(vec2(uv.x * 4.0 + hr, gTm * 9.0)) * 0.5;
        float vy = fract(uv.y / 3.6);
        vec3 flame = vec3(1.0, 0.36, 0.07) * (0.6 + 1.4 * lick) * smoothstep(0.95, 0.25, vy) * 1.6;
        room = mix(room, room * 0.2 + flame, burn);
        room *= 1.0 - 0.7 * burn * smoothstep(0.55, 0.9, vy);   // the smoke under the slab
      }
    }
    #endif

    vec3 col;
    if (spandrel > 0.5) col = mix(tint * 0.06 * (amb + direct(n, sun)), refl, F);
    else col = mix(room * tint, refl, F);
    vec3 litC = (inHall > 0.5 ? amb : ambient(nn)) + direct(nn, sun);
    col = mix(col, litC * 0.8 + 0.02, cr.x * 0.42 * (1.0 - spandrel));
    col = mix(col, litC * 0.5, cr.w * 0.14 * (1.0 - spandrel));      // a cracked pane scatters: it goes faintly milky
    // Round the impact the glass is ground to powder and goes pale.
    col = mix(col, litC * 0.7 + 0.03, cr.y * 0.6 * (1.0 - spandrel));
    col = mix(col, litC * 0.55 + room * tint * 0.3, crazed * 0.45 * (1.0 - spandrel));

    // Blown out: the room, and the jagged rim of glass still in the frame.
    if (fate.y > 0.5 && spandrel < 0.5) {
      vec2 e = min(f - vec2(0.0, 0.24), 1.0 - f) * vec2(1.5, 3.6);
      float rim = min(e.x, e.y) - 0.05 - 0.12 * vnoise(f * vec2(9.0, 21.0) + id);
      col = rim < 0.0 ? litC * 0.8 + 0.05 : room;
    }

    col = mullions(col, f, amb + direct(n, sun), px);
    // The fins' sides: anodised, golden where the low sun runs along the slot.
    if (finSide.x > 0.0) {
      vec3 finC = vec3(0.24, 0.2, 0.15) * (amb * (1.0 - 0.6 * finSide.y) + direct(finN, sun)) + skyBase(toWorld(reflect(rd, finN))) * 0.05;
      col = mix(col, finC, finSide.x);
    }
    return col;
  }
`
