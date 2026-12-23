// The field: what the map builds of the slide hall.
export const descentGlsl = `
    // ---- THE DESCENT: sector 2 ----
    //
    // The pools end at a lip, and past it the floor is thirty metres down: a
    // tiled tank the height of a building, black water in the bottom of it,
    // round columns with beams between them. A glass flume leaves the pool
    // and snakes down through it on steel masts, the rider in it, to where
    // the crystal cave has broken in through the far wall. The pools' panels
    // run on over the lip and give out; below that there is a lamp on every
    // column.

    // Where the pools stop, their last row of columns, and the far wall (loop-local).
    #define DESC_LIP 66.0
    #define POOL_COLS_END 63.0
    #define DESC_END 124.0
    // The flume, from the lip to the cave's mouth.
    #define FLUME_END 124.4
    #define FLUME_R 1.3
    // The rows of columns down the hall.
    #define DESC_ROW0 73.0
    #define DESC_ROW 14.5
    #define DESC_HAZE 0.014

    // Whether a position is in the slide hall.
    float descWeight(float z) {
        if (z >= ABYSS_Z) return 0.0;
        float lz = mod(z, LOOP_Z);
        return step(DESC_LIP, lz) * (1.0 - step(DESC_END, lz));
    }

    // How much of the hall's air the eye has.
    float descAir(float z) {
        if (z >= ABYSS_Z) return 0.0;
        float lz = mod(z, LOOP_Z);
        return smoothstep_custom(54.0, 72.0, lz) * (1.0 - smoothstep_custom(126.0, 136.0, lz));
    }

    // Where the camera's carve shrinks, so the flume stands round the eye.
    float descTight(float lz) {
        return smoothstep_custom(60.0, 68.0, lz) * (1.0 - smoothstep_custom(130.0, 140.0, lz));
    }

    // The slide under the eye (getFloorY's sector 2), at a loop-local z.
    float descDeckY(float lz) {
        float t = clamp((lz - 60.0) / 70.0, 0.0, 1.0);
        return -25.0 * t * t * (3.0 - 2.0 * t);
    }

    // The water the rider is in, down the middle of the flume: the pool's
    // level to the lip, then a film down the glass; localZ from 0 at z 60.
    float descWaterline(float localZ, float sl) {
        return mix(0.3 + sl * 0.6, descDeckY(localZ + 60.0) - 0.05, smoothstep_custom(4.0, 14.0, localZ));
    }

    // The black water in the bottom of the tank.
    float descTankY(float sl) {
        return -31.0 + sl * 1.2;
    }

    // The hall's soffit, its half width, and its columns' place across it, squeezed by the laps.
    float descCeilY(float cF) {
        return descDeckY(DESC_LIP) + 7.0 * mix(1.0, 0.45, 1.0 - cF);
    }

    float descWallX(float cF) {
        return max(18.0 * cF, 11.0);
    }

    float descColX(float cF) {
        return max(12.5 * cF, 8.2);
    }

    float descRow(float lz) {
        return clamp(floor((lz - DESC_ROW0) / DESC_ROW + 0.5), 0.0, 3.0);
    }

    // The hall's empty space, positive inside. part: 1 tile, 2 a lamp's
    // housing, 3 the lamp.
    float descHall(vec3 p, float lz, float cF, float sl, out float part) {
        part = 1.0;
        float ceilY = descCeilY(cF);
        float ax = abs(p.x);
        float d = min(min(ceilY - p.y, p.y - descTankY(sl) + 2.0), descWallX(cF) - ax);
        d = min(d, min(lz - DESC_LIP, DESC_END - lz));

        float zc = DESC_ROW0 + DESC_ROW * descRow(lz);
        float zl = lz - zc;
        float cx = descColX(cF);
        float deck = descDeckY(zc);
        // a drum, flared into the soffit
        d = min(d, (length(vec2(ax - cx, zl)) - 1.4 - 0.75 * clamp(p.y - ceilY + 2.4, 0.0, 2.0)) * 0.8);
        // the beam across, over the flume
        d = min(d, max(labBox2(vec2(p.y - deck - 6.4, zl), vec2(0.6, 0.45)), ax - cx));
        // the lamp on the inner side
        vec3 l = vec3(ax - cx + 1.45, p.y - deck - 2.4, zl);
        float house = sdBox(l, vec3(0.12, 0.32, 0.32)) - 0.03;
        float bulb = length(l * vec3(1.0, 0.8, 0.8) + vec3(0.1, 0.0, 0.0)) - 0.2;
        if (house < d) { d = house; part = 2.0; }
        if (bulb < d) { d = bulb; part = 3.0; }
        return d;
    }

    // The flume, at q from the slide under the eye: glass, two thirds of a pipe.
    float flumeGlass(vec2 q, float lz) {
        vec2 a = q - vec2(0.0, 1.0);
        return max(max(abs(length(a) - FLUME_R) - 0.035, a.y + 0.15), max(DESC_LIP - lz, lz - FLUME_END));
    }

    // What holds it: a rolled rim, a flange every 3 m, every other one a
    // whole hoop the rider goes through, every other hoop on a mast.
    float flumeSteel(vec2 q, float lz) {
        vec2 a = q - vec2(0.0, 1.0);
        float d = length(vec2(abs(a.x) - FLUME_R, a.y + 0.13)) - 0.045;
        float s3 = mod(lz - 66.0, 3.0) - 1.5;
        float s6 = mod(lz - 66.0, 6.0) - 4.5;
        float r = length(a) - FLUME_R - 0.09;
        d = min(d, max(labBox2(vec2(r, s3), vec2(0.05, 0.03)), a.y + 0.12));
        // (no hoop until the rider is down in the flume: the first would be at the eye)
        d = min(d, max(labBox2(vec2(r, s6), vec2(0.045, 0.04)), 74.0 - lz));
        float s12 = mod(lz - 66.0, 12.0) - 4.5;
        d = min(d, max(length(vec2(a.x, s12)) - 0.17, a.y + FLUME_R));
        return max(d, max(DESC_LIP - lz, lz - DESC_END));
    }

    // The flume's water and the tank's. The film leans to the outside of
    // every bend (cX is the swing, and the pull is against it).
    float descWater(vec3 p, vec2 q, float cX, float lz, float sl) {
        float line = descWaterline(lz - 60.0, sl) + 0.09 * smoothstep_custom(118.0, 124.0, lz);
        float run = sin(p.z * 3.1 - iTime * 17.0 + q.x * 2.0) * 0.018 + sin(p.z * 1.3 - iTime * 9.0 - q.x * 3.0) * 0.022;
        float film = max(length(q - vec2(0.0, 1.0)) - FLUME_R + 0.02, (p.y - line - 0.09 * cX * q.x - run) * 0.9);
        film = max(film, max(DESC_LIP - lz, lz - FLUME_END));
        float tank = max(p.y - descTankY(sl), max(DESC_LIP - lz, lz - DESC_END));
        return min(film, tank);
    }

`

// What light does there; it stands on the halls' panels, tile and ripples (halls.ts).
export const descentShadingGlsl = `
    // The dark under the pools: teal where the light comes down, black below.
    vec3 descFog(vec3 rd, float lp) {
        vec3 c = mix(vec3(0.012, 0.030, 0.038), vec3(0.070, 0.130, 0.145), smoothstep_custom(-0.7, 0.6, rd.y));
        return mix(c, c * vec3(2.2, 0.4, 0.35), clamp(lp * 0.2, 0.0, 0.8));
    }

    // The lamp on a column: side -1 or 1, row 0 to 3; base is where the lap starts.
    vec3 descLampPos(float row, float side, float base, float cF) {
        float zc = DESC_ROW0 + DESC_ROW * row;
        return vec3(side * (descColX(cF) - 1.8), descDeckY(zc) + 2.4, base + zc);
    }

    vec3 descLampColour(float lp) {
        return mix(vec3(1.0, 0.80, 0.52), vec3(1.0, 0.30, 0.16), clamp(lp * 0.3, 0.0, 0.9));
    }

    float descLampOn(float row, float side, float lp) {
        return panelState(row + 40.0 + side * 3.0, 2.0, clamp(lp * 0.15, 0.0, 0.95));
    }

    // How far the pools' panels have given out, over the lip and on.
    float descDim(float lz, float lp) {
        return clamp(lp * 0.15 + 0.85 * smoothstep_custom(DESC_LIP, 104.0, lz), 0.0, 0.95);
    }

    // The light at a point of the hall: the pools spilling over the lip, the
    // panels that still burn, the lamps of the rows either side. shine gets
    // what a wet surface sends straight back of them.
    vec3 descLight(vec3 p, vec3 n, vec3 r, float sharp, float ao, out vec3 shine) {
        float lp = floor(p.z / LOOP_Z);
        float lz = mod(p.z, LOOP_Z);
        float base = p.z - lz;
        float cF = 1.0 - clamp(lp * 0.14, 0.0, 0.72);
        float ceilY = descCeilY(cF);
        shine = vec3(0.0);

        // off the water below and the lit tile above
        vec3 E = mix(vec3(0.045, 0.105, 0.120), vec3(0.070, 0.115, 0.125), 0.5 + 0.5 * n.y) * ao;

        // the opening over the lip, as a panel of light
        vec3 cool = mix(vec3(0.78, 0.94, 1.0), vec3(1.0, 0.45, 0.35), clamp(lp * 0.2, 0.0, 0.8));
        vec3 v = vec3(clamp(p.x, -11.0 * cF, 11.0 * cF), clamp(p.y, 0.5, ceilY - 0.5), base + DESC_LIP) - p;
        float d2 = dot(v, v);
        v /= sqrt(d2 + 1e-4);
        E += cool * 170.0 * max(dot(n, v), 0.0) * (0.15 + 0.85 * max(-v.z, 0.0)) / (d2 + 40.0) * ao;

        // the panels, as a line of light down the soffit
        float dk = descDim(lz, lp);
        vec2 w = vec2(-p.x * 0.6, ceilY - p.y);
        float dw = length(w);
        E += cool * 6.0 * rowState(p.z, 0.0, dk) * (1.0 - dk) * max(dot(n.xy, w / max(dw, 0.01)), 0.0) / (1.0 + dw) * ao;

        // the lamps: this row's and the next one's
        float row = descRow(lz);
        float next = clamp(row + (lz > DESC_ROW0 + DESC_ROW * row ? 1.0 : -1.0), 0.0, 3.0);
        vec3 lc = descLampColour(lp);
        for (int i = 0; i < 4; i++) {
            float k = i < 2 ? row : next;
            float side = (i == 0 || i == 2) ? 1.0 : -1.0;
            if (i >= 2 && next == row) break;
            vec3 L = descLampPos(k, side, base, cF) - p;
            float dl2 = dot(L, L);
            L /= sqrt(dl2 + 1e-4);
            float on = descLampOn(k, side, lp);
            E += lc * on * 60.0 * max(dot(n, L), 0.0) / (dl2 + 5.0) * (0.4 + 0.6 * ao);
            shine += lc * on * pow(max(dot(r, L), 0.0), sharp) * 3.0 / (1.0 + dl2 * 0.01);
        }
        return E;
    }

    // The hall as a ray leaving a point finds it, with no march: the box of
    // it, plain tile, the panels in the soffit, the pools' light over the lip.
    vec3 descEnv(vec3 p, vec3 r, float lp) {
        float cF = 1.0 - clamp(lp * 0.14, 0.0, 0.72);
        float lz = mod(p.z, LOOP_Z);
        float ceilY = descCeilY(cF);
        float ty = abs(r.y) > 0.001 ? ((r.y > 0.0 ? ceilY : descTankY(lp)) - p.y) / r.y : 1e5;
        float tx = abs(r.x) > 0.001 ? (sign(r.x) * descWallX(cF) - p.x) / r.x : 1e5;
        float tz = abs(r.z) > 0.001 ? ((r.z > 0.0 ? DESC_END : DESC_LIP) - lz) / r.z : 1e5;
        float tt = max(min(ty, min(tx, tz)), 0.0);
        vec3 q = p + r * tt;
        // (held inside the hall, so the light there is the hall's)
        q.z = p.z - lz + clamp(lz + r.z * tt, DESC_LIP + 0.1, DESC_END - 0.1);
        vec3 nq = ty < min(tx, tz) ? vec3(0.0, -sign(r.y), 0.0) : (tx < tz ? vec3(-sign(r.x), 0.0, 0.0) : vec3(0.0, 0.0, -sign(r.z)));
        vec3 none;
        vec3 col = descLight(q, nq, r, 1.0, 1.0, none) * vec3(0.42, 0.50, 0.52);
        if (nq.y > 0.5) col = descFog(r, lp);
        if (nq.y < -0.5) col += vec3(0.85, 0.95, 1.0) * hallPanel(q.xz, cF, descDim(mod(q.z, LOOP_Z), lp)).x;
        if (nq.z > 0.5 && q.y > 0.3 && abs(q.x) < 12.0 * cF) col = vec3(0.62, 0.72, 0.76);
        return mix(col, descFog(r, lp), 1.0 - exp(-DESC_HAZE * tt));
    }

    // A solid of the hall: wet tile, the painted soffit and its panels, the
    // rock where the cave came through, the flume's steel, a lamp.
    vec3 shadeDescent(vec3 p, vec3 n, vec3 rd, float ao, float dist) {
        float lp = floor(p.z / LOOP_Z);
        float lz = mod(p.z, LOOP_Z);
        float cF = 1.0 - clamp(lp * 0.14, 0.0, 0.72);
        float ceilY = descCeilY(cF);
        vec3 r = reflect(rd, n);
        vec3 shine;
        float part;
        float hall = descHall(p, lz, cF, lp, part);
        float fres = 0.04 + 0.96 * pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0), 5.0);

        vec2 q = vec2(p.x - getCamX(p.z), p.y - getFloorY(p.z));
        if (flumeSteel(q, lz) < hall) {
            // brushed stainless: it is what it mirrors, dulled
            vec3 E = descLight(p, n, r, 24.0, ao, shine);
            return E * 0.30 + (descEnv(p, r, lp) * 0.55 + shine * 0.5) * (0.4 + 0.6 * ao);
        }
        if (part > 2.5) {
            float side = sign(p.x);
            return descLampColour(lp) * (0.12 + 2.2 * descLampOn(descRow(lz), side, lp) * (0.6 + 0.4 * max(dot(n, -rd), 0.0)));
        }
        if (part > 1.5) return descLight(p, n, r, 24.0, ao, shine) * 0.12 + shine * 0.1;

        if (n.y < -0.5 && p.y > ceilY - 0.5) {
            // the soffit, in the pools' boards, and what panels it has left
            vec2 b = abs(fract(p.xz / 1.2) - 0.5);
            float seam = smoothstep_custom(0.47, 0.5, max(b.x, b.y)) / (1.0 + dist * 0.08);
            float dk = descDim(lz, lp);
            vec2 own = hallPanel(p.xz, cF, dk);
            vec3 lamp = vec3(0.92, 0.98, 1.0);
            vec3 col = (descLight(p, n, r, 24.0, ao, shine) + lamp * 0.3 * exp(-max(own.y, 0.0) * 1.1) * rowState(p.z, 0.0, dk) * (1.0 - dk)) * (0.6 - 0.12 * seam);
            // (a dead one is still a pane of grey plastic)
            col = mix(col, vec3(0.03, 0.04, 0.042), 0.8 * (1.0 - smoothstep_custom(-0.03, 0.03, own.y)));
            return mix(col, lamp, own.x);
        }

        // the tile: on a drum it goes round it
        float zl = lz - DESC_ROW0 - DESC_ROW * descRow(lz);
        float cx = descColX(cF);
        vec2 onCol = vec2(abs(p.x) - cx, zl);
        bool drum = length(onCol) < 3.2;
        vec2 uv = drum ? vec2(atan(onCol.y, onCol.x) * 1.4, p.y)
                       : (abs(n.y) > 0.6 ? p.xz : (abs(n.x) > 0.6 ? p.zy : p.xy));
        float grout, tone, lod;
        vec2 tilt;
        glazedTile(uv, 0.3, dist * 0.0022 / max(abs(dot(n, rd)), 0.2), grout, tone, lod, tilt);
        vec3 nt = normalize(n + (abs(n.x) > 0.6 ? vec3(0.0, tilt.y, tilt.x) : vec3(tilt.x, tilt.y, 0.0)));

        // the pools' white, older the further down; a blue course every five metres
        float deep = smoothstep_custom(2.0, -30.0, p.y);
        vec3 tile = mix(vec3(0.62, 0.70, 0.72), vec3(0.30, 0.38, 0.37), deep) * (0.88 + 0.12 * tone * lod);
        float course = mod(p.y, 5.0);
        tile = mix(tile, vec3(0.07, 0.24, 0.33), step(course, 0.6) * step(abs(n.y), 0.6));
        // damp in runs down the face, lime under some of them, and the odd tile gone
        float run = caveNoise(vec3(uv.x * 1.6, p.y * 0.10, 3.0));
        float fine = caveNoise(vec3(uv.x * 7.0, p.y * 0.35, 9.0));
        float stain = smoothstep_custom(0.45, 0.85, run * 0.7 + fine * 0.3) * (0.35 + 0.65 * deep);
        tile *= 1.0 - 0.6 * stain;
        tile = mix(tile, vec3(0.50, 0.50, 0.44), 0.45 * smoothstep_custom(0.66, 0.8, fine) * (1.0 - stain));
        float gone = step(0.993 - 0.03 * deep, tone) * lod;
        // slime a metre over the tank
        tile = mix(tile, vec3(0.05, 0.09, 0.06), smoothstep_custom(1.8, 0.2, p.y - descTankY(lp) + 0.5 * run));
        vec3 albedo = mix(tile, vec3(0.17, 0.19, 0.18), max(grout * 0.7, gone));
        float gloss = (1.0 - grout) * (1.0 - gone) * (1.0 - 0.5 * stain);

        // round the hole the cave came through the tile is off, and it is rock
        if (lz > DESC_END - 0.3 && n.z < -0.5) {
            vec2 rel = (vec2(p.x - getCamX(p.z), p.y - getFloorY(p.z) - getCamOffset(p.z)) - caveCentre(p.z)) / caveRadii(p.z);
            float rim = length(rel) + 0.35 * (caveNoise(vec3(floor(uv / 0.3) * 0.21, 5.0)) - 0.5) + 0.06 * (tone - 0.5);
            float bare = step(rim, 1.32);
            float mott = caveNoise(p * 2.1) * 0.6 + caveNoise(p * 7.0) * 0.4;
            albedo = mix(albedo, vec3(0.24, 0.22, 0.19) * (0.4 + 0.9 * mott), bare);
            gloss *= 1.0 - bare;
            nt = normalize(mix(nt, caveBump(p, n, 0.3, 0.5), bare));
        }

        r = reflect(rd, nt);
        vec3 E = descLight(p, nt, r, 140.0, ao, shine);
        vec3 col = albedo * E + shine * gloss * (0.10 + 0.9 * fres) * ao;
        col += descEnv(p, r, lp) * fres * gloss * 0.8 * ao;
        // light off the tank, moving on the lowest of the wall
        float h = p.y - descTankY(lp);
        if (h > 0.0 && h < 9.0) col += albedo * vec3(0.10, 0.17, 0.17) * hallCaustic(vec2(uv.x * 0.6, p.y * 0.5), iTime * 0.6) * exp(-h * 0.35);
        return col;
    }

    // The tank: level, black, a mirror at a low angle.
    vec3 shadeTank(vec3 p, vec3 rd, float dist) {
        float lp = floor(p.z / LOOP_Z);
        vec2 rip = hallRipple(p.xz * 0.6, iTime * 0.6) * 0.7 / (1.0 + dist * 0.03);
        vec3 n = normalize(vec3(-rip.x, 1.0, -rip.y));
        vec3 r = reflect(rd, n);
        r.y = abs(r.y);
        float fres = 0.02 + 0.98 * pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0), 5.0);
        vec3 shine;
        vec3 E = descLight(p, n, r, 260.0, 1.0, shine);
        return E * vec3(0.010, 0.035, 0.040) + descEnv(p, r, lp) * fres + shine * (0.25 + fres);
    }

    // The film down the flume: clear over the glass, torn into streaks that
    // run the way the slide does, white where it rides up the sides.
    vec3 shadeFlume(vec3 p, vec3 n, vec3 rd, float dist) {
        float lp = floor(p.z / LOOP_Z);
        float lz = mod(p.z, LOOP_Z);
        float u = p.x - getCamX(p.z);
        float lod = 1.0 / (1.0 + dist * 0.06);
        // three speeds of streak, long down the slide
        float s = p.z - iTime * 9.0;
        float a = caveNoise(vec3(u * 5.0, s * 0.55, 1.0));
        float b = caveNoise(vec3(u * 13.0 + a * 2.0, s * 1.3 - iTime * 2.0, 7.0));
        float c = caveNoise(vec3(u * 29.0, s * 2.9, 13.0));
        vec3 nw = normalize(n + vec3((a - 0.5) * 0.45 + (b - 0.5) * 0.35, 0.0, (b - 0.5) * 0.25 + (c - 0.5) * 0.2) * lod);
        vec3 r = reflect(rd, nw);
        r.y = abs(r.y);
        float fres = 0.02 + 0.98 * pow(max(1.0 - max(dot(nw, -rd), 0.0), 0.0), 5.0);
        vec3 shine;
        vec3 E = descLight(p, nw, r, 60.0, 1.0, shine);
        float line = descWaterline(lz - 60.0, lp);
        float side = smoothstep_custom(0.42, 0.72, abs(u));
        float foam = smoothstep_custom(0.60, 0.86, b * 0.6 + c * 0.4 + 0.30 * side + 0.22 * smoothstep_custom(DESC_LIP + 8.0, DESC_LIP, lz));
        // the glass under it, and what is under that
        vec3 rr = refract(rd, nw, 0.75);
        vec3 under = descEnv(p, rr, lp) * vec3(0.35, 0.72, 0.74) + E * vec3(0.03, 0.10, 0.11);
        vec3 col = mix(under, descEnv(p, r, lp), fres) + shine * 0.7;
        return mix(col, E * vec3(0.72, 0.82, 0.84) * (0.6 + 0.4 * c), foam * 0.75);
    }

    // The flume's glass over what is behind it: greener the more of it a ray
    // goes through, beaded with spray, bright along the edge it was cut at.
    vec3 shadeGlass(vec3 p, vec3 n, vec3 rd, vec3 behind, float dist) {
        float lp = floor(p.z / LOOP_Z);
        vec2 q = vec2(p.x - getCamX(p.z), p.y - getFloorY(p.z) - 1.0);
        float cosv = max(abs(dot(n, rd)), 0.06);
        float px = dist / iResolution.y;
        float around = atan(q.x, -q.y);
        // spray on it, and what of it runs down
        float bead = caveNoise(vec3(around * 26.0, p.z * 20.0, 2.0));
        float drops = smoothstep_custom(0.74, 0.86, bead) * (1.0 - smoothstep_custom(0.004, 0.014, px));
        vec3 nd = normalize(n + (vec3(caveNoise(p * 31.0), caveNoise(p.zxy * 31.0), caveNoise(p.yzx * 31.0)) - 0.5) * 0.7 * drops);
        vec3 r = reflect(rd, nd);
        float fres = 0.04 + 0.96 * pow(max(1.0 - max(dot(nd, -rd), 0.0), 0.0), 5.0);
        vec3 shine;
        vec3 E = descLight(p, nd, r, 90.0, 1.0, shine);
        vec3 tint = exp(-vec3(1.5, 0.38, 0.46) * 0.10 / cosv);
        vec3 col = mix(behind * tint, descEnv(p, r, lp), fres) + shine * (0.35 + drops);
        // limescale and wear: a little light stays in the glass itself
        float haze = 0.05 + 0.10 * caveNoise(vec3(around * 3.0, p.z * 0.5, 4.0));
        col += E * vec3(0.30, 0.52, 0.50) * haze;
        float cut = smoothstep_custom(-0.24, -0.15, q.y);
        return col + (E * vec3(0.20, 0.60, 0.55) + vec3(0.004, 0.02, 0.019)) * cut;
    }

    // What the lamps leave in the haze.
    vec3 descGlow(vec3 ro, vec3 rd, float t) {
        float lp = floor(ro.z / LOOP_Z);
        float base = ro.z - mod(ro.z, LOOP_Z);
        float cF = 1.0 - clamp(lp * 0.14, 0.0, 0.72);
        vec3 lc = descLampColour(lp);
        vec3 g = vec3(0.0);
        for (int i = 0; i < 8; i++) {
            float row = floor(float(i) * 0.5);
            float side = mod(float(i), 2.0) * 2.0 - 1.0;
            float tc;
            float dd = rayMiss(descLampPos(row, side, base, cF) - ro, rd, t, tc);
            g += lc * descLampOn(row, side, lp) * (0.010 / (dd * dd + 0.03) + 0.05 * exp(-dd * 0.45)) * exp(-DESC_HAZE * tc);
        }
        return g;
    }

`
