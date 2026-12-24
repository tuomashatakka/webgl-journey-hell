import { march, normalTetra, occlusion, softShadow } from '𐕣/glsl/march'


const PRIMARY_GATHER = `
        #ifndef LITE
            // Accumulate volumetric oxblood vein/smoke glow during sector 666 falls (heavy effects only)
            if (uHeavy > 0.5) {
                float l_g, s_g, dc_g, sa_g, sb_g, bl_g, lZ_g, sLen_g, iF_g, iC_g;
                getSegmentData(p.z, l_g, s_g, dc_g, sa_g, sb_g, bl_g, lZ_g, sLen_g, iF_g, iC_g);
                if (s_g == 666.0 && iF_g > 0.3) {
                    // Rising red flame-smoke tendrils near surfaces (vein fog tension)
                    float vt = veinField(p, iTime);
                    fogTension += max(0.0, 0.012 - res.x) * (0.5 + vt) * iF_g;
                    voidGlow += vt * exp(-abs(res.x) * 4.0) * 0.02 * iF_g;
                }
            }

            if (uHeavy > 0.5 && decayFactor > 0.05) {
                float l, s, dc, sa, sb, bl, lZ, sLen, iF, iC;
                getSegmentData(p.z, l, s, dc, sa, sb, bl, lZ, sLen, iF, iC);
                float fY_p = getFloorY(p.z);
                float heightAboveFloor = p.y - fY_p;
                if (heightAboveFloor > 0.0 && heightAboveFloor < 15.0) {
                    float fCrack = getFloorCrack(p, lZ, rot);
                    godRayAccum += fCrack * exp(-heightAboveFloor * 0.28) * 0.02 * (1.0 + 3.0 * decayFactor);
                }
            }
        #endif
`

export const shadingGlsl = `    // Standard Normal Calculation
    ${normalTetra({ map: 'map', eps: '0.5773 * 0.005', params: 'float ignoreWater', mapArgs: ', ignoreWater', read: '.x', indent: 4, tab: 4 })}

    // Ambient Occlusion
    ${occlusion({ map: 'map', taps: 'AO_STEPS', first: '0.02', spacing: 'AO_SPAN', falloff: 'AO_DECAY', gain: '2.5', tail: ' * (5.0 / float(AO_STEPS))', params: 'float ignoreWater', mapArgs: ', ignoreWater', read: '.x', indent: 4, tab: 4 })}

    #ifndef LITE
    // How much of the labyrinth's sun reaches a point: a soft shadow march.
    ${softShadow({ name: 'labShadow', map: 'map', mapArgs: ', 1.0', read: '.x', t0: '0.08', steps: 28, lod: 'lodSteps(28.0)', k: '8.0', hmin: '0.08', hmax: '2.5', after: 'res < 0.02 || t > 40.0', indent: 4, tab: 4 })}
    #endif

    #ifdef LITE
    // What a reflection would have found, without marching for it: the room
    // itself, as dimly as the full build lights what its reflections hit —
    // ceilings at the ambient term, walls a little above it. (Distance fog is
    // the primary hit's to apply, as it is for the real thing.)
    vec3 cheapReflection(vec3 p, vec3 dir) {
        return getBiomeColor(p.z + 6.0) * mix(0.28, 0.42, 1.0 - abs(dir.y));
    }
    #endif

    // The attendant (docs/the-attendant.md): on the water at the end of the
    // pools, black against their light. He takes up the same of the picture
    // however near the walk comes, so he is not getting nearer, he is getting
    // smaller: knee high at eight metres, and then not there.
    vec3 attendant(vec3 col, vec3 ro, vec3 rd, vec3 air, float px, inout float reach) {
        float lap = floor(ro.z / LOOP_Z);
        float off = lap * LOOP_Z + 53.0 - ro.z;
        if (off < 7.0 || off > 60.0 || ro.z > ABYSS_Z) return col;
        float far;
        vec3  at    = vec3(1.5, 0.28 + decayLoop(ro.z) * 0.6, ro.z + off);
        float cover = attendantTorn(ro, rd, at, off / 26.0, reach, px, smoothstep(10.0, 7.0, off), floor(iTime * 12.0), far);
        if (cover > 0.5) reach = far;
        return attendantOver(col, air, 0.012, far, cover);
    }

    void main() {
        vec2 uv = (WJH_PRE_FRAGCOORD(WJH_FRAGCOORD) - 0.5 * iResolution.xy) / iResolution.y;

        // Synchronize camera track
        float camZ = uPlayerZ;

        float walkBob = abs(sin(iTime * 4.0)) * 0.18 - 0.09;
        float walkSway = cos(iTime * 2.0) * 0.1;

        float loop, sector, descent, setpieceA, setpieceB, blend, localZ, secLen, fallAmt, isCrystal;
        getSegmentData(camZ, loop, sector, descent, setpieceA, setpieceB, blend, localZ, secLen, fallAmt, isCrystal);

        bool is666 = (sector == 666.0);
        // how much of the abyss the eye is in: it comes on and goes as the sector's ends do
        float a666 = is666 ? abyssEase(loop, descent) : 0.0;
        // Intense scary rumbling screenshakes during the walls sequence, eased in and out with the fall
        float shake = a666 * (1.0 - smoothstep_custom(0.3, 0.5, fallAmt));
        walkBob += sin(iTime * 85.0) * 0.35 * shake;
        walkSway += cos(iTime * 75.0) * 0.35 * shake;

        float camX = getCamX(camZ) + walkSway;
        float minCamY = getFloorY(camZ) + getCamOffset(camZ);
        float currentWaterY = -1000.0;

        if (sector == 1.0) {
            currentWaterY = 0.3 + decayLoop(camZ) * 0.6;
        } else if (sector == 2.0) {
            // (over the lip the eye comes down with the water, from standing in the pool to sitting in the flume)
            currentWaterY = descWaterline(localZ, loop) - 0.3 * smoothstep_custom(4.0, 14.0, localZ);
        }

        float camY = getCamY(camZ) + getCamOffset(camZ) + walkBob;
        camY = max(camY, minCamY + 0.05);
        camY = max(camY, currentWaterY + 1.15);

        // Global descent measure + finale fall distance (used for FOV & perpetual drift)
        // (through the lap at the one rate, so the field of view does not step where sector 666 starts)
        float gd = camZ >= ABYSS_Z ? loop + 1.0 : loop + clamp(mod(camZ, LOOP_Z) / LOOP_Z, 0.0, 0.999);
        float zFinale = max(camZ - ABYSS_Z, 0.0);

        // Perpetual always-on drift (walk-speed independent)
        float driftAmt = mix(0.06, 0.5, clamp(zFinale / 300.0, 0.0, 1.0));

        vec3 ro = vec3(camX, camY, camZ);
        ro.x += sin(iTime * 0.23) * driftAmt;
        ro.y += cos(iTime * 0.17) * driftAmt * 0.6;

        vec3 ta = vec3(
            getCamX(camZ + 15.0),
            getCamY(camZ + 15.0) + getCamOffset(camZ + 15.0),
            camZ + 15.0
        );

        // The camera faces +z with right = cross(fwd, Y) = -x, so a pointer on
        // the right moves the target toward -x.
        ta.xy += vec2(-uPointer.x * 6.8, uPointer.y * 5.5);

        // Continuous fall pitch driven by fallAmt (keeps the up-vector stable, no straight-down snap)
        ta.y -= fallAmt * 22.0;
        vec3 fwd = ta - ro;
        fwd.z = mix(fwd.z, fwd.z * 0.15, fallAmt);
        ta = ro + fwd;
        vec3 cw = normalize(ta - ro);
        vec3 cp = vec3(0.0, 1.0, 0.0);

        vec3 cu = normalize(cross(cw, cp));
        vec3 cv = cross(cu, cw);

        // Gentle continuous roll proportional to fallAmt
        float tiltAngle = fallAmt * 0.15 * sin(iTime * 0.7);

        if (abs(tiltAngle) > 0.01) {
            float cT = cos(tiltAngle), sT = sin(tiltAngle);
            vec3 original_cu = cu;
            cu = original_cu * cT - cv * sT;
            cv = original_cu * sT + cv * cT;
        }

        // Continuous FOV: focalLength is inverse FOV (smaller = wider).
        float f = mix(1.0, 0.40, clamp(gd / 3.0, 0.0, 1.0));
        if (zFinale > 0.0) {
            f = mix(0.40, 0.24, clamp(zFinale / 400.0, 0.0, 1.0));
        }
        float focalLength = max(f, 0.22);

        vec3 rd = normalize(uv.x * cu + uv.y * cv + focalLength * cw);
        WJH_CAMERA(ro, cu, cv, cw, focalLength);

        // --- PRIMARY RAYMARCH ---
        float matID = 0.0;
        float godRayAccum = 0.0;
        // the rot, eased across every seam (decayLoop): the blood and the cracks do not step there
        float rot = decayLoop(camZ);
        float decayFactor = clamp(rot * 0.15, 0.0, 0.9);

        float crystalGlow = 0.0;
        float fogTension = 0.0;
        float voidGlow = 0.0;

        ${march({ map: 'map', mapArgs: ', 0.0', t0: '0.0', seed: {}, steps: 'MAX_STEPS', cap: 'uHeavy < 0.5 && i >= 50', lod: 'lodShare(float(MAX_STEPS), 0.85)', p: 'p', field: { name: 'res', type: 'vec2', dist: 'res.x' }, onStep: PRIMARY_GATHER, eps: 'max(SURF_DIST, CONE_EPS * t)', hit: 'matID = res.y;', farFirst: true, step: 'res.x', tMax: 'MAX_DIST', indent: 8, tab: 4 })}

        vec3 col = vec3(0.0);
        vec3 fogColor = getBiomeColor(ro.z + 30.0);
        float lwc = is666 ? 0.0 : labWeight(camZ + 6.0);
        if (lwc > 0.001) fogColor = mix(fogColor, labFog(rd, loop), lwc);
        float dsc = is666 ? 0.0 : descAir(camZ + 6.0);
        if (dsc > 0.001) fogColor = mix(fogColor, descFog(rd, loop), dsc);
        float cvc = is666 ? 0.0 : caveAir(camZ + 6.0);
        if (cvc > 0.001) fogColor = mix(fogColor, caveFog(rd, cw, loop), cvc);
        float hyc = is666 ? 0.0 : hydWeight(camZ + 6.0);
        if (hyc > 0.001) fogColor = mix(fogColor, hydFog(rd, loop), hyc);
        vec3 sunDir = normalize(vec3(0.3, 0.8, 0.1));

        if (t < MAX_DIST) {
            vec3 p = ro + rd * t;
            float l_p, s_p, dc_p, sa_p, sb_p, bl_p, lZ_p, sLen_p, fA_p, iC_p;
            getSegmentData(p.z, l_p, s_p, dc_p, sa_p, sb_p, bl_p, lZ_p, sLen_p, fA_p, iC_p);

            // The pool's water lies level, so its normal needs no taps.
            vec3 n = vec3(0.0, 1.0, 0.0);
            if (matID != MAT_WATER || s_p != 1.0) n = calcNormal(p, 0.0);

            // How much of the tiled halls is in this hit.
            float hw = hallWeight(p.z);
            // Whether it is in the slide hall: the room has edges, so the hit has.
            bool inDesc = descWeight(p.z) > 0.5;
            // How much of the abyss: at the ends of sector 666 the hit is also the hall's.
            float aw_p = (s_p == 666.0) ? abyssEase(l_p, dc_p) : 0.0;

            // (down the cave's chute the occlusion does not see the camera's carve, which is no surface)
            float aoMap = (s_p != 666.0 && caveTight(mod(p.z, LOOP_Z)) > 0.001) ? 2.0 : 0.0;
        #ifdef LITE
            float aoHit = max(calcAO(p, n, aoMap), 0.35);
            #define HIT_AO aoHit
        #else
            #define HIT_AO max(calcAO(p, n, aoMap), 0.35)
        #endif

            vec3 abyssCol = vec3(0.0);
            if (s_p == 666.0) {
                // Unified ABYSS palette: oxblood rock + glowing lava-blood veins, cross-faded across set-pieces.
                float ao = HIT_AO;
                float dif = max(dot(n, sunDir), 0.0);

                vec3 tint = mix(pieceTint(sa_p), pieceTint(sb_p), bl_p);
                float vInt = mix(pieceVeinInt(sa_p), pieceVeinInt(sb_p), bl_p);
                vec3 albedo = mix(ABYSS_ROCK, ABYSS_DEEP, clamp(dc_p, 0.0, 1.0)) * tint;

                abyssCol = albedo * (dif * 0.45 + 0.12) * ao;
                float deepen = 1.0 + dc_p * 0.8;
                abyssCol += abyssEmissive(p, iTime, vInt * deepen);
            }
            if (aw_p > 0.999) {
                col = abyssCol;
            } else if (matID == MAT_WATER && s_p == 2.0 && hw < 0.5) {
                // the flume's water, or the tank's under it: both mirror the hall in closed form, with no march
                col = p.y < descTankY(l_p) + 1.0 ? shadeTank(p, rd, t) : shadeFlume(p, n, rd, t);
            } else if (matID == MAT_WATER) {
                float flow = iTime * 3.0;

                vec3 waterNormal = n;
                waterNormal.x += sin(p.x * 6.0 + flow) * 0.06;
                waterNormal.z += cos(p.z * 6.0 + flow * 1.5) * 0.06;
                waterNormal = normalize(waterNormal);
                if (hw > 0.001) {
                    vec2 ripple = hallRipple(p.xz, iTime) / (1.0 + t * 0.05);
                    waterNormal = normalize(mix(waterNormal, normalize(n + vec3(-ripple.x, 0.0, -ripple.y)), hw));
                }

                float fresnel = pow(1.0 - max(dot(waterNormal, -rd), 0.0), 5.0);
                vec3 waterReflDir = reflect(rd, waterNormal);
            #ifdef LITE
                vec3 reflCol = cheapReflection(p, waterReflDir);
                if (hw > 0.001) reflCol = mix(reflCol, hallEnv(p, waterReflDir, t), hw);
            #else
                vec3 reflCol = fogColor;
                float wt = 0.1;
                float wHit = 0.0;

                ${march({ map: 'map', mapArgs: ', 1.0', ro: 'p', rd: 'waterReflDir', t: 'wt', steps: '40', lod: 'lodSteps(40.0)', lodBreak: 'wt = 41.0;', p: 'wp', field: { name: 'wres', type: 'vec2', dist: 'wres.x' }, eps: 'SURF_DIST', hit: 'wHit = 1.0;', farFirst: true, step: 'wres.x', tMax: '40.0', indent: 16, tab: 4 })}

                if (wt < 40.0) {
                    vec3 wp = p + waterReflDir * wt;
                    vec3 wn = calcNormal(wp, 1.0);
                    float rDif = max(dot(wn, sunDir), 0.0);
                    vec3 rAlbedo = getBiomeColor(wp.z);
                    float rAo = calcAO(wp, wn, 1.0);
                    reflCol = rAlbedo * (rDif * 0.6 + 0.4) * rAo;
                    if (descWeight(wp.z) > 0.5) reflCol = shadeDescent(wp, wn, waterReflDir, rAo, t + wt);
                    float hwR = hallWeight(wp.z);
                    if (hwR > 0.001) {
                        vec3 lit = shadeHall(wp, wn, waterReflDir, rAo, t + wt);
                        reflCol = mix(reflCol, mix(lit, fogColor, 1.0 - exp(-0.012 * wt)), hwR);
                    }
                }
                // A march that ran out short of a surface settles for the hall solved in closed form.
                if (hw > 0.001 && wHit < 0.5) reflCol = mix(reflCol, hallEnv(p, waterReflDir, t), hw);
            #endif

                vec3 refrCol = (s_p == 666.0) ? vec3(0.3, 0.01, 0.02) : vec3(0.01, 0.12, 0.16);
                refrCol = getBiomeColor(p.z) * 0.2 + refrCol * 0.8;

                col = mix(refrCol, reflCol, mix(0.12, 0.88, fresnel));
                if (hw > 0.001) {
                    vec3 seen = hallUnderwater(p, n, waterNormal, rd, t);
                    col = mix(col, mix(seen, reflCol, 0.02 + 0.98 * fresnel), hw);
                }
            } else {
                float dif = max(dot(n, sunDir), 0.0);
                float ao = HIT_AO;

                vec3 albedo = getBiomeColor(p.z);

                if (matID == MAT_MATTE) {
                    if (s_p == 1.0 || s_p == 5.0 || s_p == 6.0) {
                        vec3 grid = smoothstep_custom(0.0, 0.05, abs(fract(p * 2.0) - 0.5));
                        float lines = grid.x * grid.y * grid.z;
                        albedo *= mix(0.6, 1.0, lines);
                    }

                    albedo = decayDecals(albedo, p, lZ_p, rot, decayFactor);
                }

                if (matID == MAT_FLESH) {
                    float vein = sin(p.x * 12.0) * cos(p.y * 12.0) * sin(p.z * 12.0);
                    vec3 fleshBase = vec3(0.55, 0.02, 0.04);
                    vec3 veinCol = vec3(0.18, 0.0, 0.12);
                    if (vein > 0.5) fleshBase = mix(fleshBase, veinCol, 0.6);
                    albedo = fleshBase;
                }

                col = albedo * (dif * 0.6 + 0.4) * ao;
                if (inDesc && matID != MAT_GLASS) {
                    col = decayDecals(shadeDescent(p, n, rd, ao, t), p, lZ_p, rot, decayFactor);
                }
                if (matID == MAT_MATTE && hw > 0.001) col = mix(col, shadeHall(p, n, rd, ao, t), hw);
                float hyw = (s_p == 666.0) ? 0.0 : hydWeight(p.z);
                if ((matID == MAT_MATTE || matID == 0.0) && hyw > 0.001) {
                    vec3 hyd = shadeHyd(p, n, rd, ao, t);
                    col = mix(col, decayDecals(hyd, p, lZ_p, rot, decayFactor * hyw), hyw);
                }
                float lw = (s_p == 666.0) ? 0.0 : labWeight(p.z);
                if (matID == MAT_MATTE && lw > 0.001) {
                    float sh = 1.0;
                #ifndef LITE
                    sh = labShadow(p + n * 0.03, labSun());
                #endif
                    vec3 lab = shadeLab(p, n, rd, ao, sh, t);
                    col = mix(col, decayDecals(lab, p, lZ_p, rot, decayFactor * lw), lw);
                }

                float cvw = (s_p == 666.0) ? 0.0 : caveWeight(p.z);
                // (a ray that ran out of steps is short of the rock, and shaded as the rock)
                if ((matID == MAT_MATTE || matID == MAT_CRYSTAL || matID == 0.0) && cvw > 0.001) {
                    vec3 cave = shadeCave(p, n, rd, ao, ro, cw, matID == MAT_CRYSTAL ? 1.0 : 0.0, loop);
                    if (matID != MAT_CRYSTAL) cave = decayDecals(cave, p, lZ_p, rot, decayFactor * cvw);
                    col = mix(col, cave, cvw);
                }

                if (matID == MAT_FLESH) {
                    vec3 refDir = reflect(rd, n);
                    float spec = pow(max(dot(refDir, sunDir), 0.0), 12.0) * 0.4;
                    col += vec3(0.9, 0.15, 0.25) * spec;
                }

                if (matID == MAT_GLASS && s_p == 2.0) {
                    // the flume is glass: what is behind it is marched for, with the flume out of the way
                #ifdef LITE
                    vec3 behind = descEnv(p, rd, loop);
                #else
                    vec3 behind = fogColor;
                    float gt = 0.05;
                    ${march({ map: 'map', mapArgs: ', 3.0', ro: 'p', rd: 'rd', t: 'gt', steps: '40', lod: 'lodSteps(40.0)', lodBreak: 'gt = 61.0;', p: 'gp', field: { name: 'gres', type: 'vec2', dist: 'gres.x' }, eps: 'max(SURF_DIST, CONE_EPS * (t + gt))', farFirst: true, step: 'gres.x', tMax: '60.0', indent: 20, tab: 4 })}

                    if (gt < 60.0) {
                        vec3 gp = p + rd * gt;
                        vec3 gn = calcNormal(gp, 3.0);
                        if (descWeight(gp.z) > 0.5) behind = shadeDescent(gp, gn, rd, 0.8, t + gt);
                        // (in the cave's mouth it is plain rock, in the rider's lamp)
                        else if (mod(gp.z, LOOP_Z) > DESC_END) {
                            vec3 gl;
                            float gDist;
                            vec3 lamp = caveLamp(gp, ro, cw, gl, gDist);
                            behind = lamp * vec3(0.16, 0.14, 0.12) * max(dot(gn, gl), 0.0);
                        }
                        behind = mix(behind, fogColor, 1.0 - exp(-DESC_HAZE * gt));
                    }
                #endif
                    col = shadeGlass(p, n, rd, behind, t);
                }
            }
            if (s_p == 666.0 && aw_p <= 0.999) col = mix(col, abyssCol, aw_p);
        } else {
            // (the fall's dark comes on with the fall, not at a threshold)
            vec3 fallDark = loop < 3.0 ? vec3(0.04, 0.012, 0.012) : vec3(0.02, 0.004, 0.006);
            col = mix(fogColor, fallDark, a666 * smoothstep_custom(0.4, 0.6, fallAmt));
        }

        float fogFactor = 1.0 - exp(-0.012 * t);
        if (a666 > 0.001) fogFactor = mix(fogFactor, 1.0 - exp(-0.025 * t), a666);

        if (lwc > 0.001) fogFactor = mix(fogFactor, 1.0 - exp(-0.011 * t), lwc);
        if (dsc > 0.001) fogFactor = mix(fogFactor, 1.0 - exp(-DESC_HAZE * t), dsc);
        if (cvc > 0.001) fogFactor = mix(fogFactor, 1.0 - exp(-0.022 * t), cvc);
        if (hyc > 0.001) fogFactor = mix(fogFactor, 1.0 - exp(-0.02 * t), hyc);

        col = mix(col, fogColor, fogFactor);
        col = attendant(col, ro, rd, fogColor, 1.0 / (focalLength * iResolution.y), t);
        col += vec3(1.3, 0.05, 0.01) * godRayAccum;
        if (dsc > 0.001) col += descGlow(ro, rd, min(t, MAX_DIST)) * dsc;
        if (hyc > 0.001) col += hydGlow(ro, rd, min(t, MAX_DIST)) * hyc;

        // Apply accumulated atmospheric volumetric glows
        float glowOn = a666 * smoothstep_custom(0.4, 0.6, fallAmt);
        if (glowOn > 0.001) {
            if (loop < 3.0) {
                col += (vec3(1.3, 0.25, 0.05) * crystalGlow * 0.025 + vec3(1.0, 0.12, 0.03) * fogTension * 0.04) * glowOn;
            } else {
                col += vec3(0.8, 0.1, 0.0) * voidGlow * 0.035 * glowOn;
            }
        }

        // A float target keeps what an 8-bit one clamped away: a NaN or an Inf from
        // a grazing march (black before, a white block once blurred) is nothing.
        if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);

        // Where the device has no float targets the scene is 8-bit and encoded.
        if (uEncode > 0.5) col = postEncode(col);
        gl_FragColor = vec4(col, WJH_ALPHA(t, t));
    }
`
