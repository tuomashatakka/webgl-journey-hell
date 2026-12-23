export const caveGlsl = `
    // ---- THE CRYSTAL CAVE: sector 3 ----
    //
    // A limestone cave the route slides down: a water-worn flowstone chute
    // in the floor of a chamber that swells and narrows, quartz growing out
    // of its walls in faceted six-sided prisms with pyramid tips, and a
    // giant beam across the chamber overhead now and then. Nothing in it is
    // lit but by the rider's lamp, so near things are bright and the far
    // cave goes to black, the crystals glinting on the way.

    #define MAT_CRYSTAL 5.0

    // How much of the cave's air a route position has.
    float caveAir(float z) {
        if (z >= ABYSS_Z) return 0.0;
        float lz = mod(z, LOOP_Z);
        return smoothstep_custom(122.0, 136.0, lz) * (1.0 - smoothstep_custom(204.0, 216.0, lz));
    }

    // How much of the cave look a surface has: it starts at the wall it broke through.
    float caveWeight(float z) {
        if (z >= ABYSS_Z) return 0.0;
        float lz = mod(z, LOOP_Z);
        return step(DESC_END, lz) * (1.0 - smoothstep_custom(204.0, 216.0, lz));
    }

    // Where the camera's carve shrinks, so the chute floor stands under the eye.
    float caveTight(float lz) {
        return smoothstep_custom(126.0, 134.0, lz) * (1.0 - smoothstep_custom(208.0, 216.0, lz));
    }

    // The hexagon's own norm: 1 on the flats of a hexagon of apothem 1.
    float caveHex(vec2 v) {
        v = abs(v);
        return max(v.x * 0.8660254 + v.y * 0.5, v.y);
    }

    // A quartz prism from its base along a (unit), u across it: apothem r,
    // length L to the point of a six-faced pyramid 1.6 r tall.
    float caveCrystal(vec3 w, vec3 a, vec3 u, float L, float r) {
        float al = dot(w, a);
        float hn = caveHex(vec2(dot(w, u), dot(w, cross(a, u))));
        float tip = (hn * 1.6 + al - L) / 1.89;
        return max(hn - r, max(-al - 0.6, tip));
    }

    // The chamber's centre and half-axes, from the eye, at z.
    vec2 caveCentre(float z) {
        return vec2(sin(z * 0.07) * 1.4, 1.8 + cos(z * 0.11) * 0.5);
    }

    vec2 caveRadii(float z) {
        return vec2(6.2, 5.0) * (1.0 + 0.22 * sin(z * 0.13 + 1.0) + 0.12 * sin(z * 0.31));
    }

    // The quartz of one 3.2 m cell, at q (from the eye's line) lzc along
    // the cell: eight sectors round the chamber, a crystal and a smaller
    // sibling in most, each kept 0.25 m inside its sector, so the sector's
    // edge bounds its neighbours. axis and span say which crystal is
    // nearest: its axis, how far along it q is of how long it is, and how
    // far out from it in apothems (1 on a face, 1.155 on an edge); side is
    // q's offset from the axis, in apothems.
    float caveQuartz(vec2 q, vec2 cc, vec2 rr, float cz, float lzc, out vec3 axis, out vec3 span, out vec3 side) {
        vec2 rel = q - cc;
        float rot = hash(vec2(cz, 3.1)) * 6.2831853;
        float secA = 6.2831853 / 8.0;
        float ang = atan(rel.y, rel.x) - rot;
        float si = floor(ang / secA + 0.5);
        float id = cz * 8.0 + mod(si, 8.0);
        float h0 = hash(vec2(id, 7.7));
        float h1 = hash(vec2(id, 1.3));
        float h2 = hash(vec2(id, 5.9));
        float h3 = hash(vec2(id, 4.4));
        float d = max((secA * 0.5 - abs(ang - si * secA)) * length(rel), 0.0) + 0.25;
        axis = vec3(0.0, 0.0, 1.0);
        span = vec3(0.0, 1.0, 0.0);
        side = vec3(0.0);
        float ac = (si + (h3 - 0.5) * 0.36) * secA + rot;
        vec2 dir = vec2(cos(ac), sin(ac));
        if (h0 < 0.8 && dir.y > -0.55) {
            vec2 b2 = cc + dir * (1.0 / length(dir / rr) + 0.4);
            float tl = (h2 - 0.5) * 0.7;
            vec2 a2 = -vec2(dir.x * cos(tl) - dir.y * sin(tl), dir.x * sin(tl) + dir.y * cos(tl));
            vec3 a = normalize(vec3(a2, (h2 - 0.5) * 0.2));
            float L = mix(1.4, 5.2, h1 * h1);
            // keep the point 2.4 m off the eye's line
            float bb = dot(b2, a.xy);
            float disc = bb * bb - dot(a.xy, a.xy) * (dot(b2, b2) - 5.76);
            if (bb < 0.0 && disc > 0.0) L = min(L, max((-bb - sqrt(disc)) / dot(a.xy, a.xy), 0.0));
            float r = 0.12 + 0.07 * L * (0.5 + h2);
            vec3 w = vec3(q - b2, lzc - (h3 - 0.5) * 1.0);
            float tw = h0 * 9.0;
            vec3 u0 = normalize(cross(a, vec3(0.0, 0.0, 1.0)));
            vec3 u = u0 * cos(tw) + cross(a, u0) * sin(tw);
            float dc = caveCrystal(w, a, u, L + 0.4, r);
            if (dc < d) { d = dc; axis = a; side = (w - a * dot(w, a)) / r; span = vec3(dot(w, a), L + 0.4, length(side)); }
            // the sibling leans toward the sector's middle, half as long
            vec3 s = normalize(a + vec3(-a.y, a.x, 0.0) * (h3 < 0.5 ? 0.45 : -0.45) + vec3(0.0, 0.0, 0.2 - h2 * 0.4));
            vec3 ws = w - vec3(0.0, 0.0, 0.3);
            float ds = caveCrystal(ws, s, u0, L * 0.5 + 0.3, r * 0.6);
            if (ds < d) { d = ds; axis = s; side = (ws - s * dot(ws, s)) / (r * 0.6); span = vec3(dot(ws, s), L * 0.5 + 0.3, length(side)); }
        }
        return d;
    }

    // A giant beam across the chamber overhead, in some 9 m cells, never
    // lower than 2.1 m over the eye. axis and span as caveQuartz's, where
    // the beam is there.
    float caveBeam(vec3 q, vec2 cc, float z, inout vec3 axis, inout vec3 span, inout vec3 side) {
        float bz = floor(z / 9.0);
        float lzb = z - (bz + 0.5) * 9.0;
        float g0 = hash(vec2(bz, 11.3));
        float beam = max(max(4.5 - abs(lzb) + 0.8, 2.1 - q.y), 2.3 - length(q.xy));
        if (g0 < 0.6) {
            float g1 = hash(vec2(bz, 2.7));
            float g2 = hash(vec2(bz, 8.1));
            float yaw = (g1 - 0.5) * 0.7;
            vec3 a = normalize(vec3(cos(yaw), (g2 - 0.5) * 0.12, sin(yaw)));
            float r = mix(0.35, 0.6, g2);
            vec3 w = vec3(q.x - cc.x - (g1 - 0.5) * 2.0, q.y - 3.3 - g1 * 1.0, lzb);
            vec3 u = normalize(cross(a, vec3(0.0, 1.0, 0.0)));
            beam = min(beam, max(caveHex(vec2(dot(w, u), dot(w, cross(a, u)))) - r, abs(dot(w, a)) - 9.0));
            axis = a;
            // (a beam has no point: its span runs from the middle, the milkiest, out to its ends)
            side = (w - a * dot(w, a)) / r;
            span = vec3(abs(dot(w, a)), 9.0, length(side));
        }
        return beam;
    }

    // The cave's field, empty space positive. q is p from the eye's line;
    // floorY the floor under the eye, from the eye. crystal gets the
    // distance to the quartz alone.
    float caveField(vec3 p, vec3 q, float floorY, out float crystal) {
        vec2 cc = caveCentre(p.z);
        vec2 rr = caveRadii(p.z);
        vec2 rel = q.xy - cc;

        // lumps and scallops on oblique, warped axes, so nothing rings the descent
        float nz = sin(dot(p, vec3(0.83, 0.41, 0.37)) + sin(dot(p, vec3(-0.3, 0.9, 0.5)) * 0.9) * 1.6) * 0.3
                 + sin(dot(p, vec3(-0.6, -0.5, 0.71)) * 1.3 + sin(p.x * 1.1 + p.z * 0.2) * 1.2) * 0.2
                 + sin(dot(p, vec3(0.2, -0.95, 0.4)) * 2.7) * sin(dot(p, vec3(0.9, 0.1, -0.4)) * 2.3) * 0.08;
        float dWall = (1.0 - length(rel / rr)) * min(rr.x, rr.y) + nz;
        float dFloor = q.y - floorY - 0.06 * q.x * q.x + nz * 0.1;
        float rock = smin(dWall, dFloor, 1.2);

        // The quartz: this cell and the nearer neighbour; the cells past
        // them are at least 1.85 m off. No point of it comes within 2.3 m
        // of the eye's line, which is what lets a ray down the middle run.
        float cz = floor(p.z / 3.2);
        float lzc = p.z - (cz + 0.5) * 3.2;
        float sn = lzc > 0.0 ? 1.0 : -1.0;
        vec3 axis;
        vec3 span;
        vec3 side;
        crystal = min(caveQuartz(q.xy, cc, rr, cz, lzc, axis, span, side), caveQuartz(q.xy, cc, rr, cz + sn, lzc - sn * 3.2, axis, span, side));
        crystal = max(min(crystal, 1.85 + abs(lzc)), 2.3 - length(q.xy));
        crystal = min(crystal, caveBeam(q, cc, p.z, axis, span, side));

        return min(rock, crystal);
    }

    // The rider's lamp at a point: warm, a beam down the view in a wide spill.
    vec3 caveLamp(vec3 p, vec3 ro, vec3 fwd, out vec3 l, out float d) {
        vec3 L = ro + vec3(0.0, 0.2, 0.0) - p;
        d = length(L);
        l = L / d;
        float spot = mix(0.3, 1.0, smoothstep_custom(0.7, 0.95, dot(-l, fwd)));
        // (it comes up as the rider nears the hole in the slide hall's wall)
        spot *= mix(0.12, 1.0, smoothstep_custom(96.0, 128.0, mod(ro.z, LOOP_Z)));
        return vec3(1.0, 0.91, 0.78) * 9.0 * spot / (1.0 + 0.008 * d * d);
    }

    // The dark the far cave goes to, with the lamp scattered in it.
    vec3 caveFog(vec3 rd, vec3 fwd, float lp) {
        float f = max(dot(rd, fwd), 0.0);
        vec3 c = vec3(0.02, 0.022, 0.025) + vec3(0.16, 0.145, 0.125) * f * f * f;
        return mix(c, c * vec3(1.6, 0.4, 0.35), clamp(lp * 0.18, 0.0, 0.9));
    }

    // Value noise for the cave's surfaces. Each lattice corner is hashed on
    // its own wrapped coordinate, so the noise is continuous everywhere;
    // labNoise wraps the cell instead and steps on every plane where a
    // coordinate is zero, which is the route's centre line down the chute.
    float caveCorner(vec3 c) {
        return hash1d(dot(mod(c, 289.0), vec3(1.0, 57.0, 113.0)));
    }

    float caveNoise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(caveCorner(i), caveCorner(i + vec3(1.0, 0.0, 0.0)), f.x),
                       mix(caveCorner(i + vec3(0.0, 1.0, 0.0)), caveCorner(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
                   mix(mix(caveCorner(i + vec3(0.0, 0.0, 1.0)), caveCorner(i + vec3(1.0, 0.0, 1.0)), f.x),
                       mix(caveCorner(i + vec3(0.0, 1.0, 1.0)), caveCorner(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
    }

    // The crystal a hit on the quartz belongs to: its axis, how far along it
    // the hit is of how long it is, and its offset from the axis in apothems
    // (the field's own choice, made again).
    void caveCrystalFrame(vec3 p, out vec3 axis, out vec3 span, out vec3 side) {
        vec3 q = vec3(p.x - getCamX(p.z), p.y - getFloorY(p.z) - getCamOffset(p.z), p.z);
        vec2 cc = caveCentre(p.z);
        vec2 rr = caveRadii(p.z);
        float cz = floor(p.z / 3.2);
        float lzc = p.z - (cz + 0.5) * 3.2;
        float sn = lzc > 0.0 ? 1.0 : -1.0;
        vec3 a2, a3;
        vec3 s2, s3;
        vec3 o2, o3;
        float d = caveQuartz(q.xy, cc, rr, cz, lzc, axis, span, side);
        float d2 = caveQuartz(q.xy, cc, rr, cz + sn, lzc - sn * 3.2, a2, s2, o2);
        if (d2 < d) { d = d2; axis = a2; span = s2; side = o2; }
        a3 = axis;
        s3 = span;
        o3 = side;
        if (caveBeam(q, cc, p.z, a3, s3, o3) < d) { axis = a3; span = s3; side = o3; }
    }

    // A small bump in the surface: n bent by the slope of a noise of the given
    // scale (metres to a lump), by up to k.
    vec3 caveBump(vec3 p, vec3 n, float scale, float k) {
        vec3 x = p / scale;
        float n0 = caveNoise(x);
        vec3 g = vec3(caveNoise(x + vec3(0.2, 0.0, 0.0)), caveNoise(x + vec3(0.0, 0.2, 0.0)), caveNoise(x + vec3(0.0, 0.0, 0.2))) - n0;
        g *= 5.0;
        return normalize(n - k * (g - n * dot(g, n)));
    }

    // A surface of the cave: wet limestone, flowstone in the chute, or quartz.
    // (the laps' blood and cracks go on the rock where it is mixed in)
    vec3 shadeCave(vec3 p, vec3 n, vec3 rd, float ao, vec3 ro, vec3 fwd, float isQuartz, float lp) {
        vec3 l;
        float d;
        vec3 lamp = caveLamp(p, ro, fwd, l, d);
        vec3 v = -rd;
        float red = clamp(lp * 0.18, 0.0, 0.9);
        // a pixel's footprint here, for fading what is finer than it
        float px = d / iResolution.y;
        vec3 col;

        if (isQuartz > 0.5) {
            vec3 axis;
            vec3 span;
            vec3 side;
            caveCrystalFrame(p, axis, span, side);
            // a prism stands out of the rock, so the rock round it shades it less
            float aq = mix(1.0, ao, 0.4);
            // the face's own normal, before the growth lines bend it
            vec3 np = n - axis * dot(n, axis);
            np /= max(length(np), 1e-4);
            vec3 np2 = cross(axis, np);
            // the hexagon's edges: light caught along them, the clear core darker between
            float eLod = 1.0 - smoothstep_custom(0.01, 0.04, px);
            float edge = smoothstep_custom(1.11, 1.15, span.z) * eLod;
            float rim = smoothstep_custom(1.0, 1.155, span.z);
            float along = clamp(span.x / span.y, 0.0, 1.0);
            // the prism's faces (the pyramid's lean 0.53 along the axis)
            float prism = 1.0 - smoothstep_custom(0.2, 0.4, abs(dot(n, axis)));
            // milky where it grew from the rock, clear from a third of the way out
            float milk = 0.85 * (1.0 - smoothstep_custom(0.05, 0.35, along));

            // the growth lines across every prism face: shallow steps a few
            // centimetres apart, wavering, in runs, that break the glint into
            // fine bands near to and are gone under a pixel
            float sLod = 1.0 - smoothstep_custom(0.002, 0.008, px);
            float g = span.x * 190.0 + caveNoise(vec3(span.x * 3.0, p.xz * 1.3)) * 7.0;
            float groove = sin(g) * smoothstep_custom(0.3, 0.7, caveNoise(vec3(span.x * 6.0, p.xz * 2.0)));
            n = normalize(n + axis * groove * 0.04 * prism * sLod);

            // clear to milky quartz, a few smoky or faintly violet
            float tone = caveNoise(p * 0.35);
            vec3 qz = mix(vec3(0.90, 0.93, 0.95), vec3(0.80, 0.72, 0.90), smoothstep_custom(0.55, 0.85, tone));
            qz = mix(qz, vec3(0.62, 0.55, 0.48), smoothstep_custom(0.35, 0.1, tone));
            qz = mix(qz, vec3(0.85, 0.22, 0.16), red);
            float cosv = max(dot(n, v), 0.0);
            float fr = 0.045 + 0.955 * pow(max(1.0 - cosv, 0.0), 5.0);

            // inside the clear part: the view ray bent into the body (n 1.544)
            // is followed across the hexagon from where it went in to the face
            // it reaches. more than 40 degrees off that face's normal it cannot
            // get out (total internal reflection) and the face is a mirror of
            // the lamp-lit rock round about; nearer square it lets the dark
            // behind through. a ray that crosses to the face opposite always
            // gets out, one that reaches a face at 60 degrees to it mostly
            // cannot, and one sent down the length is piped along it: so a
            // clear prism is dark glass with bright panes in it that move as
            // the rider does.
            vec3 ri = refract(rd, n, 0.6477);
            vec2 e2 = vec2(dot(side, np), dot(side, np2));
            vec2 d2 = vec2(dot(ri, np), dot(ri, np2));
            float dl = length(d2);
            d2 /= max(dl, 1e-4);
            float tb = 4.0;
            vec2 fb2 = -vec2(1.0, 0.0);
            for (int k = 1; k < 6; k++) {
                vec2 f = vec2(cos(float(k) * 1.0471976), sin(float(k) * 1.0471976));
                float den = dot(d2, f);
                float tk = den > 1e-3 ? (1.0 - dot(e2, f)) / den : 4.0;
                if (tk < tb) { tb = tk; fb2 = f; }
            }
            vec3 fb = np * fb2.x + np2 * fb2.y;
            float cb = dot(ri, fb);
            float tir = smoothstep_custom(0.40, 0.44, 1.0 - cb * cb);
            vec3 ro2 = reflect(ri, fb);
            // each pane its own: what it mirrors lies a different way
            float facet = hash(vec2(dot(fb2, vec2(3.1, 5.3)) + span.y * 7.0, floor(dot(n, axis) * 2.0 + 0.5) + axis.x * 13.0));
            vec3 mirrored = lamp * vec3(0.30, 0.27, 0.24) * (0.2 + 0.8 * facet * facet) * (0.4 + 0.6 * max(dot(ro2, l), 0.0));
            // and broken along the length, where a fracture or a phantom
            // inside stops one pane and starts the next
            mirrored *= 0.3 + 1.4 * smoothstep_custom(0.25, 0.75, caveNoise(vec3(span.x * 1.6, fb2 * 4.0 + span.y * 3.0)));
            // the lamp itself, sent straight back by a pane
            mirrored += lamp * pow(max(dot(ro2, l), 0.0), 24.0) * 0.6 * tir;
            // (what is behind is the rock the crystal stands off, in the lamp, seen dim through it)
            vec3 behind = caveFog(rd, fwd, lp) * 1.5 + lamp * vec3(0.30, 0.27, 0.24) * 0.03;
            // the colour deepens with the path through the body, in apothems
            float thick = clamp(max(tb, 0.0) / max(dl, 0.25), 0.0, 4.0) * 0.5 * mix(1.0, 0.35, smoothstep_custom(0.7, 1.0, along));
            vec3 tint = pow(max(qz, vec3(0.0)), vec3(1.0 + 2.0 * thick));
            vec3 clearPart = mix(behind, mirrored, tir * prism + (1.0 - prism) * 0.5) * tint;
            // the milk: the lamp scattered just under the face, wrapping round it
            vec3 milky = qz * lamp * 0.45 * (0.3 + 0.7 * max(0.45 + 0.55 * dot(n, l), 0.0));
            vec3 body = mix(clearPart, milky, milk) * aq;
            float ndl = max(dot(n, l), 0.0);
            // the veils in the clear part: flaws inside that catch the lamp as it turns
            float veil = smoothstep_custom(0.62, 0.8, caveNoise(p * 4.0 + axis * span.x * 2.0));
            body += lamp * qz * veil * (1.0 - milk) * 0.3 * pow(max(dot(reflect(-l, n), v), 0.0), 3.0) * aq;
            // the faint glow a lit crystal keeps in its depth, so a far one still reads
            body += qz * vec3(0.06, 0.08, 0.10) * (0.6 + 0.4 * (1.0 - cosv));
            vec3 h = normalize(l + v);
            float spec = pow(max(dot(n, h), 0.0), 90.0) * mix(5.0, 2.5, milk);
            vec3 r = reflect(rd, n);
            // what the faces reflect is the dark and the lamp-lit rock about
            vec3 env = caveFog(r, fwd, lp) + lamp * vec3(0.30, 0.27, 0.24) * 0.05 * (0.5 + 0.5 * dot(r, l));
            col = body * (1.0 - fr) + env * fr * mix(1.0, 0.6, milk) + lamp * spec;
            col += lamp * qz * edge * prism * 0.3 * (0.35 + 0.65 * ndl) * aq;
        } else {
            // where the chute is: the floor under the eye's line, and its slope
            float qx = p.x - getCamX(p.z);
            float fY = getFloorY(p.z);
            vec3 nF = normalize(vec3(-0.12 * qx, 1.0, -(getFloorY(p.z + 0.5) - getFloorY(p.z - 0.5))));
            // downhill along the floor
            vec3 down = normalize(cross(cross(nF, vec3(0.0, 0.0, 1.0)), nF));
            down *= sign(-down.y + 1e-4);
            float hF = p.y - fY - 0.06 * qx * qx;
            float flatW = smoothstep_custom(0.55, 0.9, dot(n, nF)) * (1.0 - smoothstep_custom(0.4, 1.4, hF));

            // the walls: dissolution scallops and grit, bent into the normal
            float bLod = 1.0 - smoothstep_custom(0.01, 0.05, px);
            // (the flowstone is smoothed over by what has run down it)
            vec3 nb = caveBump(p, n, 0.35, 0.35 * (1.0 - 0.75 * flatW) * bLod);
            nb = caveBump(p, nb, 0.08, 0.14 * (1.0 - 0.5 * flatW) * (1.0 - smoothstep_custom(0.003, 0.015, px)));

            // the flowstone: low rimstone dams across the flow, lobed downhill,
            // each its own height (some barely there), a still pool held
            // behind the taller ones, a water film running down the rest
            float sF = dot(p, down) - 0.12 * qx * qx + 0.2 * sin(qx * 1.9 + p.z * 0.4) + 0.5 * caveNoise(p * 0.9);
            float u = sF / 0.7;
            float cell = floor(u);
            float f = fract(u);
            float damH = smoothstep_custom(0.35, 1.0, hash(vec2(cell, 4.1)));
            float tLod = (1.0 - smoothstep_custom(0.03, 0.09, px)) * damH;
            float rim = smoothstep_custom(0.7, 0.82, f) * (1.0 - smoothstep_custom(0.82, 0.9, f));
            float face = smoothstep_custom(0.84, 0.92, f);
            float pool = (1.0 - smoothstep_custom(0.45, 0.7, f)) * tLod;
            // a pool lies flatter than the chute, a face drops steeper, a rim lips up
            float tilt = (-0.12 * (1.0 - face) - 0.12 * rim + 0.25 * face) * tLod;
            vec3 nf = normalize(nb + down * tilt * flatW);
            // the water running down in sheets, over the faces and off the rims
            float sheet = caveNoise(vec3(qx * 6.0, dot(p, down) * 1.4 - iTime * 2.2, cell));
            nf = normalize(mix(nf, caveBump(p + down * iTime * 0.6, nf, 0.05, 0.2), (1.0 - pool) * flatW * tLod));
            vec3 nn = normalize(mix(nb, nf, flatW));

            // limestone in strata, mottled; cream flowstone where it lies flat
            float strata = 0.92 + 0.08 * sin(p.y * 1.7 + sin(p.x * 0.5 + p.z * 0.37) * 2.5);
            float mott = caveNoise(p * 1.7) * 0.6 + caveNoise(p * 5.3) * 0.4;
            vec3 rock = vec3(0.30, 0.27, 0.24) * strata * (0.6 + 0.8 * mott);
            // dark streaks where water has run down the walls
            rock *= 1.0 - 0.35 * smoothstep_custom(0.55, 0.8, caveNoise(vec3(p.x * 3.0, p.y * 0.25, p.z * 3.0)));
            // the flowstone in growth bands, its rims white with fresh calcite,
            // the pools darker under their water
            float band = 1.0 - 0.1 * (0.5 + 0.5 * sin(sF * 41.0 + mott * 3.0)) * (1.0 - smoothstep_custom(0.01, 0.03, px));
            vec3 flow = vec3(0.52, 0.45, 0.36) * (0.85 + 0.3 * mott) * band;
            flow *= mix(1.0, (1.0 + 0.15 * rim - 0.08 * face) * mix(1.0, 0.8, pool), tLod);
            vec3 albedo = mix(rock, flow, flatW);
            albedo = mix(albedo, vec3(0.35, 0.01, 0.02), red * 0.6);

            float ndl = max(dot(nn, l), 0.0);
            float amb = 0.08 * (0.6 + 0.4 * nn.y);
            col = albedo * (lamp * ndl + amb) * ao;
            // water on the flowstone, and a film down the walls
            float wet = mix(0.25, 1.0, flatW);
            vec3 h = normalize(l + v);
            vec3 nw = normalize(mix(nn, nF, pool * flatW));
            col += lamp * pow(max(dot(nn, h), 0.0), mix(18.0, 60.0, flatW)) * 0.45 * wet * (0.6 + 0.8 * sheet) * ao;
            // the still pools mirror the lamp as a sharp spot
            col += lamp * pow(max(dot(nw, h), 0.0), 300.0) * 0.8 * pool * flatW * ao;
            // the calcite glitters: a crystal face here and there turned to the lamp
            vec3 cg = floor(p * 70.0);
            float gl = hash(cg.xz + cg.y * 17.3);
            vec3 gn = normalize(nn + (vec3(hash(cg.xz + 1.7), hash(cg.zy + 2.9), hash(cg.yx + 5.3)) - 0.5) * 1.2);
            float glint = step(0.93, gl) * pow(max(dot(gn, h), 0.0), 40.0) * (1.0 - smoothstep_custom(0.004, 0.012, px));
            col += lamp * glint * 0.8 * mix(0.3, 1.0, flatW) * ao;
        }
        return col;
    }

`
