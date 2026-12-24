export const hallsGlsl = `    // Blood and the glowing cracks: what the laps do to any matte surface.
    vec3 decayDecals(vec3 albedo, vec3 p, float lZ, float lp, float decayFactor) {
        // BLOOD DECALS: Large, non-uniform biological projections
        if (decayFactor > 0.01) {
            float splatter = sin(p.x * 0.22 + cos(p.z * 0.15)) * cos(p.y * 0.28) * sin(p.z * 0.14 + sin(p.x * 0.08));
            splatter += sin(p.x * 12.0) * cos(p.z * 15.0) * 0.04;

            // Grows in size and fades in seamlessly depending on decayFactor
            float bloodThresh = mix(0.95, 0.12, decayFactor);
            float sharpSplatter = smoothstep_custom(0.0, 0.08, splatter - bloodThresh);

            vec3 bloodSpill = vec3(0.35, 0.002, 0.005) * (0.15 + 0.85 * smoothstep_custom(-0.2, 0.2, sin(p.y * 8.0)));
            albedo = mix(albedo, bloodSpill, sharpSplatter * 0.96);
        }

        float fCrack = getFloorCrack(p, lZ, lp);
        if (fCrack > 0.01) {
            vec3 crackCol = vec3(1.5, 0.02, 0.01) * (1.0 + 8.0 * decayFactor);
            albedo = mix(albedo, crackCol, fCrack);
        }
        return albedo;
    }

    // ---- THE TILED HALLS: the poolrooms (sector 1) and the hall back up to them (sector 6) ----
    //
    // All of it is shading at the hit point; the map is as it was. The halls
    // are lit by three rows of ceiling panels, one a bay, treated as line
    // lights down the hall, and everything glazed mirrors those panels.

    // How much of the tiled-hall look a route position has.
    float hallWeight(float z) {
        if (z >= ABYSS_Z) return 0.0;
        float lz = mod(z, LOOP_Z);
        // (the pools end at the lip the slide hangs from: an edge that is there, so nothing fades across it)
        float w = 1.0 - step(DESC_LIP, lz);
        if (z < LOOP_Z) w = max(w, smoothstep_custom(395.0, 415.0, lz));
        // (every lap but the last closes back into the pools: the hall comes on before the seam)
        else if (z < ABYSS_Z - LOOP_Z) w = max(w, smoothstep_custom(LOOP_Z - 40.0, LOOP_Z - 10.0, lz));
        return w;
    }

    // The hall at z, the way the map builds it: floor, ceiling, squeeze, lap.
    void hallFrame(float z, out float fY, out float ceilY, out float cF, out float sl) {
        sl = decayLoop(z);
        cF = 1.0 - clamp(sl * 0.14, 0.0, 0.72);
        fY = getFloorY(z);
        ceilY = fY + 7.0 * mix(1.0, 0.45, 1.0 - cF);
    }

    // One panel: lit, flickering or dead. Every one is lit on the first lap
    // but a few that stutter; the laps put them out.
    float panelState(float cell, float row, float decay) {
        float h = hash(vec2(cell, row * 7.3 + 1.7));
        float dead = decay * 1.25;
        float on = step(dead, h) * (0.9 + 0.1 * hash(vec2(row, cell)));
        if (h < dead + 0.07 + decay * 0.5) {
            float tick = mod(floor(iTime * 14.0), 89.0);
            on *= 0.25 + 0.75 * step(0.42, hash(vec2(tick, cell + row * 3.0)));
        }
        return on;
    }

    // A row of panels as a line light at a point: the two nearest panels, eased.
    float rowState(float z, float row, float decay) {
        float zc = z / 6.0 - 0.5;
        float f = fract(zc);
        f = f * f * (3.0 - 2.0 * f);
        return mix(panelState(floor(zc), row, decay), panelState(floor(zc) + 1.0, row, decay), f);
    }

    // The panels on the ceiling plane: x = how lit, y = distance to the nearest panel's edge.
    vec2 hallPanel(vec2 xz, float cF, float decay) {
        float pitch = 8.25 * cF;
        float row = clamp(floor(xz.x / pitch + 0.5), -1.0, 1.0);
        float d = max(abs(xz.x - row * pitch) - 1.2 * cF, abs(mod(xz.y, 6.0) - 3.0) - 1.8);
        float state = panelState(floor(xz.y / 6.0), row, decay);
        return vec2((1.0 - smoothstep_custom(-0.03, 0.03, d)) * state, d);
    }

    // Light through moving water: two ridged webs.
    float hallCaustic(vec2 x, float tm) {
        vec2 q = x * 1.6;
        q += 0.35 * vec2(sin(q.y * 1.3 + tm * 0.9), cos(q.x * 1.1 - tm * 0.7));
        float a = sin(q.x * 1.9 + tm * 0.6) + sin(q.y * 2.3 - tm * 0.8) + sin((q.x + q.y) * 1.4 + tm * 0.5);
        q = x * 2.7 + 11.0;
        q += 0.30 * vec2(cos(q.y * 1.7 - tm * 1.1), sin(q.x * 1.5 + tm * 0.8));
        float b = sin(q.x * 2.1 - tm * 0.7) + sin(q.y * 1.7 + tm * 0.9) + sin((q.x - q.y) * 1.6 - tm * 0.6);
        a = 1.0 - abs(a) / 3.0;
        b = 1.0 - abs(b) / 3.0;
        a *= a; a *= a; a *= a;
        b *= b; b *= b; b *= b;
        return a + 0.6 * b;
    }

    // The slope of the water's surface: four trains of ripples.
    vec2 hallRipple(vec2 x, float tm) {
        vec2 g = vec2(0.0);
        g += vec2(0.80, 0.60) * cos(dot(x, vec2(0.80, 0.60)) * 1.9 + tm * 1.3) * 0.030;
        g += vec2(-0.55, 0.83) * cos(dot(x, vec2(-0.55, 0.83)) * 3.1 - tm * 1.7) * 0.022;
        g += vec2(0.25, -0.97) * cos(dot(x, vec2(0.25, -0.97)) * 5.3 + tm * 2.3) * 0.014;
        g += vec2(-0.93, -0.37) * cos(dot(x, vec2(-0.93, -0.37)) * 8.7 - tm * 3.1) * 0.008;
        return g;
    }

    // Square tile of a side, in metres, on a face's own plane; foot is a
    // pixel's footprint there. The grout (its mean once it is finer than a
    // pixel), a tone per tile, how much of the detail is left, and how far off
    // flat each tile was set.
    void glazedTile(vec2 uv, float side, float foot, out float grout, out float tone, out float lod, out vec2 tilt) {
        vec2 g = uv / side;
        vec2 id = floor(g);
        vec2 f = abs(fract(g) - 0.5);
        float fw = foot / side;
        float w = 0.04 + fw;
        lod = 1.0 - smoothstep_custom(0.25, 0.8, fw);
        grout = mix(0.15, smoothstep_custom(0.5 - w, 0.5 - w * 0.35, max(f.x, f.y)), lod);
        tone = hash(id);
        tilt = (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.05 * lod;
    }

    // A surface of the hall, lit. dist is how far the eye is, for the tile's fade.
    vec3 shadeHall(vec3 p, vec3 n, vec3 rd, float ao, float dist) {
        float fY, ceilY, cF, sl;
        hallFrame(p.z, fY, ceilY, cF, sl);
        float decay = clamp(sl * 0.15, 0.0, 0.95);
        float waterY = fY + 0.3 + sl * 0.6;
        vec3 base = getBiomeColor(p.z);
        // (the hall back up climbs steeply, so its soffit leans: told by where it is, not only by its normal)
        bool isCeil = n.y < -0.25 && p.y > 0.5 * (fY + ceilY);

        // --- the surface ---
        vec3 albedo;
        vec3 nt = n;
        float gloss = 0.0;
        if (isCeil) {
            // painted soffit, in 1.2 m boards
            vec2 b = abs(fract(p.xz / 1.2) - 0.5);
            float seam = smoothstep_custom(0.47, 0.5, max(b.x, b.y)) / (1.0 + dist * 0.08);
            albedo = base * (0.86 - 0.16 * seam);
        } else {
            vec2 uv = abs(n.y) > 0.6 ? p.xz : (abs(n.x) > 0.6 ? p.zy : p.xy);
            float grout, tone, lod;
            vec2 tilt;
            glazedTile(uv, 0.25, dist * 0.0022 / max(abs(dot(n, rd)), 0.2), grout, tone, lod, tilt);
            vec3 tile = base * (0.90 + 0.10 * tone * lod);
            // a few tiles a shade of pool blue, and a course of them round the walls
            tile = mix(tile, base * vec3(0.72, 0.90, 0.98), step(0.93, tone) * 0.6 * lod);
            if (n.y < 0.6) {
                float hgt = p.y - fY;
                float course = step(1.5, hgt) * step(hgt, 1.75);
                tile = mix(tile, base * vec3(0.24, 0.56, 0.72), course);
                // damp just over the water, a tide mark above that
                float wet = p.y - waterY;
                tile *= 0.72 + 0.28 * smoothstep_custom(0.0, 0.35, wet);
                tile *= 1.0 - 0.10 * smoothstep_custom(0.05, 0.0, abs(wet - 0.42 - 0.03 * sin(uv.x * 2.3)));
                // run-off under the soffit
                float run = hash(vec2(floor(uv.x * 3.0), 3.0));
                tile *= 1.0 - 0.22 * step(0.8, run) * smoothstep_custom(2.2 + 2.0 * run, 0.0, ceilY - p.y);
            }
            albedo = mix(tile, base * 0.60, grout);
            gloss = 1.0 - grout;
            // each tile is set a little off flat
            nt = normalize(n + (abs(n.y) > 0.6 ? vec3(tilt.x, 0.0, tilt.y) : (abs(n.x) > 0.6 ? vec3(0.0, tilt.y, tilt.x) : vec3(tilt.x, tilt.y, 0.0))));
        }
        albedo = decayDecals(albedo, p, mod(p.z, LOOP_Z), sl, decay);

        // --- the light: three rows of panels as line lights ---
        vec3 lamp = mix(vec3(1.0, 0.98, 0.93), vec3(1.0, 0.62, 0.48), decay);
        float pitch = 8.25 * cF;
        // (a line down the hall lights a face that looks along it from both
        // sides, at half strength; the soffit they hang from gets none)
        float E = 0.0;
        if (!isCeil) {
            for (int i = -1; i <= 1; i++) {
                float row = float(i);
                vec2 v = vec2(row * pitch - p.x, ceilY - 0.05 - p.y);
                float d = length(v);
                float ndl = max(dot(nt.xy, v / max(d, 0.001)), 0.0) + 0.5 * abs(nt.z);
                E += rowState(p.z, row, decay) * (0.25 + 0.75 * ndl) * ndl / (0.7 + d);
            }
        }
        // what comes back off the water and the far walls
        vec3 amb = mix(vec3(0.20, 0.27, 0.29), vec3(0.30, 0.31, 0.32), 0.5 + 0.5 * n.y) * (1.0 - 0.45 * decay);
        vec3 col = albedo * (amb * ao + lamp * E * 3.4 * (0.45 + 0.55 * ao));

        vec2 own = hallPanel(p.xz, cF, decay);
        if (isCeil) {
            // the panel itself, a dark frame round it, and its spill on the soffit
            float ribs = 0.92 + 0.08 * cos(p.x * 52.0);
            float frame = smoothstep_custom(0.10, 0.03, abs(own.y - 0.05));
            col *= 1.0 - 0.6 * frame;
            col += albedo * lamp * 0.55 * exp(-max(own.y, 0.0) * 1.1) * rowState(p.z, clamp(floor(p.x / pitch + 0.5), -1.0, 1.0), decay);
            col = mix(col, lamp * ribs, own.x);
        } else {
            // the glaze mirrors the panels
            vec3 r = reflect(rd, nt);
            if (r.y > 0.02) {
                vec3 c = p + r * ((ceilY - p.y) / r.y);
                float fres = 0.04 + 0.96 * pow(1.0 - max(dot(nt, -rd), 0.0), 5.0);
                col += lamp * hallPanel(c.xz, cF, decay).x * fres * gloss * 0.9;
            }
            // light thrown up off the water
            float h = p.y - waterY;
            if (h > 0.0 && h < 3.5) {
                float c = hallCaustic(vec2(p.x + p.z, p.y * 0.7 + p.z * 0.3), iTime);
                col += albedo * lamp * c * 0.38 * exp(-h * 0.8) * E * 3.4 / (1.0 + dist * 0.04);
            }
        }
        return col;
    }

    // The hall as a ray leaving a point finds it, with no march: the ceiling
    // or a side wall. What a reflection settles for when it has no march to
    // spend, or has spent it.
    vec3 hallEnv(vec3 p, vec3 r, float dist) {
        float fY, ceilY, cF, sl;
        hallFrame(p.z, fY, ceilY, cF, sl);
        float tc = r.y > 0.001 ? (ceilY - p.y) / r.y : 100000.0;
        float tw = abs(r.x) > 0.001 ? (sign(r.x) * 12.0 * cF - p.x) / r.x : 100000.0;
        float tt = min(tc, tw);
        vec3 far = getBiomeColor(p.z + 30.0);
        if (tt > 90.0) return far;
        vec3 nq = tc < tw ? vec3(0.0, -1.0, 0.0) : vec3(-sign(r.x), 0.0, 0.0);
        vec3 col = shadeHall(p + r * tt, nq, r, 1.0, dist + tt);
        return mix(col, far, 1.0 - exp(-0.012 * tt));
    }

    // The floor through the water: refracted, absorbed per channel, with the
    // caustics on it and the columns standing in it.
    vec3 hallUnderwater(vec3 p, vec3 n, vec3 wn, vec3 rd, float dist) {
        float fY, ceilY, cF, sl;
        hallFrame(p.z, fY, ceilY, cF, sl);
        vec3 rr = refract(rd, wn, 0.75);
        float path = (0.3 + sl * 0.6) * n.y / max(-dot(rr, n), 0.2);
        vec3 pf = p + rr * path;
        vec3 fl = shadeHall(pf, n, rr, 1.0, dist + path);
        vec2 q = vec2(abs(pf.x) - 4.5 * cF, mod(pf.z + 3.0, 6.0) - 3.0);
        // (the columns stand in the pool, and again where the hall runs back into it)
        float lz = mod(pf.z, LOOP_Z);
        float cols = max(1.0 - step(POOL_COLS_END, lz), smoothstep_custom(500.0, 550.0, lz));
        fl *= 1.0 - 0.65 * cols * smoothstep_custom(0.3, 0.0, max(abs(q.x), abs(q.y)) - 0.45);
        fl *= 0.78 + 1.0 * hallCaustic(pf.xz, iTime) / (1.0 + dist * 0.05);
        vec3 absorb = exp(-(path + 0.35) * vec3(0.60, 0.13, 0.09));
        vec3 body = getBiomeColor(p.z) * vec3(0.05, 0.30, 0.34);
        return fl * absorb + body * (1.0 - absorb.r);
    }

`
